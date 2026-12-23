import { ExerciseDef, RecordedExercise, Session, SetData } from '../models/app.models';
import { parseNumber, todayISO } from './format.util';

export function numeroRegistrado(value: string): number | null {
  const text = value.trim();
  if (!/^\d+(?:[,.]\d+)?$/.test(text)) return null;
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function quantidadeValida(value: string): boolean {
  const n = numeroRegistrado(value);
  return n !== null && n > 0 && Number.isSafeInteger(n);
}

export function serieValida(ex: ExerciseDef, s: SetData): boolean {
  return !ex.prescricao || (quantidadeValida(s.reps) &&
    (ex.prescricao.unidade === 's' || !s.kg.trim() || numeroRegistrado(s.kg) !== null));
}

export function podeAumentar(ex: ExerciseDef, anterior: RecordedExercise): boolean {
  const p = ex.prescricao;
  const a = anterior.prescricao;
  if (!p || p.unidade !== 'reps' || !a || !anterior.sets.length || anterior.sets.length !== ex.series || !anterior.tecnicaControlada ||
      a.series !== ex.series || a.unidade !== p.unidade || a.minimo !== p.minimo || a.maximo !== p.maximo) return false;

  const rir = numeroRegistrado(anterior.rir);
  const kg = numeroRegistrado(anterior.sets[0].kg);
  return rir !== null && rir >= p.rirMinimo && rir <= p.rirMaximo && kg !== null && kg > 0 &&
    anterior.sets.every(s => numeroRegistrado(s.kg) === kg && quantidadeValida(s.reps) && (numeroRegistrado(s.reps) ?? 0) >= p.maximo);
}

export function melhorSerie(entrada: RecordedExercise): { kg: number | null; quantidade: number; rir: number | null } | null {
  const tempo = entrada.prescricao?.unidade === 's';
  const rir = numeroRegistrado(entrada.rir);
  let melhor: { kg: number | null; quantidade: number; rir: number | null } | null = null;
  for (const s of entrada.sets) {
    const kg = tempo ? null : numeroRegistrado(s.kg);
    const quantidade = numeroRegistrado(s.reps);
    if (quantidade === null || !quantidadeValida(s.reps)) continue;
    if (!melhor || compararSeries({ kg, quantidade, rir }, melhor) > 0) melhor = { kg, quantidade, rir };
  }
  return melhor;
}

export function compararSeries(
  a: NonNullable<ReturnType<typeof melhorSerie>>, b: NonNullable<ReturnType<typeof melhorSerie>>
): number {
  return (a.kg ?? -1) - (b.kg ?? -1) || a.quantidade - b.quantidade || (a.rir ?? -1) - (b.rir ?? -1);
}

export function volumeSessao(sessao: Session): number {
  return Math.round(sessao.entradas.reduce((total, e) => e.prescricao?.unidade === 's' ? total :
    total + e.sets.reduce((soma, s) => soma + (parseNumber(s.kg) ?? 0) * (parseNumber(s.reps) ?? 0), 0), 0));
}

export function semanaAtual(sessoes: Session[], hoje = new Date()) {
  const segunda = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - (hoje.getDay() + 6) % 7);
  const datas = Array.from({ length: 7 }, (_, i) =>
    todayISO(new Date(segunda.getFullYear(), segunda.getMonth(), segunda.getDate() + i)));
  const hojeISO = todayISO(hoje);
  return {
    total: sessoes.filter(s => s.data >= datas[0] && s.data <= hojeISO).length,
    dias: datas.map((data, i) => ({
      data,
      dia: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][i],
      estado: data > hojeISO ? 'A seguir' : sessoes.some(s => s.data === data) ? 'Treinou' : data === hojeISO ? 'Hoje' : 'Sem treino'
    }))
  };
}
