import { ExerciseVariant, Measurement, RecordedExercise, Session, WorkoutTemplate } from '../models/app.models';
import { numeroRegistrado, quantidadeValida } from '../utils/workout-progress.util';
import { ApiExercise, ApiMeasurement, ApiSession, ApiSet } from './api.models';

const DNS_NAMESPACE = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

function hex(bytes: Uint8Array): string {
  const h = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/** UUID v4 aleatório para registros novos. */
export function novoUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return hex(bytes);
}

/** UUID v5 (RFC 4122, namespace DNS), usado para dar ids estáveis a registros antigos. */
export async function uuidV5(nome: string, namespace = DNS_NAMESPACE): Promise<string> {
  const ns = Uint8Array.from(namespace.replace(/-/g, '').match(/../g)!, b => parseInt(b, 16));
  const dados = new Uint8Array([...ns, ...new TextEncoder().encode(nome)]);
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-1', dados)).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return hex(bytes);
}

export function chaveLegada(contaId: string, tipo: 'session' | 'measurement', idLocal: number): string {
  return `treinai:legacy:v1:${contaId}:${tipo}:${idLocal}`;
}

/** Número decimal não negativo, dentro do intervalo e com no máximo `casas` decimais. */
function decimal(valor: string, min: number, max: number, casas: number): number | null {
  const n = numeroRegistrado(valor);
  if (n === null || n < min || n > max) return null;
  const escala = n * 10 ** casas;
  return Math.abs(escala - Math.round(escala)) < 1e-6 ? n : null;
}

function inteiro(valor: string, min: number, max: number): number | null {
  const texto = valor.trim();
  if (!/^\d+$/.test(texto)) return null;
  const n = Number(texto);
  return n >= min && n <= max ? n : null;
}

/** Converte o texto livre de descanso em segundos apenas quando a unidade é explícita (ex.: "90 s", "2 min", "1:30"). */
export function descansoEmSegundos(valor: string): number | null {
  const texto = valor.trim().toLowerCase().replace(',', '.');
  let segundos: number | null = null;
  let m: RegExpMatchArray | null;
  if ((m = texto.match(/^(\d+)\s*(s|seg|segs|segundos?)$/))) segundos = Number(m[1]);
  else if ((m = texto.match(/^(\d+(?:\.\d+)?)\s*(m|min|mins|minutos?)$/))) segundos = Math.round(Number(m[1]) * 60);
  else if ((m = texto.match(/^(\d+):([0-5]\d)$/))) segundos = Number(m[1]) * 60 + Number(m[2]);
  else if ((m = texto.match(/^(\d+)\s*(?:m|min)\s*(\d+)\s*s?$/))) segundos = Number(m[1]) * 60 + Number(m[2]);
  return segundos !== null && segundos <= 7200 ? segundos : null;
}

function original(rotulo: string, valor: string): string {
  return `${rotulo} original: "${valor}"`;
}

function juntar(...partes: (string | undefined | null)[]): string | null {
  const texto = partes.map(p => p?.trim()).filter(Boolean).join('\n');
  return texto || null;
}

function exercicioParaApi(en: RecordedExercise): ApiExercise {
  const tempo = en.prescricao?.unidade === 's';
  const extras: string[] = [];
  const sets: ApiSet[] = [];
  en.sets.forEach((s, i) => {
    const quantidade = quantidadeValida(s.reps) ? numeroRegistrado(s.reps)! : null;
    if (quantidade === null || quantidade > 86400) {
      extras.push(`Série ${i + 1} não enviada: ${tempo ? `"${s.reps}" s` : `"${s.kg}" kg × "${s.reps}"`}`);
      return;
    }
    let loadKg: number | null = null;
    if (!tempo && s.kg.trim()) {
      loadKg = decimal(s.kg, 0, 9999999.999, 3);
      if (loadKg === null) extras.push(original(`Carga da série ${i + 1}`, s.kg));
    }
    sets.push({ quantity: quantidade, unit: tempo ? 'SECONDS' : 'REPETITIONS', loadKg });
  });

  const rir = en.rir.trim() ? inteiro(en.rir, 0, 10) : null;
  if (en.rir.trim() && rir === null) extras.push(original('RIR', en.rir));
  const descanso = en.descansoUsado.trim() ? descansoEmSegundos(en.descansoUsado) : null;
  if (en.descansoUsado.trim() && descanso === null) extras.push(original('Descanso', en.descansoUsado));

  return {
    plannedExerciseId: en.planejado?.id ?? null,
    plannedExerciseName: en.planejado?.nome ?? en.exercicio,
    executedExerciseId: en.exercicioId ?? null,
    executedExerciseName: en.exercicio,
    muscleGroup: en.grupoMuscular || null,
    substituted: en.substituido ?? false,
    substitutionReason: en.motivo?.trim() || null,
    rir,
    restSeconds: descanso,
    notes: juntar(en.observacoes, ...extras),
    sets
  };
}

