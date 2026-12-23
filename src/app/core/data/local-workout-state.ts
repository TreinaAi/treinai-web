import { DraftSession, Measurement, ProgramId, Session, SyncState } from '../models/app.models';

export const STORAGE_KEY = 'treinai_app_v1';

export interface LocalWorkoutState {
  version: 2;
  sessions: Session[];
  evo: Measurement[];
  draft: DraftSession | null;
  programa: ProgramId;
  sync: SyncState;
}

export function syncVazio(): SyncState {
  return { contaId: null, enviados: [], envios: [], exclusoes: [], problemas: [] };
}

type RecordData = Record<string, unknown>;

function obj(value: unknown): value is RecordData {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function strings(value: RecordData, keys: string[]) {
  return keys.every(key => typeof value[key] === 'string');
}

function optional(value: RecordData, key: string, validate: (value: unknown) => boolean) {
  return value[key] === undefined || validate(value[key]);
}

function records(value: unknown, validate: (entry: RecordData) => boolean) {
  return Array.isArray(value) && value.every(entry => obj(entry) && validate(entry));
}

function data(value: RecordData) {
  return typeof value['id'] === 'number' && typeof value['data'] === 'string' &&
    optional(value, 'clientId', v => typeof v === 'string');
}

function tipo(value: unknown) {
  return value === 'session' || value === 'measurement';
}

function sync(value: unknown) {
  return obj(value) && (value['contaId'] === null || typeof value['contaId'] === 'string') &&
    Array.isArray(value['enviados']) && value['enviados'].every(id => typeof id === 'string') &&
    records(value['envios'], e => tipo(e['tipo']) && typeof e['clientId'] === 'string' && obj(e['payload'])) &&
    records(value['exclusoes'], e => tipo(e['tipo']) && typeof e['clientId'] === 'string') &&
    records(value['problemas'], p => tipo(p['tipo']) && strings(p, ['clientId', 'mensagem']) &&
      (p['codigo'] === 'conflito' || p['codigo'] === 'rejeitado'));
}

function sessao(value: RecordData) {
  return data(value) && typeof value['treino'] === 'string' &&
    (value['semana'] === null || typeof value['semana'] === 'number');
}

function variante(value: unknown) {
  return obj(value) && strings(value, ['id', 'nome', 'grupoMuscular', 'observacao']) &&
    optional(value, 'secundarios', v => Array.isArray(v) && v.every(s => typeof s === 'string'));
}

function prescricao(value: unknown, historico = false) {
  return obj(value) && (value['unidade'] === 's' || value['unidade'] === 'reps') &&
    ['minimo', 'maximo', 'rirMinimo', 'rirMaximo', 'descansoMinimo', 'descansoMaximo', ...(historico ? ['series'] : [])]
      .every(key => Number.isSafeInteger(value[key]));
}

function notas(value: RecordData) {
  return strings(value, ['rir', 'descansoUsado', 'observacoes']) &&
    optional(value, 'tecnicaControlada', v => typeof v === 'boolean') &&
    optional(value, 'motivo', v => typeof v === 'string');
}

function template(value: unknown, treino: unknown, tamanho: number) {
  return obj(value) && value['id'] === treino && strings(value, ['nome', 'foco']) &&
    Array.isArray(value['exercicios']) && value['exercicios'].length === tamanho &&
    records(value['exercicios'], ex => strings(ex, ['nome', 'grupoMuscular', 'repeticoes', 'descansoTexto', 'ritmo', 'observacao']) &&
      Number.isSafeInteger(ex['series']) && typeof ex['descansoSegundos'] === 'number' &&
      ['movimento', 'alternativa', 'alternativaTecnica'].every(key => optional(ex, key, variante)) &&
      optional(ex, 'prescricao', prescricao));
}

function rascunho(value: unknown): boolean {
  if (value === null) return true;
  if (!obj(value) || !sessao(value) || !Array.isArray(value['entradas'])) return false;
  const entradas: unknown[] = value['entradas'];
  return entradas.every((en, i) => obj(en) && en['indiceExercicio'] === i &&
    notas(en) && typeof en['expandido'] === 'boolean' && optional(en, 'variante', variante) &&
    optional(en, 'notasPorVariante', v => obj(v) && records(Object.values(v), notas)) &&
    records(en['sets'], s => strings(s, ['kg', 'reps']) && typeof s['concluida'] === 'boolean' &&
      optional(s, 'editada', v => typeof v === 'boolean') && optional(s, 'variante', variante) &&
      optional(s, 'rascunhos', v => obj(v) && records(Object.values(v), r =>
        strings(r, ['kg', 'reps']) && typeof r['editada'] === 'boolean')))) &&
    optional(value, 'template', v => template(v, value['treino'], entradas.length));
}

export function lerEstadoLocal(raw: string): LocalWorkoutState {
  const state: unknown = JSON.parse(raw);
  if (!obj(state) || (state['version'] !== undefined && state['version'] !== 2) ||
      (state['version'] === 2 && state['programa'] !== 'ab' && state['programa'] !== 'abc') ||
      !optional(state, 'sync', sync) ||
      !records(state['sessions'], s => sessao(s) && optional(s, 'treinoNome', v => typeof v === 'string') &&
        optional(s, 'observacoes', v => typeof v === 'string') &&
        records(s['entradas'], en => strings(en, ['exercicio', 'grupoMuscular']) && notas(en) &&
        optional(en, 'exercicioId', v => typeof v === 'string') && optional(en, 'planejado', variante) &&
        optional(en, 'substituido', v => typeof v === 'boolean') && optional(en, 'prescricao', v => prescricao(v, true)) &&
        records(en['sets'], set => strings(set, ['kg', 'reps'])))) ||
      !records(state['evo'], e => data(e) && strings(e, ['peso', 'cintura', 'peito', 'braco', 'coxa', 'sono', 'observacoes'])) ||
      !rascunho(state['draft'])) throw new Error('Formato de dados locais não reconhecido.');

  // The guards validate the persisted v1 shapes; v2 keeps these fields and adds optional snapshots.
  return {
    ...state, version: 2, programa: state['programa'] === 'ab' ? 'ab' : 'abc', sync: state['sync'] ?? syncVazio()
  } as LocalWorkoutState;
}
