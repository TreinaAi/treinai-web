import { DestroyRef, Service, computed, effect, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Measurement, Session, SyncRecordType, SyncState } from '../models/app.models';
import { TreinoDataService } from '../services/treino-data.service';
import { WorkoutCatalogService } from '../services/workout-catalog.service';
import { API_BASE_URL } from './api-config';
import { chaveLegada, medicaoParaApi, sessaoParaApi, uuidV5 } from './api-mapping';
import { ApiErrorBody, ApiInvite, ApiLoginResponse, ApiMeasurement, ApiPage, ApiSession, ApiUser } from './api.models';

const ROTAS: Record<SyncRecordType, string> = { session: 'sessions', measurement: 'measurements' };

class Interrupcao extends Error {}

/**
 * Sincroniza o histórico local com a TreinAi API. O aparelho continua sendo a fonte dos registros:
 * tudo é salvo localmente primeiro e enviado quando houver login e conexão.
 */
@Service()
export class SyncService {
  private http = inject(HttpClient);
  private db = inject(TreinoDataService);
  private catalog = inject(WorkoutCatalogService);
  private readonly baseUrl = inject(API_BASE_URL);

  public readonly habilitado = !!this.baseUrl;
  /** Token Bearer mantido apenas em memória, conforme o contrato da API. */
  private token: string | null = null;
  private expiraEm = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Muda a cada login/logout; uma sincronização de uma sessão anterior é interrompida. */
  private geracao = 0;
  private execucao: { geracao: number; token: string } | null = null;
  private emAndamento: { geracao: number; promessa: Promise<void> } | null = null;

  public readonly usuario = signal<ApiUser | null>(null);
  public readonly sincronizando = signal(false);
  public readonly mensagem = signal<string | null>(null);
  public readonly ultimaSincronizacao = signal<Date | null>(null);
  public readonly online = signal(typeof navigator === 'undefined' || navigator.onLine);

  public readonly problemas = computed(() => this.db.sync().problemas);
  public readonly contaDiferente = computed(() => {
    const conta = this.db.sync().contaId;
    const usuario = this.usuario();
    return !!conta && !!usuario && conta !== usuario.id;
  });

  /** Registros locais ainda não confirmados pela API, mais exclusões pendentes. */
  public readonly pendentes = computed(() => {
    const sync = this.db.sync();
    const ok = new Set([...sync.enviados, ...sync.problemas.map(p => p.clientId)]);
    const faltando = (lista: { clientId?: string }[]) => lista.filter(r => !r.clientId || !ok.has(r.clientId)).length;
    return faltando(this.db.sessions()) + faltando(this.db.evo()) + sync.exclusoes.length;
  });

