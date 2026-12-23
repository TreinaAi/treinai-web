import { ABC_PROGRAM } from '../data/abc-program';
import { Measurement, Session } from '../models/app.models';
import { chaveLegada, descansoEmSegundos, medicaoDaApi, medicaoParaApi, sessaoDaApi, sessaoParaApi, uuidV5 } from './api-mapping';

const [a1, , , , , c2] = ABC_PROGRAM;
const supino = a1.exercicios[0];
const prancha = c2.exercicios[5];

const sessaoAbc: Session & { clientId: string } = {
  id: 10, clientId: 'c0cf6f0d-e6cc-4ffb-929f-157ee417e067', data: '2025-01-02', semana: 3, treino: 'A1', treinoNome: 'Treino A1',
  entradas: [
    {
      exercicio: supino.alternativa!.nome, grupoMuscular: 'Peito', exercicioId: supino.alternativa!.id,
      planejado: supino.movimento, substituido: true, motivo: 'Banco ocupado', rir: '2', descansoUsado: '2 min',
      observacoes: '', tecnicaControlada: true, prescricao: { ...supino.prescricao!, series: 3 },
      sets: [{ kg: '25,5', reps: '10' }, { kg: '', reps: '8' }]
    },
    {
      exercicio: prancha.nome, grupoMuscular: 'Abdômen', exercicioId: prancha.movimento!.id, planejado: prancha.movimento,
      substituido: false, rir: '', descansoUsado: '', observacoes: 'Firme', prescricao: { ...prancha.prescricao!, series: 2 },
      sets: [{ kg: '', reps: '45' }]
    }
  ]
};

describe('api-mapping', () => {
  it('gera UUID v5 estável para registros antigos', async () => {
    const chave = chaveLegada('11111111-1111-4111-8111-111111111111', 'session', 1);
    expect(await uuidV5(chave)).toBe('bc6fce0e-b07f-5096-9c60-d129c799c2cc');
  });

  it('converte sessões com alternativa e séries em segundos para o contrato da API', () => {
    expect(sessaoParaApi(sessaoAbc, null)).toEqual({
      clientId: sessaoAbc.clientId, trainingDate: '2025-01-02', weekNumber: 3, workoutId: 'A1', workoutName: 'Treino A1', notes: null,
      exercises: [
        {
          plannedExerciseId: supino.movimento!.id, plannedExerciseName: supino.movimento!.nome,
          executedExerciseId: supino.alternativa!.id, executedExerciseName: supino.alternativa!.nome, muscleGroup: 'Peito',
          substituted: true, substitutionReason: 'Banco ocupado', rir: 2, restSeconds: 120, notes: null,
          sets: [{ quantity: 10, unit: 'REPETITIONS', loadKg: 25.5 }, { quantity: 8, unit: 'REPETITIONS', loadKg: null }]
        },
        {
          plannedExerciseId: prancha.movimento!.id, plannedExerciseName: prancha.nome, executedExerciseId: prancha.movimento!.id,
          executedExerciseName: prancha.nome, muscleGroup: 'Abdômen', substituted: false, substitutionReason: null, rir: null,
          restSeconds: null, notes: 'Firme', sets: [{ quantity: 45, unit: 'SECONDS', loadKg: null }]
        }
      ]
    });
  });

  it('preserva em observações os valores antigos que a API não aceita como número', () => {
    const legado: Session & { clientId: string } = {
      id: 1, clientId: 'id', data: '2024-05-01', semana: 0, treino: 'uuid-a', entradas: [{
        exercicio: 'Supino reto (barra ou máquina)', grupoMuscular: 'Peito', rir: '2-3', descansoUsado: '2', observacoes: 'Ok',
        sets: [{ kg: '40', reps: '' }, { kg: 'barra', reps: '10' }]
      }]
    };
    const api = sessaoParaApi(legado, 'Treino A');
    expect(api).toMatchObject({ weekNumber: null, workoutName: 'Treino A', notes: 'Semana original: "0"' });
    expect(api.exercises[0]).toMatchObject({
      plannedExerciseId: null, plannedExerciseName: 'Supino reto (barra ou máquina)', executedExerciseId: null,
      substituted: false, rir: null, restSeconds: null, sets: [{ quantity: 10, unit: 'REPETITIONS', loadKg: null }],
      notes: 'Ok\nSérie 1 não enviada: "40" kg × ""\nCarga da série 2 original: "barra"\nRIR original: "2-3"\nDescanso original: "2"'
    });
    expect(['90 s', '1:30', '1,5 min', '2min30', '2'].map(descansoEmSegundos)).toEqual([90, 90, 90, 150, null]);
  });

  it('converte medições sem trocar valores ausentes por zero e guarda valores fora do limite', () => {
    const medicao: Measurement & { clientId: string } = {
      id: 2, clientId: 'm', data: '2025-01-02', peso: '71,25', cintura: '82.4', peito: '', braco: '350', coxa: '', sono: '7.5', observacoes: ''
    };
    const api = medicaoParaApi(medicao);
    expect(api).toEqual({
      clientId: 'm', measurementDate: '2025-01-02', weightKg: 71.25, waistCm: 82.4, chestCm: null, armCm: null, thighCm: null,
      sleepHours: 7.5, notes: 'Braço original: "350"'
    });
    expect(medicaoDaApi(api, 5)).toEqual({
      id: 5, clientId: 'm', data: '2025-01-02', peso: '71.25', cintura: '82.4', peito: '', braco: '', coxa: '', sono: '7.5',
      observacoes: 'Braço original: "350"'
    });
  });

  it('reconstrói a sessão baixada, inclusive a prescrição do catálogo', () => {
    const local = sessaoDaApi(sessaoParaApi(sessaoAbc, null), 99, ABC_PROGRAM);
    expect(local).toMatchObject({ id: 99, clientId: sessaoAbc.clientId, data: '2025-01-02', semana: 3, treino: 'A1', treinoNome: 'Treino A1' });
    expect(local.entradas[0]).toMatchObject({
      exercicio: supino.alternativa!.nome, exercicioId: supino.alternativa!.id, planejado: supino.movimento, substituido: true,
      motivo: 'Banco ocupado', rir: '2', descansoUsado: '120 s', prescricao: { unidade: 'reps', series: 3 },
      sets: [{ kg: '25.5', reps: '10' }, { kg: '', reps: '8' }]
    });
    const pranchaBaixada = sessaoDaApi({ ...sessaoParaApi(sessaoAbc, null), workoutId: 'C2' }, 100, ABC_PROGRAM).entradas[1];
    expect(pranchaBaixada).toMatchObject({ prescricao: { unidade: 's', series: 2 }, sets: [{ kg: '', reps: '45' }] });
  });
});
