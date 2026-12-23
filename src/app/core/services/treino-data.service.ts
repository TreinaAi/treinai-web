import { signal, computed, effect, inject, Service } from '@angular/core';
import {
  DraftSession, Session, Measurement, ExerciseDef, ExerciseEntry, ExerciseNotes, ExerciseVariant, ProgramId, RecordedExercise,
  SetData, SyncRecordType, SyncState
} from '../models/app.models';
import { lerEstadoLocal, LocalWorkoutState, STORAGE_KEY, syncVazio } from '../data/local-workout-state';
import { ApiMeasurement, ApiSession } from '../sync/api.models';
import { medicaoDaApi, novoUuid, sessaoDaApi } from '../sync/api-mapping';
import { todayISO } from '../utils/format.util';
import { compararSeries, melhorSerie, podeAumentar, serieValida } from '../utils/workout-progress.util';
import { WorkoutCatalogService } from './workout-catalog.service';

function notas(en?: ExerciseEntry): ExerciseNotes {
  return {
    rir: en?.rir ?? '', descansoUsado: en?.descansoUsado ?? '', observacoes: en?.observacoes ?? '',
    tecnicaControlada: en?.tecnicaControlada, motivo: en?.motivo
  };
}

@Service()
export class TreinoDataService {
  private catalog = inject(WorkoutCatalogService);

  /** Catálogo de treinos disponíveis (hoje mockado, no futuro vindo de uma API). */
  public readonly programa = signal<ProgramId>('abc');
  public readonly templates = computed(() =>
    this.catalog.templates().filter(t => (t.programa ?? 'ab') === this.programa()));
  public readonly templatesLoading = this.catalog.loading;
  public readonly templatesError = this.catalog.error;

  public readonly sessions = signal<Session[]>([]);
  public readonly evo = signal<Measurement[]>([]);
  public readonly draft = signal<DraftSession | null>(null);
  /** Estado da sincronização com a API (persistido junto com os dados locais). */
  public readonly sync = signal<SyncState>(syncVazio());
  public readonly erroArmazenamento = signal<string | null>(null);
  public readonly leituraBloqueada = signal(false);

  /** Última sessão registrada (a mais recente do histórico), ou `null` se nunca treinou. */
  public readonly ultimaSessao = computed<Session | null>(() => {
    const sessions = this.sessions();
    return sessions.length ? sessions[sessions.length - 1] : null;
  });

  /**
   * Próximo treino sugerido, seguindo a ordem do catálogo (A → B → C → ... → A...) com base
   * no treino da última sessão. Funciona com qualquer quantidade de treinos, não só A/B.
   */
  public readonly proximoTreino = computed<string | null>(() => {
    const templates = this.templates();
    if (!templates.length) return null;

    const ultima = this.sessions().slice().reverse().find(s => templates.some(t => t.id === s.treino));
    const indice = templates.findIndex(t => t.id === ultima?.treino);
    return templates[(indice + 1) % templates.length].id;
  });

  /** Template do treino em andamento (draft), já resolvido a partir do catálogo. */
  public readonly draftTemplate = computed(() => {
    const d = this.draft();
    if (!d) return null;
    const template = d.template ?? this.catalog.templateById(d.treino);
    return template?.exercicios.length === d.entradas.length ? template : null;
  });

  constructor() {
    this.loadFromStorage();

    effect(() => {
      if (this.leituraBloqueada()) return;
      const state: LocalWorkoutState = {
        version: 2,
        programa: this.programa(),
        sessions: this.sessions(),
        evo: this.evo(),
        draft: this.draft(),
        sync: this.sync()
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        this.erroArmazenamento.set(null);
      } catch (e) {
        console.error('Erro ao salvar dados locais', e);
        this.erroArmazenamento.set('Não foi possível salvar no dispositivo. Os dados novos podem se perder ao fechar a página.');
      }
    });
  }

  templateById(id: string) {
    return this.catalog.templateById(id);
  }

