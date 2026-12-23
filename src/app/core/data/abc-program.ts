import { ExerciseDef, ExerciseVariant, WorkoutTemplate } from '../models/app.models';

function movimento(id: string, nome: string, grupoMuscular: string, observacao: string, ...secundarios: string[]): ExerciseVariant {
  return { id, nome, grupoMuscular, observacao, secundarios };
}

const m = {
  supinoBarra: movimento('supino-barra', 'Supino reto com barra', 'Peito', 'Mantenha os pés firmes e controle a descida.', 'Tríceps', 'Ombros'),
  supinoMaquina: movimento('supino-maquina', 'Supino reto na máquina', 'Peito', 'Ajuste o banco para que as manoplas fiquem na altura do peito.', 'Tríceps', 'Ombros'),
  supinoHalter: movimento('supino-halteres', 'Supino reto com halteres', 'Peito', 'Mantenha os punhos alinhados e controle os halteres.', 'Tríceps', 'Ombros'),
  inclinado: movimento('inclinado-halteres', 'Supino inclinado com halteres', 'Peito', 'Use inclinação moderada e controle a descida.', 'Ombros', 'Tríceps'),
  inclinadoMaquina: movimento('inclinado-maquina', 'Supino inclinado na máquina', 'Peito', 'Ajuste o encosto e evite projetar os ombros.', 'Ombros', 'Tríceps'),
  crucifixo: movimento('crucifixo-maquina', 'Crucifixo na máquina', 'Peito', 'Mantenha os cotovelos levemente flexionados e use amplitude confortável.'),
  crossover: movimento('crossover', 'Crossover na polia', 'Peito', 'Mantenha o tronco estável, sem usar impulso.'),
  lateral: movimento('lateral-halteres', 'Elevação lateral com halteres', 'Ombros', 'Eleve sem encolher os ombros.'),
  lateralMaquina: movimento('lateral-maquina', 'Elevação lateral na máquina', 'Ombros', 'Alinhe o corpo aos apoios e controle a volta.'),
  tricepsCorda: movimento('triceps-corda', 'Tríceps na polia com corda', 'Tríceps', 'Mantenha os cotovelos ao lado do corpo.'),
  tricepsBarra: movimento('triceps-barra', 'Tríceps na polia com barra', 'Tríceps', 'Estenda sem balançar o tronco.'),
  francesUni: movimento('frances-unilateral', 'Tríceps francês unilateral com halter', 'Tríceps', 'Mantenha o cotovelo estável em amplitude confortável.'),
  frances: movimento('frances-halter', 'Tríceps francês com halter', 'Tríceps', 'Controle a descida e evite arquear as costas.'),
  tricepsAcima: movimento('triceps-acima-polia', 'Tríceps acima da cabeça na polia', 'Tríceps', 'Mantenha o tronco firme e mova apenas os antebraços.'),
  pronada: movimento('puxada-pronada', 'Puxada frontal com pegada pronada', 'Costas', 'Conduza os cotovelos para baixo, sem balanço.', 'Bíceps'),
  neutra: movimento('puxada-neutra', 'Puxada frontal com pegada neutra', 'Costas', 'Não projete o tronco para trás.', 'Bíceps'),
  remada: movimento('remada-baixa', 'Remada baixa', 'Costas', 'Puxe com os cotovelos, mantendo o tronco estável.', 'Bíceps'),
  remadaUni: movimento('remada-unilateral', 'Remada unilateral com halter', 'Costas', 'Apoie o corpo e evite girar o tronco.', 'Bíceps'),
  remadaApoio: movimento('remada-apoio', 'Remada com apoio no peito', 'Costas', 'Mantenha o peito apoiado durante a remada.', 'Bíceps'),
  remadaMaquina: movimento('remada-maquina', 'Remada baixa na máquina', 'Costas', 'Ajuste o banco e não use impulso.', 'Bíceps'),
  inverso: movimento('crucifixo-inverso-maquina', 'Crucifixo inverso na máquina', 'Ombros', 'Abra os braços sem encolher os ombros.', 'Costas'),
  inversoHalter: movimento('crucifixo-inverso-halteres', 'Crucifixo inverso com halteres', 'Ombros', 'Estabilize o tronco e controle a volta.', 'Costas'),
  inversoPolia: movimento('crucifixo-inverso-polia', 'Crucifixo inverso na polia', 'Ombros', 'Controle o retorno sem deixar a polia puxar os braços.', 'Costas'),
  rosca: movimento('rosca-barra', 'Rosca direta com barra', 'Bíceps', 'Mantenha os cotovelos estáveis.'),
  roscaHalter: movimento('rosca-direta-halteres', 'Rosca direta com halteres', 'Bíceps', 'Evite balançar o tronco.'),
  alternada: movimento('rosca-alternada', 'Rosca alternada com halteres', 'Bíceps', 'Controle a descida de cada braço.'),
  martelo: movimento('rosca-martelo', 'Rosca martelo', 'Bíceps', 'Mantenha a pegada neutra.', 'Antebraços'),
  marteloPolia: movimento('rosca-martelo-polia', 'Rosca martelo na polia com corda', 'Bíceps', 'Evite avançar os cotovelos.', 'Antebraços'),
  roscaInversa: movimento('rosca-inversa', 'Rosca inversa', 'Antebraços', 'Mantenha os punhos alinhados.', 'Bíceps'),
  roscaInversaPolia: movimento('rosca-inversa-polia', 'Rosca inversa na polia', 'Antebraços', 'Controle a volta sem flexionar os punhos.', 'Bíceps'),
  flexao: movimento('flexao-punho', 'Flexão de punho com barra ou halteres', 'Antebraços', 'Apoie os antebraços e mantenha o movimento controlado.'),
  flexaoPolia: movimento('flexao-punho-polia', 'Flexão de punho na polia', 'Antebraços', 'Estabilize os antebraços e evite impulso.'),
  extensao: movimento('extensao-punho', 'Extensão de punho com halteres', 'Antebraços', 'Apoie os antebraços e use amplitude confortável.'),
  extensaoPolia: movimento('extensao-punho-polia', 'Extensão de punho na polia', 'Antebraços', 'Mova apenas os punhos, sem impulso.'),
  smith: movimento('agachamento-smith', 'Agachamento no Smith', 'Quadríceps', 'Use amplitude controlada e mantenha os pés firmes.', 'Glúteos'),
  leg: movimento('leg-press-45', 'Leg press 45 graus', 'Quadríceps', 'Não deixe o quadril sair do encosto.', 'Glúteos'),
  extensora: movimento('cadeira-extensora', 'Cadeira extensora', 'Quadríceps', 'Controle a descida, sem chutar.'),
  extensoraUni: movimento('extensora-unilateral', 'Extensão unilateral na máquina', 'Quadríceps', 'Mantenha o quadril apoiado.'),
  mesa: movimento('mesa-flexora', 'Mesa flexora', 'Posteriores de coxa', 'Mantenha o quadril no apoio.'),
  cadeira: movimento('cadeira-flexora', 'Cadeira flexora', 'Posteriores de coxa', 'Ajuste o apoio e controle o retorno.'),
  pelvica: movimento('pelvica-maquina', 'Elevação pélvica na máquina', 'Glúteos', 'Finalize com o quadril, sem arquear a lombar.', 'Posteriores de coxa'),
  pelvicaHalter: movimento('pelvica-halter', 'Elevação pélvica com halter', 'Glúteos', 'Estabilize o halter e controle o movimento.', 'Posteriores de coxa'),
  panturrilha: movimento('panturrilha-em-pe', 'Panturrilha em pé na máquina', 'Panturrilhas', 'Faça uma pausa embaixo e em cima.'),
  panturrilhaLeg: movimento('panturrilha-leg', 'Panturrilha no leg press', 'Panturrilhas', 'Mantenha o apoio firme e mova os tornozelos.'),
  panturrilhaSentada: movimento('panturrilha-sentada-maquina', 'Panturrilha sentada na máquina', 'Panturrilhas', 'Evite o impulso na parte inferior do movimento.'),
  panturrilhaHalter: movimento('panturrilha-sentada-halter', 'Panturrilha sentada com halteres', 'Panturrilhas', 'Mantenha os halteres estáveis sobre as coxas.'),
  abdominal: movimento('abdominal-maquina', 'Abdominal na máquina', 'Abdômen', 'Flexione o tronco sem puxar com os braços.'),
  abdominalSolo: movimento('abdominal-solo', 'Abdominal curto no solo', 'Abdômen', 'Eleve os ombros sem puxar o pescoço.'),
  romeno: movimento('romeno-halteres', 'Levantamento terra romeno com halteres', 'Posteriores de coxa', 'Use apenas se dominar a dobradiça de quadril; caso contrário, prefira a opção técnica.', 'Glúteos'),
  romenoBarra: movimento('romeno-barra', 'Levantamento terra romeno com barra', 'Posteriores de coxa', 'Também exige domínio da dobradiça de quadril.', 'Glúteos'),
  extensaoQuadril: movimento('extensao-quadril-maquina', 'Extensão de quadril em máquina', 'Glúteos', 'Opção técnica, não equivalente ao romeno. Use conforme orientação profissional.', 'Posteriores de coxa'),
  abdutora: movimento('cadeira-abdutora', 'Cadeira abdutora', 'Glúteos', 'Controle a abertura e a volta.'),
  faixa: movimento('abducao-faixa', 'Abdução de quadril com faixa elástica', 'Glúteos', 'Evite inclinar o tronco para compensar.'),
  prancha: movimento('prancha', 'Prancha', 'Abdômen', 'Mantenha o tronco alinhado e respire normalmente.'),
  pranchaJoelhos: movimento('prancha-joelhos', 'Prancha com apoio nos joelhos', 'Abdômen', 'Mantenha o alinhamento entre ombros, quadril e joelhos.')
};