  constructor() {
    if (!this.habilitado) return;

    effect(() => {
      if (this.usuario() && this.pendentes() > 0) this.agendar();
    });

    const online = () => {
      this.online.set(true);
      if (this.usuario()) this.agendar(0);
    };
    const offline = () => this.online.set(false);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      if (this.timer) clearTimeout(this.timer);
    });
  }

  async entrar(email: string, senha: string): Promise<boolean> {
    return this.iniciarSessao('/auth/login', { email, password: senha }, e => this.erroLogin(e));
  }

  /** Cria uma conta com um código de convite e já entra nela. */
  async cadastrar(convite: string, email: string, senha: string): Promise<boolean> {
    return this.iniciarSessao('/auth/register', { inviteCode: convite, email, password: senha }, e => this.erroCadastro(e));
  }

  /** Somente admin: gera um código de convite de uso único para outra pessoa. */
  async gerarConvite(): Promise<ApiInvite | null> {
    if (!this.token || !this.usuario()?.admin) return null;
    this.mensagem.set(null);
    try {
      return await firstValueFrom(this.http.post<ApiInvite>(this.url('/invites'), null, { headers: this.headers() }));
    } catch (e) {
      const status = e instanceof HttpErrorResponse ? e.status : 0;
      if (status === 401) this.tratar(e);
      else if (status === 403) this.mensagem.set('Somente a conta dona pode gerar convites.');
      else this.mensagem.set(this.erroRede(e));
      return null;
    }
  }

  private async iniciarSessao(rota: string, corpo: object, erro: (e: unknown) => string): Promise<boolean> {
    if (!this.habilitado) return false;
    this.mensagem.set(null);
    try {
      const login = await firstValueFrom(this.http.post<ApiLoginResponse>(this.url(rota), corpo));
      this.limparSessao();
      this.token = login.accessToken;
      this.expiraEm = Date.parse(login.expiresAt) || Date.now() + 12 * 3600_000;
      this.usuario.set(await firstValueFrom(this.http.get<ApiUser>(this.url('/auth/me'), { headers: this.headers() })));
    } catch (e) {
      this.limparSessao();
      this.mensagem.set(erro(e));
      return false;
    }
    void this.sincronizar();
    return true;
  }

  async sair() {
    const token = this.token;
    this.limparSessao();
    this.mensagem.set(null);
    if (!token) return;
    try {
      await firstValueFrom(this.http.post(this.url('/auth/logout'), null, { headers: this.headers(token) }));
    } catch {
      /* o token expira sozinho; sair localmente é suficiente */
    }
  }

  /** Reenvia registros recusados (o conteúdo é recalculado a partir dos dados locais). */
  tentarNovamente() {
    this.db.limparProblemas();
    void this.sincronizar();
  }

  /**
   * Executa uma sincronização. Se já houver uma da mesma sessão em andamento, aguarda a mesma;
   * se for de uma sessão anterior, espera ela terminar (interrompida) e começa outra.
   */
  sincronizar(): Promise<void> {
    if (this.emAndamento?.geracao === this.geracao) return this.emAndamento.promessa;
    const geracao = this.geracao;
    const anterior = this.emAndamento?.promessa ?? Promise.resolve();
    const promessa: Promise<void> = anterior.then(() => this.executar(geracao)).finally(() => {
      if (this.emAndamento?.promessa === promessa) this.emAndamento = null;
    });
    this.emAndamento = { geracao, promessa };
    return promessa;
  }

  private agendar(atraso = 1500) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.sincronizar();
    }, atraso);
  }

  private async executar(geracao: number) {
    const usuario = this.usuario();
    if (!this.habilitado || !usuario || !this.token || geracao !== this.geracao) return;
    if (Date.now() >= this.expiraEm) {
      this.limparSessao();
      this.mensagem.set('Sua sessão expirou. Entre novamente para sincronizar.');
      return;
    }
    if (this.db.leituraBloqueada()) {
      this.mensagem.set('Os dados locais não puderam ser lidos; a sincronização está pausada para preservá-los.');
      return;
    }
    if (this.contaDiferente()) {
      this.mensagem.set('Este aparelho já está vinculado a outra conta. Nada foi enviado nem baixado.');
      return;
    }
    if (this.catalog.loading() || this.catalog.error()) return;

    this.sincronizando.set(true);
    this.execucao = { geracao, token: this.token };
    try {
      this.db.definirConta(usuario.id);
      await this.atribuirIdsLegados(usuario.id);
      await this.enviarExclusoes();
      this.prepararEnvios();
      await this.enviarRegistros();
      await this.baixar();
      this.ultimaSincronizacao.set(new Date());
      this.mensagem.set(null);
      // Registros criados ou excluídos durante esta execução ficam para a próxima.
      if (this.pendentes() > 0) this.agendar();
    } catch (e) {
      if (!(e instanceof Interrupcao)) this.mensagem.set(this.erroRede(e));
      // Falhas de rede ou do servidor são temporárias: tenta de novo enquanto houver login.
      if (this.usuario() && geracao === this.geracao) this.agendar(60_000);
    } finally {
      this.execucao = null;
      this.sincronizando.set(false);
    }
  }

  private async atribuirIdsLegados(contaId: string) {
    for (const [tipo, lista] of [['session', this.db.sessions()], ['measurement', this.db.evo()]] as const) {
      const ids = new Map<number, string>();
      for (const r of lista as (Session | Measurement)[]) {
        if (!r.clientId) ids.set(r.id, await uuidV5(chaveLegada(contaId, tipo, r.id)));
      }
      if (ids.size) this.db.definirClientIds(tipo, ids);
    }
  }

  private async enviarExclusoes() {
    for (const { tipo, clientId } of this.db.sync().exclusoes) {
      try {
        await this.chamar('DELETE', `/${ROTAS[tipo]}/${clientId}`);
      } catch (e) {
        if (!(e instanceof HttpErrorResponse && e.status === 404)) throw this.tratar(e);
      }
      this.db.concluirExclusao(clientId);
    }
  }

  /** Congela o conteúdo de cada registro novo; reenvios usam exatamente o mesmo corpo. */
  private prepararEnvios() {
    const sync = this.db.sync();
    const conhecidos = new Set([
      ...sync.enviados, ...sync.envios.map(e => e.clientId), ...sync.problemas.map(p => p.clientId)
    ]);
    const envios: SyncState['envios'] = [];
    for (const s of this.db.sessions()) {
      if (s.clientId && !conhecidos.has(s.clientId)) {
        const nome = this.catalog.templateById(s.treino)?.nome ?? null;
        envios.push({ tipo: 'session', clientId: s.clientId, payload: sessaoParaApi({ ...s, clientId: s.clientId }, nome) });
      }
    }
    for (const m of this.db.evo()) {
      if (m.clientId && !conhecidos.has(m.clientId)) {
        envios.push({ tipo: 'measurement', clientId: m.clientId, payload: medicaoParaApi({ ...m, clientId: m.clientId }) });
      }
    }
    this.db.adicionarEnvios(envios);
  }

  private async enviarRegistros() {
    for (const envio of this.db.sync().envios) {
      if (this.db.sync().exclusoes.some(e => e.clientId === envio.clientId)) {
        this.db.descartarEnvio(envio.clientId);
        continue;
      }
      try {
        await this.chamar('POST', `/${ROTAS[envio.tipo]}`, envio.payload);
        this.db.confirmarEnvio(envio.clientId);
      } catch (e) {
        const status = e instanceof HttpErrorResponse ? e.status : 0;
        if (status === 409) {
          this.db.registrarProblema({
            tipo: envio.tipo, clientId: envio.clientId, codigo: 'conflito',
            mensagem: 'A conta já tem um registro com este identificador e conteúdo diferente. Ele foi mantido só neste aparelho.'
          });
        } else if (status === 400) {
          this.db.registrarProblema({
            tipo: envio.tipo, clientId: envio.clientId, codigo: 'rejeitado', mensagem: this.detalhes(e as HttpErrorResponse)
          });
        } else {
          throw this.tratar(e);
        }
      }
    }
  }

  private async baixar() {
    const sessoes = await this.todasAsPaginas<ApiSession>('/sessions');
    const medicoes = await this.todasAsPaginas<ApiMeasurement>('/measurements');
    this.db.importar(sessoes, medicoes);
  }

  private async todasAsPaginas<T>(rota: string): Promise<T[]> {
    const itens: T[] = [];
    for (let page = 0; ; page++) {
      const resposta = await this.chamar<ApiPage<T>>('GET', `${rota}?page=${page}&size=100`);
      itens.push(...resposta.content);
      if (page + 1 >= resposta.totalPages || !resposta.content.length) return itens;
    }
  }

  /** Usa o token da execução atual e interrompe se a sessão mudou enquanto a requisição estava em andamento. */
  private async chamar<T>(metodo: 'GET' | 'POST' | 'DELETE', rota: string, corpo?: unknown): Promise<T> {
    const execucao = this.execucao;
    if (!execucao || execucao.geracao !== this.geracao) throw new Interrupcao();
    let resposta: T;
    try {
      resposta = await firstValueFrom(
        this.http.request<T>(metodo, this.url(rota), { body: corpo, headers: this.headers(execucao.token) }));
    } catch (e) {
      if (execucao.geracao !== this.geracao) throw new Interrupcao();
      if (e instanceof HttpErrorResponse && e.status === 401) throw this.tratar(e);
      throw e;
    }
    if (execucao.geracao !== this.geracao) throw new Interrupcao();
    return resposta;
  }

  /** Converte erros que interrompem a sincronização em mensagens; 401 encerra a sessão. */
  private tratar(e: unknown): Error {
    if (e instanceof Interrupcao) return e;
    if (e instanceof HttpErrorResponse && e.status === 401) {
      this.limparSessao();
      this.mensagem.set('Sua sessão expirou. Entre novamente para sincronizar.');
      return new Interrupcao();
    }
    this.mensagem.set(this.erroRede(e));
    return new Interrupcao();
  }

  private erroRede(e: unknown): string {
    const status = e instanceof HttpErrorResponse ? e.status : 0;
    // O service worker responde 504 quando a requisição não chega ao servidor.
    if (status === 0 || status === 504) return 'Não foi possível falar com o servidor. Os registros continuam salvos neste aparelho.';
    if (status === 429) return 'Muitas requisições. Tente novamente em alguns minutos.';
    return `O servidor respondeu com erro (${status}). Os registros continuam salvos neste aparelho.`;
  }

  private erroLogin(e: unknown): string {
    const status = e instanceof HttpErrorResponse ? e.status : 0;
    if (status === 401 || status === 400) return 'Email ou senha incorretos.';
    if (status === 429) return 'Muitas tentativas de login. Aguarde 15 minutos e tente novamente.';
    return this.erroRede(e);
  }

  private erroCadastro(e: unknown): string {
    if (!(e instanceof HttpErrorResponse)) return this.erroRede(e);
    const codigo = (e.error as ApiErrorBody | null)?.code;
    if (codigo === 'invalid_invite') return 'Convite inválido, expirado ou já usado. Peça um novo código.';
    if (codigo === 'invalid_password_length') return 'A senha precisa ter entre 12 e 72 caracteres.';
    if (codigo === 'email_already_registered') return 'Já existe uma conta com este email. Use "Entrar".';
    if (e.status === 400) return 'Verifique o código, o email e a senha.';
    return this.erroRede(e);
  }

  private detalhes(e: HttpErrorResponse): string {
    const corpo = e.error as ApiErrorBody | null;
    const campos = corpo?.details?.map(d => `${d.field}: ${d.message}`).join('; ');
    return `O servidor recusou este registro${campos ? ` (${campos})` : ''}. Ele foi mantido só neste aparelho.`;
  }

  private limparSessao() {
    this.geracao++;
    this.token = null;
    this.expiraEm = 0;
    this.usuario.set(null);
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private url(rota: string) {
    return `${this.baseUrl}/api/v1${rota}`;
  }

  private headers(token = this.token) {
    return new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {});
  }
}