  /** Nome amigável do treino (ex.: "Treino A"), com fallback para o id caso ainda não tenha carregado. */
  templateNome(id: string, snapshot?: string): string {
    return snapshot ?? this.catalog.templateNome(id);
  }

  /** Recarrega o catálogo de treinos (ex.: botão "tentar novamente" após falha de carregamento). */
  recarregarTemplates(): Promise<void> {
    return this.catalog.reload();
  }

  private loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) return;
      const state = lerEstadoLocal(raw);
      this.sessions.set(state.sessions);
      this.evo.set(state.evo);
      this.draft.set(state.draft);
      this.programa.set(state.programa);
      this.sync.set(state.sync);
    } catch (e) {
      console.error('Erro ao carregar dados locais', e);
      this.leituraBloqueada.set(true);
      this.erroArmazenamento.set('Não foi possível ler os dados locais. A gravação está bloqueada para preservar os registros existentes.');
    }
  }

  selecionarPrograma(programa: ProgramId) {
    if (!this.draft() && !this.leituraBloqueada()) this.programa.set(programa);
  }

  startSession(templateId: string): boolean {
    if (this.draft() || this.leituraBloqueada()) return false;
    const template = this.templates().find(t => t.id === templateId);
    if (!template) {
      console.error(`Treino "${templateId}" não encontrado no catálogo.`);
      return false;
    }

    const ultimaSemana = this.sessions().length ? (this.sessions()[this.sessions().length - 1].semana || 1) : 1;

    const entradas = template.exercicios.map((ex, i) => {
      return {
        indiceExercicio: i,
        sets: Array.from({ length: ex.series }, (_, si) => this.sugerirSet(ex, si, ex.movimento)),
        rir: '',
        descansoUsado: '',
        observacoes: '',
        expandido: true
      };
    });

    this.draft.set({
      id: this.sessions().reduce((id, sessao) => Math.max(id, sessao.id + 1), Date.now()),
      data: todayISO(),
      treino: templateId,
      semana: ultimaSemana,
      template,
      entradas
    });
    return true;
  }

  desempenho(ex: ExerciseDef, variante?: ExerciseVariant, limite = 5) {
    return this.sessions().slice().reverse().flatMap(sessao => sessao.entradas
      .filter(en => (variante ? variante.id === en.exercicioId : !en.exercicioId && en.exercicio === ex.nome) &&
        (en.prescricao?.unidade ?? 'reps') === (ex.prescricao?.unidade ?? 'reps'))
      .map(entrada => ({ entrada, data: sessao.data }))).slice(0, limite);
  }

  progresso(ex: ExerciseDef, variante?: ExerciseVariant) {
    const historico = this.desempenho(ex, variante);
    const melhores = historico.map(h => melhorSerie(h.entrada)).filter(s => s !== null);
    return {
      ultima: historico[0]?.entrada,
      melhor: melhores.reduce<typeof melhores[number] | null>((best, s) =>
        !best || compararSeries(s, best) > 0 ? s : best, null),
      aumentar: historico.length > 0 && podeAumentar(ex, historico[0].entrada)
    };
  }

  private sugerirSet(ex: ExerciseDef, i: number, variante?: ExerciseVariant): SetData {
    const anterior = this.desempenho(ex, variante, 1)[0]?.entrada.sets[i];
    return { kg: anterior?.kg ?? '', reps: anterior?.reps ?? '', concluida: false, editada: false };
  }

  trocarExercicio(i: number, id: string): boolean {
    const ex = this.draftTemplate()?.exercicios[i];
    const en = this.draft()?.entradas[i];
    const nova = [ex?.movimento, ex?.alternativa, ex?.alternativaTecnica].find(v => v?.id === id);
    const atual = en?.variante ?? ex?.movimento;
    if (!ex || !en || !nova || !atual || nova.id === atual.id || en.sets.every(s => s.concluida)) return false;

    this.updateDraft(d => {
      const entrada = d.entradas[i];
      entrada.notasPorVariante = { ...entrada.notasPorVariante, [atual.id]: notas(entrada) };
      Object.assign(entrada, entrada.notasPorVariante[nova.id] ?? notas(), { variante: nova });
      entrada.sets = entrada.sets.map((s, si) => {
        if (s.concluida) return { ...s, variante: s.variante ?? atual };
        const rascunhos = { ...s.rascunhos, [atual.id]: { kg: s.kg, reps: s.reps, editada: !!s.editada } };
        return { ...this.sugerirSet(ex, si, nova), ...rascunhos[nova.id], rascunhos };
      });
    });
    return true;
  }

  updateDraft(updater: (draft: DraftSession) => void) {
    const current = this.draft();
    if (current) {
      const copy = structuredClone(current);
      updater(copy);
      this.draft.set(copy);
    }
  }

  public readonly seriesPendentes = computed(() => {
    const d = this.draft();
    return d?.entradas.some(en => en.sets.some(s => !s.concluida && this.preenchida(s, !d.template))) ?? false;
  });

  public readonly seriesEmOutraVariante = computed(() => {
    const d = this.draft();
    const t = this.draftTemplate();
    return d?.entradas.some((en, i) => en.sets.some(s =>
      Object.entries(s.rascunhos ?? {}).some(([id, r]) => id !== (s.variante ?? en.variante ?? t?.exercicios[i]?.movimento)?.id &&
        r.editada && (r.kg || r.reps)))) ?? false;
  });

  private preenchida(s: SetData, legado: boolean): boolean {
    return (legado || !!s.editada) && !!(s.kg.trim() || s.reps.trim());
  }

  finishSession(incluirPendentes = false): boolean {
    const d = this.draft();
    const template = this.draftTemplate();
    if (!d || !template) return false;
    if (d.entradas.some(en => en.sets.some(s =>
      (s.concluida || (incluirPendentes && this.preenchida(s, !d.template))) &&
      !serieValida(template.exercicios[en.indiceExercicio], s)))) return false;

    const entradas = d.entradas.flatMap(en => {
      const ex = template.exercicios[en.indiceExercicio];
      const atual = en.variante ?? ex.movimento;
      const grupos = new Map<string, RecordedExercise>();
      for (const s of en.sets) {
        if (!s.concluida && (!incluirPendentes || !this.preenchida(s, !d.template))) continue;
        const usado = s.variante ?? atual;
        const chave = usado?.id ?? ex.nome;
        let grupo = grupos.get(chave);
        if (!grupo) {
          const detalhes = usado?.id === atual?.id ? notas(en) : en.notasPorVariante?.[chave] ?? notas();
          grupo = {
            ...detalhes, exercicio: usado?.nome ?? ex.nome, grupoMuscular: usado?.grupoMuscular ?? ex.grupoMuscular,
            exercicioId: usado?.id, planejado: ex.movimento, substituido: !!usado && usado.id !== ex.movimento?.id,
            prescricao: ex.prescricao && { ...ex.prescricao, series: ex.series }, sets: []
          };
          grupos.set(chave, grupo);
        }
        if (!s.concluida) grupo.tecnicaControlada = false;
        grupo.sets.push({ kg: ex.prescricao?.unidade === 's' ? '' : s.kg, reps: s.reps });
      }
      return [...grupos.values()];
    });
    if (!entradas.length) return false;

    const newSession: Session = {
      id: d.id,
      data: d.data,
      semana: d.semana,
      treino: d.treino,
      treinoNome: template.nome,
      clientId: novoUuid(),
      entradas
    };

    this.sessions.update(prev => [...prev, newSession]);
    this.draft.set(null);
    return true;
  }

  cancelSession() {
    this.draft.set(null);
  }

  deleteSession(id: number) {
    this.registrarExclusao('session', this.sessions().find(s => s.id === id)?.clientId);
    this.sessions.update(prev => prev.filter(s => s.id !== id));
  }

  addEvo(measurement: Omit<Measurement, 'id'>) {
    if (this.leituraBloqueada()) return;
    this.evo.update(prev => [
      ...prev,
      { ...measurement, clientId: novoUuid(), id: prev.reduce((id, medicao) => Math.max(id, medicao.id + 1), Date.now()) }
    ]);
  }

  removeEvo(id: number) {
    this.registrarExclusao('measurement', this.evo().find(m => m.id === id)?.clientId);
    this.evo.update(prev => prev.filter(m => m.id !== id));
  }

  /** Só registros que já saíram do aparelho (confirmados ou com envio iniciado) precisam ser excluídos na API. */
  private registrarExclusao(tipo: SyncRecordType, clientId?: string) {
    if (!clientId) return;
    this.sync.update(sync => {
      const saiu = sync.enviados.includes(clientId) || sync.envios.some(e => e.clientId === clientId);
      return {
        ...sync,
        enviados: sync.enviados.filter(id => id !== clientId),
        envios: sync.envios.filter(e => e.clientId !== clientId),
        problemas: sync.problemas.filter(p => p.clientId !== clientId),
        exclusoes: saiu ? [...sync.exclusoes, { tipo, clientId }] : sync.exclusoes
      };
    });
  }

  definirConta(contaId: string) {
    this.sync.update(sync => ({ ...sync, contaId }));
  }

  /** Atribui clientIds a registros antigos, identificados pelo id local. */
  definirClientIds(tipo: SyncRecordType, ids: Map<number, string>) {
    const aplicar = <T extends { id: number; clientId?: string }>(lista: T[]) =>
      lista.map(r => (!r.clientId && ids.has(r.id) ? { ...r, clientId: ids.get(r.id)! } : r));
    if (tipo === 'session') this.sessions.update(aplicar);
    else this.evo.update(aplicar);
  }

  adicionarEnvios(envios: SyncState['envios']) {
    if (envios.length) this.sync.update(sync => ({ ...sync, envios: [...sync.envios, ...envios] }));
  }

  confirmarEnvio(clientId: string) {
    this.sync.update(sync => ({
      ...sync,
      envios: sync.envios.filter(e => e.clientId !== clientId),
      enviados: sync.enviados.includes(clientId) ? sync.enviados : [...sync.enviados, clientId]
    }));
  }

  registrarProblema(problema: SyncState['problemas'][number]) {
    this.sync.update(sync => ({
      ...sync,
      envios: sync.envios.filter(e => e.clientId !== problema.clientId),
      problemas: [...sync.problemas.filter(p => p.clientId !== problema.clientId), problema]
    }));
  }

  concluirExclusao(clientId: string) {
    this.sync.update(sync => ({ ...sync, exclusoes: sync.exclusoes.filter(e => e.clientId !== clientId) }));
  }

  descartarEnvio(clientId: string) {
    this.sync.update(sync => ({ ...sync, envios: sync.envios.filter(e => e.clientId !== clientId) }));
  }

  /** Permite reenviar registros recusados; o conteúdo é recalculado na próxima sincronização. */
  limparProblemas() {
    this.sync.update(sync => ({ ...sync, problemas: [] }));
  }

  /**
   * Adiciona registros da conta que ainda não estão neste aparelho, sem alterar os existentes.
   * Sessões são inseridas pela data para que o próximo treino considere treinos feitos em outros aparelhos.
   */
  importar(sessoesApi: ApiSession[], medicoesApi: ApiMeasurement[]) {
    const sync = this.sync();
    const ignorar = new Set([...sync.exclusoes.map(e => e.clientId)]);
    let proximoId = [...this.sessions(), ...this.evo()].reduce((id, r) => Math.max(id, r.id + 1), Date.now());
    // A paginação da API pode repetir um registro se outro aparelho inserir dados durante o download.
    const novos = (ids: (string | undefined)[], lista: { clientId: string }[]) => {
      const vistos = new Set(ids);
      return lista.filter(r => {
        if (vistos.has(r.clientId) || ignorar.has(r.clientId)) return false;
        vistos.add(r.clientId);
        return true;
      });
    };

    const sessoes = novos(this.sessions().map(s => s.clientId), sessoesApi) as ApiSession[];
    const medicoes = novos(this.evo().map(m => m.clientId), medicoesApi) as ApiMeasurement[];
    if (!sessoes.length && !medicoes.length) return;

    const catalogo = this.catalog.templates();
    const ordenar = <T extends { clientId: string }>(lista: T[], data: (r: T) => string) =>
      [...lista].sort((a, b) => data(a).localeCompare(data(b)) || a.clientId.localeCompare(b.clientId));
    const inserir = <T extends { data: string }>(lista: T[], novo: T) => {
      let i = lista.length;
      while (i > 0 && lista[i - 1].data > novo.data) i--;
      return [...lista.slice(0, i), novo, ...lista.slice(i)];
    };

    let listaSessoes = this.sessions();
    for (const s of ordenar(sessoes, r => r.trainingDate)) listaSessoes = inserir(listaSessoes, sessaoDaApi(s, proximoId++, catalogo));
    let listaMedicoes = this.evo();
    for (const m of ordenar(medicoes, r => r.measurementDate)) listaMedicoes = [...listaMedicoes, medicaoDaApi(m, proximoId++)];

    this.sessions.set(listaSessoes);
    this.evo.set(listaMedicoes);
    const baixados = [...sessoes, ...medicoes].map(r => r.clientId);
    this.sync.update(atual => ({ ...atual, enviados: [...new Set([...atual.enviados, ...baixados])] }));
  }

  /** Apaga sessões, medições e o treino em andamento. Não pode ser desfeito. */
  resetAll() {
    if (this.leituraBloqueada()) return;
    this.sessions.set([]);
    this.evo.set([]);
    this.draft.set(null);
    this.sync.set(syncVazio());
  }

  /** Exporta sessões de treino e medições corporais em um arquivo CSV. */
  exportCSV() {
    if (!this.sessions().length && !this.evo().length) {
      alert('Não há dados para exportar ainda.');
      return;
    }

    const linhas: (string | number)[][] = [
      ['Data', 'Semana', 'Treino', 'Exercício executado', 'Grupo', 'Séries (kg × reps ou s)', 'RIR final', 'Descanso', 'Observações',
        'Exercício planejado', 'Substituição', 'Motivo']
    ];

    [...this.sessions()]
      .sort((a, b) => (a.data > b.data ? 1 : -1))
      .forEach(s => s.entradas.forEach(en => {
        linhas.push([
          s.data, s.semana ?? '', this.templateNome(s.treino, s.treinoNome), en.exercicio, en.grupoMuscular,
          en.sets.map(x => en.prescricao?.unidade === 's' ? `${x.reps} s` : `${x.kg || '–'}x${x.reps || '–'}`).join(' | '),
          en.rir, en.descansoUsado, en.observacoes, en.planejado?.nome ?? '', en.substituido ? 'Sim' : '', en.motivo ?? ''
        ]);
      }));

    linhas.push([]);
    linhas.push(['EVOLUÇÃO CORPORAL']);
    linhas.push(['Data', 'Peso (kg)', 'Cintura (cm)', 'Peito (cm)', 'Braço (cm)', 'Coxa (cm)', 'Sono (h)', 'Observações']);
    [...this.evo()]
      .sort((a, b) => (a.data > b.data ? 1 : -1))
      .forEach(e => linhas.push([e.data, e.peso, e.cintura, e.peito, e.braco, e.coxa, e.sono, e.observacoes]));

    const csv = linhas
      .map(linha => linha.map(c => {
        const texto = String(c);
        const seguro = typeof c === 'string' && /^[\t\r\n ]*[=+\-@]|^[\t\r\n]/.test(texto) ? `'${texto}` : texto;
        return `"${seguro.replace(/"/g, '""')}"`;
      }).join(','))
      .join('\n');

    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `treinai_${todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
