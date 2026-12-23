/** Tipos do contrato `/api/v1` da TreinAi API (TreinaAi/treinaai-api). */

export interface ApiSet {
  quantity: number;
  unit: 'REPETITIONS' | 'SECONDS';
  loadKg: number | null;
}

export interface ApiExercise {
  plannedExerciseId: string | null;
  plannedExerciseName: string | null;
  executedExerciseId: string | null;
  executedExerciseName: string | null;
  muscleGroup: string | null;
  substituted: boolean | null;
  substitutionReason: string | null;
  rir: number | null;
  restSeconds: number | null;
  notes: string | null;
  sets: ApiSet[];
}

export interface ApiSession {
  clientId: string;
  trainingDate: string;
  weekNumber: number | null;
  workoutId: string | null;
  workoutName: string | null;
  exercises: ApiExercise[];
  notes: string | null;
}

export interface ApiMeasurement {
  clientId: string;
  measurementDate: string;
  weightKg: number | null;
  waistCm: number | null;
  chestCm: number | null;
  armCm: number | null;
  thighCm: number | null;
  sleepHours: number | null;
  notes: string | null;
}

export interface ApiPage<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ApiLoginResponse {
  accessToken: string;
  tokenType: string;
  expiresAt: string;
}

export interface ApiUser {
  id: string;
  email: string;
  /** Somente a conta dona pode gerar convites. */
  admin?: boolean;
}

export interface ApiInvite {
  code: string;
  expiresAt: string;
}

export interface ApiErrorBody {
  status: number;
  code: string;
  message: string;
  details?: { field: string; message: string }[];
}
