import { TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ABC_PROGRAM } from '../data/abc-program';
import { STORAGE_KEY, lerEstadoLocal } from '../data/local-workout-state';
import { WORKOUT_TEMPLATES_MOCK } from '../data/workout-templates.mock';
import { Measurement, Session } from '../models/app.models';
import { TreinoDataService } from '../services/treino-data.service';
import { WorkoutCatalogService } from '../services/workout-catalog.service';
import { WorkoutTemplatesSource } from '../services/workout-templates.source';
import { API_BASE_URL } from './api-config';
import { chaveLegada, uuidV5 } from './api-mapping';
import { ApiSession } from './api.models';
import { SyncService } from './sync.service';

const API = 'https://api.test/api/v1';
const CONTA = '11111111-1111-4111-8111-111111111111';
const [ab] = WORKOUT_TEMPLATES_MOCK;

const vazio = { content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 };
const pagina = <T>(content: T[]) => ({ content, page: 0, size: 100, totalElements: content.length, totalPages: 1 });

describe('SyncService', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'https://api.test' },
        {
          provide: WorkoutTemplatesSource,
          useValue: { fetchTemplates: async () => structuredClone([...ABC_PROGRAM, ...WORKOUT_TEMPLATES_MOCK]) }
        }
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => localStorage.removeItem(STORAGE_KEY));

  async function abrir() {
    await TestBed.inject(WorkoutCatalogService).reload();
    return { db: TestBed.inject(TreinoDataService), sync: TestBed.inject(SyncService) };
  }

  async function requisicao(metodo: string, url: string): Promise<ReturnType<HttpTestingController['expectOne']>> {
    for (let i = 0; i < 100; i++) {
      const [req] = http.match((r: HttpRequest<unknown>) => r.method === metodo && r.urlWithParams === url);
      if (req) return req;
      await new Promise(r => setTimeout(r, 0));
    }
    throw new Error(`Requisição não encontrada: ${metodo} ${url}`);
  }

  async function entrar(sync: SyncService, contaId = CONTA, token = 'token-1') {
    const login = sync.entrar('eu@exemplo.test', 'senha-secreta');
    (await requisicao('POST', `${API}/auth/login`)).flush({
      accessToken: token, tokenType: 'Bearer', expiresAt: new Date(Date.now() + 3600_000).toISOString()
    });
    const me = await requisicao('GET', `${API}/auth/me`);
    expect(me.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    me.flush({ id: contaId, email: 'eu@exemplo.test' });
    expect(await login).toBe(true);
  }

  async function baixar(sessoes: unknown[] = [], medicoes: unknown[] = []) {
    (await requisicao('GET', `${API}/sessions?page=0&size=100`)).flush(sessoes.length ? pagina(sessoes) : vazio);
    (await requisicao('GET', `${API}/measurements?page=0&size=100`)).flush(medicoes.length ? pagina(medicoes) : vazio);
  }

  function concluirTreino(db: TreinoDataService, treino: string, data: string) {
    db.startSession(treino);
    db.updateDraft(d => {
      d.data = data;
      Object.assign(d.entradas[0].sets[0], { kg: '40', reps: '10', concluida: true });
    });
    expect(db.finishSession()).toBe(true);
  }

  it('cria conta com convite, entra e sincroniza; mostra o motivo quando o convite é recusado', async () => {
    const { sync } = await abrir();

    const recusado = sync.cadastrar('XXXX-XXXX', 'nova@exemplo.test', 'senha-bem-longa');
    (await requisicao('POST', `${API}/auth/register`)).flush(
      { status: 400, code: 'invalid_invite', message: 'x' }, { status: 400, statusText: 'Bad Request' });
    expect(await recusado).toBe(false);
    expect(sync.mensagem()).toContain('Convite inválido');
    expect(sync.usuario()).toBeNull();

    const criado = sync.cadastrar('ABCD-EFGH', 'nova@exemplo.test', 'senha-bem-longa');
    const req = await requisicao('POST', `${API}/auth/register`);
    expect(req.request.body).toEqual({ inviteCode: 'ABCD-EFGH', email: 'nova@exemplo.test', password: 'senha-bem-longa' });
    req.flush({ accessToken: 'token-novo', tokenType: 'Bearer', expiresAt: new Date(Date.now() + 3600_000).toISOString() });
    (await requisicao('GET', `${API}/auth/me`)).flush({ id: CONTA, email: 'nova@exemplo.test', admin: false });
    expect(await criado).toBe(true);
    expect(sync.usuario()?.email).toBe('nova@exemplo.test');
    await baixar();
    expect(await sync.gerarConvite()).toBeNull();
    http.expectNone(`${API}/invites`);
  });

  it('gera convite somente para a conta admin', async () => {
    const { sync } = await abrir();
    const login = sync.entrar('eu@exemplo.test', 'senha-secreta');
    (await requisicao('POST', `${API}/auth/login`)).flush({
      accessToken: 'token-1', tokenType: 'Bearer', expiresAt: new Date(Date.now() + 3600_000).toISOString()
    });
    (await requisicao('GET', `${API}/auth/me`)).flush({ id: CONTA, email: 'eu@exemplo.test', admin: true });
    expect(await login).toBe(true);
    await baixar();

    const convite = sync.gerarConvite();
    const req = await requisicao('POST', `${API}/invites`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-1');
    req.flush({ code: 'ABCD-EFGH-JKMN-PQRS-TVWX', expiresAt: '2030-01-01T00:00:00Z' });
    expect((await convite)?.code).toBe('ABCD-EFGH-JKMN-PQRS-TVWX');
  });

  it('envia registros antigos e novos, baixa os de outros aparelhos e não reenvia o que já foi confirmado', async () => {
    const legado: Session = { id: 1, data: '2025-01-01', treino: ab.id, semana: 1, entradas: [] };
    const medicao: Measurement = {
      id: 2, data: '2025-01-01', peso: '70', cintura: '', peito: '', braco: '', coxa: '', sono: '', observacoes: ''
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ sessions: [legado], evo: [medicao], draft: null }));
    const { db, sync } = await abrir();
    concluirTreino(db, 'A1', '2025-01-03');
    const novoId = db.sessions()[1].clientId!;
    expect(sync.pendentes()).toBe(3);

    await entrar(sync);
    const idLegado = await uuidV5(chaveLegada(CONTA, 'session', 1));
    const envioLegado = await requisicao('POST', `${API}/sessions`);
    expect(envioLegado.request.body).toMatchObject({ clientId: idLegado, workoutName: 'Treino A', exercises: [] });
    envioLegado.flush(envioLegado.request.body, { status: 201, statusText: 'Created' });
    const envioNovo = await requisicao('POST', `${API}/sessions`);
    expect(envioNovo.request.body).toMatchObject({ clientId: novoId, workoutId: 'A1', trainingDate: '2025-01-03' });
    envioNovo.flush(envioNovo.request.body, { status: 200, statusText: 'OK' });
    const envioMedicao = await requisicao('POST', `${API}/measurements`);
    expect(envioMedicao.request.body).toMatchObject({ clientId: await uuidV5(chaveLegada(CONTA, 'measurement', 2)), weightKg: 70 });
    envioMedicao.flush(envioMedicao.request.body, { status: 201, statusText: 'Created' });

    const remota: ApiSession = {
      clientId: 'b0000000-0000-4000-8000-000000000001', trainingDate: '2025-01-04', weekNumber: 1, workoutId: 'B1',
      workoutName: 'Treino B1', notes: null, exercises: []
    };
    const anterior: ApiSession = { ...remota, clientId: 'b0000000-0000-4000-8000-000000000002', trainingDate: '2025-01-02', workoutId: 'C2' };
    // `remota` repetida simula a paginação deslocada por uma inserção concorrente.
    await baixar([remota, envioNovo.request.body, anterior, remota]);
    await sync.sincronizar();

    expect(db.sessions().map(s => s.data)).toEqual(['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-04']);
    expect(db.sessions()[0].clientId).toBe(idLegado);
    expect(db.proximoTreino()).toBe('C1');
    expect(sync.pendentes()).toBe(0);
    expect(sync.mensagem()).toBeNull();
    TestBed.tick();
    expect(lerEstadoLocal(localStorage.getItem(STORAGE_KEY)!).sync.enviados).toHaveLength(5);

    const segunda = sync.sincronizar();
    await baixar([remota]);
    await segunda;
    expect(db.sessions()).toHaveLength(4);
    http.verify();
  });

  it('mantém no aparelho registros em conflito ou recusados, exclui na API o que já foi enviado e pede login quando o token expira', async () => {
    const { db, sync } = await abrir();
    const base = { peso: '70', cintura: '', peito: '', braco: '', coxa: '', sono: '', observacoes: '' };
    db.addEvo({ ...base, data: '2025-01-01' });
    db.addEvo({ ...base, data: '2025-01-02' });
    concluirTreino(db, 'A1', '2025-01-03');

    await entrar(sync);
    (await requisicao('POST', `${API}/sessions`)).flush(null, { status: 201, statusText: 'Created' });
    (await requisicao('POST', `${API}/measurements`)).flush(
      { status: 409, code: 'idempotency_conflict', message: 'x' }, { status: 409, statusText: 'Conflict' });
    (await requisicao('POST', `${API}/measurements`)).flush(
      { status: 400, code: 'validation_failed', message: 'x', details: [{ field: 'measurementDate', message: 'must be a past date' }] },
      { status: 400, statusText: 'Bad Request' });
    await baixar();
    await sync.sincronizar();
    expect(sync.problemas().map(p => p.codigo)).toEqual(['conflito', 'rejeitado']);
    expect(sync.problemas()[1].mensagem).toContain('measurementDate: must be a past date');
    expect(sync.pendentes()).toBe(0);

    const sessao = db.sessions()[0];
    db.deleteSession(sessao.id);
    expect(sync.pendentes()).toBe(1);
    const exclusao = sync.sincronizar();
    (await requisicao('DELETE', `${API}/sessions/${sessao.clientId}`)).flush(
      { status: 404, code: 'record_not_found', message: 'x' }, { status: 404, statusText: 'Not Found' });
    await baixar();
    await exclusao;
    expect(db.sync().exclusoes).toEqual([]);

    db.addEvo({ ...base, data: '2025-01-05' });
    const expirada = sync.sincronizar();
    (await requisicao('POST', `${API}/measurements`)).flush(
      { status: 401, code: 'unauthenticated', message: 'x' }, { status: 401, statusText: 'Unauthorized' });
    await expirada;
    expect(sync.usuario()).toBeNull();
    expect(sync.mensagem()).toContain('Entre novamente');
    expect(db.evo()).toHaveLength(3);
    expect(sync.pendentes()).toBe(1);
    http.verify();
  });

  it('interrompe a sincronização ao trocar de conta, sem enviar com o token novo', async () => {
    const { db, sync } = await abrir();
    concluirTreino(db, 'A1', '2025-01-03');
    await entrar(sync);
    const envio = await requisicao('POST', `${API}/sessions`);
    expect(envio.request.headers.get('Authorization')).toBe('Bearer token-1');

    const saida = sync.sair();
    (await requisicao('POST', `${API}/auth/logout`)).flush(null);
    await saida;
    await entrar(sync, '22222222-2222-4222-8222-222222222222', 'token-2');
    envio.flush(null, { status: 201, statusText: 'Created' });
    await sync.sincronizar();

    expect(db.sync().enviados).toEqual([]);
    expect(sync.contaDiferente()).toBe(true);
    expect(sync.mensagem()).toContain('outra conta');
    http.verify();
  });

  it('não envia nem baixa nada quando o aparelho está vinculado a outra conta', async () => {
    const { db, sync } = await abrir();
    concluirTreino(db, 'A1', '2025-01-03');
    db.definirConta('22222222-2222-4222-8222-222222222222');
    await entrar(sync);
    await sync.sincronizar();
    expect(sync.contaDiferente()).toBe(true);
    expect(sync.mensagem()).toContain('outra conta');
    http.verify();
  });
});