function faixa(min: number, max: number) {
  return min === max ? `${min}` : `${min}–${max}`;
}

function ex(
  movimento: ExerciseVariant, alternativa: ExerciseVariant, series: number,
  [minimo, maximo]: [number, number], [descansoMinimo, descansoMaximo]: [number, number],
  ritmo: string, rirMinimo: number, rirMaximo = rirMinimo, unidade: 'reps' | 's' = 'reps',
  alternativaTecnica?: ExerciseVariant
): ExerciseDef {
  const emMinutos = descansoMinimo % 60 === 0 && descansoMaximo % 60 === 0 && descansoMinimo >= 120;
  return {
    movimento, alternativa, alternativaTecnica, series, ritmo,
    nome: movimento.nome, grupoMuscular: movimento.grupoMuscular, observacao: movimento.observacao,
    repeticoes: faixa(minimo, maximo) + (unidade === 's' ? ' s' : ''),
    descansoTexto: emMinutos ? `${faixa(descansoMinimo / 60, descansoMaximo / 60)} min` : `${faixa(descansoMinimo, descansoMaximo)} s`,
    descansoSegundos: Math.round((descansoMinimo + descansoMaximo) / 2),
    prescricao: { minimo, maximo, unidade, descansoMinimo, descansoMaximo, rirMinimo, rirMaximo }
  };
}