/** Converte uma sessão local no corpo de `POST /sessions`, sem descartar valores que a API não aceita como número. */
export function sessaoParaApi(s: Session & { clientId: string }, nomeTreino: string | null): ApiSession {
  const semanaValida = Number.isSafeInteger(s.semana) && s.semana! >= 1 && s.semana! <= 10000;
  const semanaOriginal = s.semana !== null && s.semana !== undefined && !semanaValida ? original('Semana', String(s.semana)) : null;
  return {
    clientId: s.clientId,
    trainingDate: s.data,
    weekNumber: semanaValida ? s.semana : null,
    workoutId: s.treino || null,
    workoutName: s.treinoNome ?? nomeTreino,
    exercises: s.entradas.map(exercicioParaApi),
    notes: juntar(s.observacoes, semanaOriginal)
  };
}

const LIMITES_MEDIDA = {
  peso: ['weightKg', 'Peso', 0.1, 1000, 3],
  cintura: ['waistCm', 'Cintura', 0.1, 500, 2],
  peito: ['chestCm', 'Peito', 0.1, 500, 2],
  braco: ['armCm', 'Braço', 0.1, 200, 2],
  coxa: ['thighCm', 'Coxa', 0.1, 300, 2],
  sono: ['sleepHours', 'Sono', 0, 24, 2]
} as const;

export function medicaoParaApi(m: Measurement & { clientId: string }): ApiMeasurement {
  const api: ApiMeasurement = {
    clientId: m.clientId, measurementDate: m.data, weightKg: null, waistCm: null, chestCm: null,
    armCm: null, thighCm: null, sleepHours: null, notes: null
  };
  const extras: string[] = [];
  for (const [campo, [chave, rotulo, min, max, casas]] of Object.entries(LIMITES_MEDIDA)) {
    const valor = m[campo as keyof typeof LIMITES_MEDIDA];
    if (!valor.trim()) continue;
    api[chave] = decimal(valor, min, max, casas);
    if (api[chave] === null) extras.push(original(rotulo, valor));
  }
  api.notes = juntar(m.observacoes, ...extras);
  return api;
}

function numeroTexto(n: number | null): string {
  return n === null ? '' : String(n);
}

/** Localiza no catálogo o exercício planejado para recuperar a prescrição de registros baixados da API. */
function definicao(catalogo: WorkoutTemplate[], workoutId: string | null, plannedId: string | null) {
  if (!workoutId || !plannedId) return undefined;
  return catalogo.find(t => t.id === workoutId)?.exercicios.find(ex => ex.movimento?.id === plannedId);
}

function exercicioDaApi(e: ApiExercise, catalogo: WorkoutTemplate[], workoutId: string | null): RecordedExercise {
  const def = definicao(catalogo, workoutId, e.plannedExerciseId);
  const planejado: ExerciseVariant | undefined = def?.movimento ?? (e.plannedExerciseId ? {
    id: e.plannedExerciseId, nome: e.plannedExerciseName ?? '', grupoMuscular: e.muscleGroup ?? '', observacao: ''
  } : undefined);
  const entrada: RecordedExercise = {
    exercicio: e.executedExerciseName ?? e.plannedExerciseName ?? 'Exercício',
    grupoMuscular: e.muscleGroup ?? '',
    rir: e.rir === null ? '' : String(e.rir),
    descansoUsado: e.restSeconds === null ? '' : `${e.restSeconds} s`,
    observacoes: e.notes ?? '',
    sets: e.sets.map(s => ({ kg: numeroTexto(s.loadKg), reps: String(s.quantity) }))
  };
  if (e.executedExerciseId) entrada.exercicioId = e.executedExerciseId;
  if (planejado) entrada.planejado = planejado;
  if (e.substituted !== null) entrada.substituido = e.substituted;
  if (e.substitutionReason) entrada.motivo = e.substitutionReason;
  if (def?.prescricao) entrada.prescricao = { ...def.prescricao, series: def.series };
  return entrada;
}

export function sessaoDaApi(api: ApiSession, id: number, catalogo: WorkoutTemplate[]): Session {
  const sessao: Session = {
    id, clientId: api.clientId, data: api.trainingDate, semana: api.weekNumber, treino: api.workoutId ?? '',
    entradas: api.exercises.map(e => exercicioDaApi(e, catalogo, api.workoutId))
  };
  if (api.workoutName) sessao.treinoNome = api.workoutName;
  if (api.notes) sessao.observacoes = api.notes;
  return sessao;
}

export function medicaoDaApi(api: ApiMeasurement, id: number): Measurement {
  return {
    id, clientId: api.clientId, data: api.measurementDate, peso: numeroTexto(api.weightKg),
    cintura: numeroTexto(api.waistCm), peito: numeroTexto(api.chestCm), braco: numeroTexto(api.armCm),
    coxa: numeroTexto(api.thighCm), sono: numeroTexto(api.sleepHours), observacoes: api.notes ?? ''
  };
}
