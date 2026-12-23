import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ABC_PROGRAM } from '../data/abc-program';
import { lerEstadoLocal, STORAGE_KEY } from '../data/local-workout-state';
import { WORKOUT_TEMPLATES_MOCK } from '../data/workout-templates.mock';
import { DraftSession, Measurement, Session } from '../models/app.models';
import { volumeSessao, semanaAtual } from '../utils/workout-progress.util';
import { TreinoDataService } from './treino-data.service';
import { WorkoutCatalogService } from './workout-catalog.service';
import { WorkoutTemplatesSource } from './workout-templates.source';

const [a1] = ABC_PROGRAM;
const [ab] = WORKOUT_TEMPLATES_MOCK;

describe('TreinoDataService', () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({
      providers: [{
        provide: WorkoutTemplatesSource,
        useValue: { fetchTemplates: async () => structuredClone([...ABC_PROGRAM, ...WORKOUT_TEMPLATES_MOCK]) }
      }]
    });
  });

  afterEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    vi.restoreAllMocks();
  });

  async function abrir() {
    await TestBed.inject(WorkoutCatalogService).reload();
    return TestBed.inject(TreinoDataService);
  }

  function concluirSerie(db: TreinoDataService, exercicio = 0, indice = 0, reps = '10', kg = '40') {
    db.updateDraft(d => {
      const en = d.entradas[exercicio];
      Object.assign(en.sets[indice], { kg, reps, concluida: true, variante: en.variante });
    });
  }

  it('percorre as seis sessões, sem depender da data ou avançar ao descartar, e retoma o programa selecionado', async () => {
    const db = await abrir();
    expect(db.templates().map(t => [t.id, t.exercicios.length])).toEqual([
      ['A1', 6], ['B1', 6], ['C1', 6], ['A2', 6], ['B2', 6], ['C2', 6]
    ]);
    for (const id of ['A1', 'B1', 'C1', 'A2', 'B2', 'C2']) {
      expect(db.proximoTreino()).toBe(id);
      expect(db.startSession(id)).toBe(true);
      db.cancelSession();
      expect(db.proximoTreino()).toBe(id);
      db.startSession(id);
      db.updateDraft(d => { d.data = '2021-01-01'; });
      concluirSerie(db);
      expect(db.finishSession()).toBe(true);
    }
    expect(db.proximoTreino()).toBe('A1');
    db.selecionarPrograma('ab');
    expect(db.proximoTreino()).toBe(ab.id);
    db.startSession(ab.id);
    concluirSerie(db);
    db.finishSession();
    db.selecionarPrograma('abc');
    expect(db.proximoTreino()).toBe('A1');
    expect(db.sessions()).toHaveLength(7);
    TestBed.tick();
    expect(lerEstadoLocal(localStorage.getItem(STORAGE_KEY)!).programa).toBe('abc');
  });

  it('mantém séries feitas e digitadas separadas por variante, inclusive após serialização', async () => {
    const db = await abrir();
    const ex = a1.exercicios[0];
    db.startSession(a1.id);
    concluirSerie(db);
    db.updateDraft(d => Object.assign(d.entradas[0].sets[1], { kg: '41', reps: '9', editada: true }));
    expect(db.trocarExercicio(0, ex.alternativa!.id)).toBe(true);
    expect(db.draft()!.entradas[0].sets[1].kg).toBe('');
    expect(db.trocarExercicio(0, ex.movimento!.id)).toBe(true);
    expect(db.draft()!.entradas[0].sets[1]).toMatchObject({ kg: '41', reps: '9' });
    db.trocarExercicio(0, ex.alternativa!.id);
    TestBed.tick();
    const rascunho = lerEstadoLocal(localStorage.getItem(STORAGE_KEY)!).draft!;
    db.draft.set(rascunho);
    expect(db.seriesEmOutraVariante()).toBe(true);
    db.updateDraft(d => { d.entradas[0].motivo = 'Banco ocupado'; });
    concluirSerie(db, 0, 1, '10', '25');
    expect(db.finishSession()).toBe(true);
    expect(db.sessions()[0].entradas).toMatchObject([
      { exercicioId: ex.movimento!.id, substituido: false, sets: [{ kg: '40', reps: '10' }] },
      { exercicioId: ex.alternativa!.id, substituido: true, motivo: 'Banco ocupado', sets: [{ kg: '25', reps: '10' }] }
    ]);
    expect(db.progresso(ex, ex.movimento).ultima?.sets[0].kg).toBe('40');
    expect(db.progresso(ex, ex.alternativa).ultima?.sets[0].kg).toBe('25');
  });

  it('sugere aumento apenas com séries completas, técnica confirmada, carga consistente e RIR suficiente', async () => {
    const db = await abrir();
    const ex = a1.exercicios[0];
    for (const [reps, rir, tecnica, segundaCarga, esperado] of [
      ['10', '2', true, '40', true],
      ['9', '2', true, '40', false],
      ['10', '1', true, '40', false],
      ['10', '2', false, '40', false],
      ['10', '2', true, '42', false]
    ] as const) {
      db.startSession(a1.id);
      concluirSerie(db, 0, 0);
      concluirSerie(db, 0, 1, reps, segundaCarga);
      concluirSerie(db, 0, 2);
      db.updateDraft(d => Object.assign(d.entradas[0], { rir, tecnicaControlada: tecnica }));
      db.finishSession();
      expect(db.progresso(ex, ex.movimento).aumentar).toBe(esperado);
      expect(db.progresso(ex, ex.alternativa).ultima).toBeUndefined();
    }
    db.startSession(a1.id);
    expect(db.draft()!.entradas[0].sets[0].kg).toBe('40');
    expect(db.finishSession(true)).toBe(false);
  });

  it('guarda prancha em segundos sem tratar duração como volume ou sugerir aumento de carga', async () => {
    const db = await abrir();
    db.startSession('C2');
    concluirSerie(db, 5, 0, '40', '15');
    db.finishSession();
    const sessao = db.sessions()[0];
    expect(sessao.entradas[0]).toMatchObject({ prescricao: { unidade: 's' }, sets: [{ reps: '40', kg: '' }] });
    expect(volumeSessao(sessao)).toBe(0);
    const prancha = ABC_PROGRAM[5].exercicios[5];
    expect(db.progresso(prancha, prancha.movimento).aumentar).toBe(false);
  });

  it('retoma um rascunho A/B v1 pelos mesmos índices sem alterar o histórico ou as medições', async () => {
    const registro: Session = { id: 1, data: '2025-01-01', treino: ab.id, semana: null, entradas: [] };
    const medicao: Measurement = {
      id: 2, data: '2025-01-01', peso: '71', cintura: '', peito: '', braco: '', coxa: '', sono: '', observacoes: ''
    };
    const draft: DraftSession = {
      id: 3, data: '2025-01-02', treino: ab.id, semana: 2,
      entradas: ab.exercicios.map((ex, i) => ({
        indiceExercicio: i, rir: '', descansoUsado: '', observacoes: '', expandido: true,
        sets: Array.from({ length: ex.series }, () => ({ kg: i === 0 ? '30' : '', reps: '', concluida: false }))
      }))
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ sessions: [registro], evo: [medicao], draft }));
    const db = await abrir();
    expect(db.draft()).toEqual(draft);
    expect(db.draftTemplate()?.exercicios[0].nome).toBe(ab.exercicios[0].nome);
    expect(db.finishSession(true)).toBe(true);
    expect(db.sessions()[0]).toEqual(registro);
    expect(db.sessions()[1].entradas[0].sets[0].kg).toBe('30');
    expect(db.evo()).toEqual([medicao]);
    expect(db.proximoTreino()).toBe('A1');
  });

  it.each(['{invalido', '{"version":99}', '{"sessions":[{}],"evo":[],"draft":null}'])(
    'não sobrescreve dados locais que não consegue abrir (%s)', async raw => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      localStorage.setItem(STORAGE_KEY, raw);
      const db = await abrir();
      TestBed.tick();
      expect(db.leituraBloqueada()).toBe(true);
      expect(db.startSession('A1')).toBe(false);
      expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    });

  it('sinaliza uma falha de gravação sem limpar a sessão da memória', async () => {
    const db = await abrir();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    db.startSession('A1');
    concluirSerie(db);
    db.finishSession();
    TestBed.tick();
    expect(db.sessions()).toHaveLength(1);
    expect(db.erroArmazenamento()).toContain('Não foi possível salvar');
  });

  it('conta sessões na semana local sem interpretar um dia sem registro como descanso', () => {
    const sessoes = ['2025-06-08', '2025-06-09', '2025-06-12'].map((data, id) =>
      ({ id, data, treino: 'A1', semana: 1, entradas: [] }));
    const resumo = semanaAtual(sessoes, new Date(2025, 5, 11));
    expect(resumo.total).toBe(1);
    expect(resumo.dias.slice(0, 4).map(d => d.estado)).toEqual(['Treinou', 'Sem treino', 'Hoje', 'A seguir']);
  });
});