export const ABC_PROGRAM: WorkoutTemplate[] = [
  { id: 'A1', programa: 'abc', nome: 'Treino A1', foco: 'Peito · Ombros · Tríceps', exercicios: [
    ex(m.supinoBarra, m.supinoMaquina, 3, [6, 10], [120, 180], '3-0-1', 2),
    ex(m.inclinado, m.inclinadoMaquina, 2, [8, 12], [120, 120], '3-0-1', 2),
    ex(m.crucifixo, m.crossover, 2, [12, 15], [60, 90], '2-1-2', 1, 2),
    ex(m.lateral, m.lateralMaquina, 3, [12, 20], [60, 90], '2-1-2', 1, 2),
    ex(m.tricepsCorda, m.tricepsBarra, 2, [10, 15], [60, 90], '2-1-2', 1, 2),
    ex(m.francesUni, m.tricepsAcima, 1, [10, 15], [60, 90], '3-0-1', 2)
  ] },
  { id: 'B1', programa: 'abc', nome: 'Treino B1', foco: 'Costas · Bíceps · Antebraços', exercicios: [
    ex(m.pronada, m.neutra, 3, [8, 12], [90, 120], '2-1-2', 2),
    ex(m.remada, m.remadaUni, 3, [8, 12], [90, 120], '2-1-2', 2),
    ex(m.inverso, m.inversoHalter, 2, [12, 20], [60, 90], '2-1-2', 1, 2),
    ex(m.rosca, m.roscaHalter, 2, [8, 12], [60, 90], '2-0-3', 1, 2),
    ex(m.martelo, m.marteloPolia, 2, [10, 15], [60, 90], '2-0-2', 1, 2),
    ex(m.roscaInversa, m.roscaInversaPolia, 2, [12, 15], [60, 90], '2-0-2', 1, 2)
  ] },
  { id: 'C1', programa: 'abc', nome: 'Treino C1', foco: 'Pernas · Core', exercicios: [
    ex(m.smith, m.leg, 3, [8, 12], [120, 180], '3-0-1', 2),
    ex(m.extensora, m.extensoraUni, 2, [12, 15], [60, 90], '2-1-2', 1, 2),
    ex(m.mesa, m.cadeira, 3, [10, 15], [60, 90], '2-1-2', 1, 2),
    ex(m.pelvica, m.pelvicaHalter, 2, [8, 12], [90, 120], '2-1-2', 2),
    ex(m.panturrilha, m.panturrilhaLeg, 3, [10, 15], [60, 90], '2-2-2', 1, 2),
    ex(m.abdominal, m.abdominalSolo, 2, [12, 15], [60, 60], '2-1-2', 2)
  ] },
  { id: 'A2', programa: 'abc', nome: 'Treino A2', foco: 'Peito · Ombros · Tríceps', exercicios: [
    ex(m.inclinado, m.inclinadoMaquina, 3, [8, 12], [120, 180], '3-0-1', 2),
    ex(m.supinoMaquina, m.supinoHalter, 2, [10, 12], [120, 120], '2-0-1', 2),
    ex(m.crossover, m.crucifixo, 2, [12, 15], [60, 90], '2-1-2', 1, 2),
    ex(m.lateralMaquina, m.lateral, 3, [12, 20], [60, 90], '2-1-2', 1, 2),
    ex(m.tricepsAcima, m.frances, 2, [10, 15], [60, 90], '3-0-1', 1, 2),
    ex(m.tricepsBarra, m.tricepsCorda, 1, [12, 15], [60, 90], '2-1-2', 1, 2)
  ] },
  { id: 'B2', programa: 'abc', nome: 'Treino B2', foco: 'Costas · Bíceps · Antebraços', exercicios: [
    ex(m.remadaApoio, m.remadaMaquina, 3, [8, 12], [90, 120], '2-1-2', 2),
    ex(m.neutra, m.pronada, 3, [10, 12], [90, 120], '2-1-2', 2),
    ex(m.inversoPolia, m.inverso, 2, [12, 20], [60, 90], '2-1-2', 1, 2),
    ex(m.alternada, m.rosca, 2, [10, 15], [60, 90], '2-0-3', 1, 2),
    ex(m.flexao, m.flexaoPolia, 2, [12, 20], [45, 60], '2-1-2', 1, 2),
    ex(m.extensao, m.extensaoPolia, 2, [12, 20], [45, 60], '2-1-2', 2)
  ] },
  { id: 'C2', programa: 'abc', nome: 'Treino C2', foco: 'Posteriores · Glúteos · Core', exercicios: [
    ex(m.romeno, m.romenoBarra, 3, [8, 12], [120, 180], '3-1-1', 3, 3, 'reps', m.extensaoQuadril),
    ex(m.leg, m.smith, 2, [10, 12], [120, 120], '3-0-1', 2),
    ex(m.cadeira, m.mesa, 2, [12, 15], [60, 90], '2-1-2', 1, 2),
    ex(m.abdutora, m.faixa, 2, [12, 20], [60, 90], '2-1-2', 2),
    ex(m.panturrilhaSentada, m.panturrilhaHalter, 3, [12, 20], [60, 90], '2-2-2', 1, 2),
    ex(m.prancha, m.pranchaJoelhos, 2, [20, 40], [60, 60], 'Isométrico', 2, 3, 's')
  ] }
];
