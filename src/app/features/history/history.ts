import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RecordedExercise, Session } from '../../core/models/app.models';
import { ToastService } from '../../core/services/toast.service';
import { TreinoDataService } from '../../core/services/treino-data.service';
import { melhorSerie, volumeSessao } from '../../core/utils/workout-progress.util';

@Component({
  selector: 'app-history',
  standalone: true,
  imports: [DatePipe, FormsModule],
  templateUrl: './history.html',
  styleUrl: './history.css'
})
export class HistoryComponent {
  public db = inject(TreinoDataService);
  private toast = inject(ToastService);

  private abertas = signal<Set<number>>(new Set());
  readonly filtroTreino = signal('');
  readonly filtroGrupo = signal('');
  readonly filtroExercicio = signal('');
  readonly treinos = computed(() => [...new Map(this.db.sessions().map(s =>
    [s.treino, this.db.templateNome(s.treino, s.treinoNome)])).entries()]);
  readonly grupos = computed(() => [...new Set(this.db.sessions().flatMap(s => s.entradas.map(e => e.grupoMuscular)))].sort());
  readonly exercicios = computed(() => [...new Map(this.db.sessions().flatMap(s => s.entradas.map(e =>
    [this.chaveExercicio(e), `${e.exercicio}${e.exercicioId ? '' : ' (histórico A/B)'}`] as const))).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')));
  readonly desempenho = computed(() => {
    if (!this.filtroExercicio()) return [];
    return this.db.sessions().slice().sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id).flatMap(s =>
      this.entradasVisiveis(s).map(e => ({ data: s.data, entrada: e, serie: melhorSerie(e) }))).filter(d => d.serie !== null);
  });

  readonly sessoesOrdenadas = computed(() => [...this.db.sessions()].reverse().filter(s =>
    (!this.filtroTreino() || s.treino === this.filtroTreino()) &&
    (!this.filtroGrupo() && !this.filtroExercicio() || this.entradasVisiveis(s).length > 0)));

  private chaveExercicio(e: RecordedExercise): string {
    return `${e.prescricao?.unidade ?? 'reps'}:${e.exercicioId ? 'id:' + e.exercicioId : 'ab:' + e.exercicio}`;
  }

  entradasVisiveis(s: Session): RecordedExercise[] {
    if (this.filtroTreino() && s.treino !== this.filtroTreino()) return [];
    return s.entradas.filter(e => (!this.filtroGrupo() || e.grupoMuscular === this.filtroGrupo()) &&
      (!this.filtroExercicio() || this.chaveExercicio(e) === this.filtroExercicio()));
  }

  isAberta(id: number): boolean {
    return this.abertas().has(id);
  }

  toggle(id: number) {
    const atual = new Set(this.abertas());
    if (atual.has(id)) {
      atual.delete(id);
    } else {
      atual.add(id);
    }
    this.abertas.set(atual);
  }

  contarSeries(sessao: Session): number {
    return sessao.entradas.reduce((total, e) => total + e.sets.length, 0);
  }

  calcularVolume(sessao: Session): number {
    return volumeSessao(sessao);
  }

  excluir(id: number) {
    if (confirm('Excluir esta sessão do histórico?')) {
      this.db.deleteSession(id);
      this.toast.show('Sessão excluída');
    }
  }

  exportar() {
    this.db.exportCSV();
  }
}
