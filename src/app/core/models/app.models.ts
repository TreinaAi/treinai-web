export interface ExerciseVariant {
  id: string;
  nome: string;
  grupoMuscular: string;
  secundarios?: string[];
  observacao: string;
}

export interface Prescription {
  minimo: number;
  maximo: number;
  unidade: 'reps' | 's';
  rirMinimo: number;
  rirMaximo: number;
  descansoMinimo: number;
  descansoMaximo: number;
}

export type ProgramId = 'abc' | 'ab';

export interface ExerciseDef {
  nome: string;
  grupoMuscular: string;
  series: number;
  repeticoes: string;
  descansoTexto: string;
  descansoSegundos: number;
  ritmo: string;
  observacao: string;
  movimento?: ExerciseVariant;
  alternativa?: ExerciseVariant;
  alternativaTecnica?: ExerciseVariant;
  prescricao?: Prescription;
}

export interface WorkoutTemplate {
  id: string;
  programa?: ProgramId;
  nome: string;
  foco: string;
  exercicios: ExerciseDef[];
}

export interface SetData {
  kg: string;
  reps: string;
  concluida: boolean;
  editada?: boolean;
  variante?: ExerciseVariant;
  rascunhos?: Record<string, { kg: string; reps: string; editada: boolean }>;
}

export interface ExerciseNotes {
  rir: string;
  descansoUsado: string;
  observacoes: string;
  tecnicaControlada?: boolean;
  motivo?: string;
}

export interface ExerciseEntry extends ExerciseNotes {
  indiceExercicio: number;
  sets: SetData[];
  expandido: boolean; // Controla se o card está aberto ou fechado
  variante?: ExerciseVariant;
  notasPorVariante?: Record<string, ExerciseNotes>;
}

export interface DraftSession {
  id: number;
  data: string;
  /** Id do treino (`WorkoutTemplate.id`). Deixado como `string` para suportar N treinos (A, B, C...). */
  treino: string;
  semana: number | null;
  entradas: ExerciseEntry[];
  template?: WorkoutTemplate;
}

export interface RecordedExercise extends ExerciseNotes {
  exercicio: string;
  grupoMuscular: string;
  sets: { kg: string; reps: string }[];
  exercicioId?: string;
  planejado?: ExerciseVariant;
  substituido?: boolean;
  prescricao?: Prescription & { series: number };
}

export interface Session extends Omit<DraftSession, 'entradas' | 'template'> {
  treinoNome?: string;
  entradas: RecordedExercise[];
}

export interface Measurement {
  id: number;
  data: string;
  peso: string;
  cintura: string;
  peito: string;
  braco: string;
  coxa: string;
  sono: string;
  observacoes: string;
}
