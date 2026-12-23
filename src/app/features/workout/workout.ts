import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ExerciseDef, SetData, WorkoutTemplate } from '../../core/models/app.models';
import { numeroRegistrado, semanaAtual, serieValida } from '../../core/utils/workout-progress.util';
import { RestTimerService } from '../../core/services/rest-timer.service';
import { ToastService } from '../../core/services/toast.service';
import { TreinoDataService } from '../../core/services/treino-data.service';

@Component({
  selector: 'app-workout',
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './workout.html',
  styleUrl: './workout.css'
})
export class WorkoutComponent {
  public db = inject(TreinoDataService);
  private restTimer = inject(RestTimerService);
  private toast = inject(ToastService);
  private readonly ignoradas = signal<string[]>([]);
  public readonly pendente = (set: SetData) => !set.concluida;
  public readonly resumoSemanal = computed(() => semanaAtual(this.db.sessions()));
  public readonly progresso = computed(() => {
    const draft = this.db.draft();
    return this.db.draftTemplate()?.exercicios.map((ex, i) =>
      this.db.progresso(ex, draft?.entradas[i].variante ?? ex.movimento)) ?? [];
  });

  /** Foco resumido (3 grupos musculares) usado na tela de escolha do treino. */
  focoResumo(template: WorkoutTemplate): string {
    return template.foco.split(' · ').slice(0, 3).join(' · ');
  }

  contarConcluidas(indiceExercicio: number): number {
    const draft = this.db.draft();
    if (!draft) return 0;
    return draft.entradas[indiceExercicio].sets.filter(s => s.concluida).length;
  }

  iniciar(templateId: string) {
    if (this.db.startSession(templateId)) this.toast.show(`${this.db.templateNome(templateId)} iniciado 💪`);
    else alert('Não foi possível iniciar o treino.');
  }

  toggleExpand(indiceExercicio: number) {
    this.db.updateDraft(d => {
      d.entradas[indiceExercicio].expandido = !d.entradas[indiceExercicio].expandido;
    });
  }

  updateSet(indiceExercicio: number, indiceSet: number, campo: 'kg' | 'reps', valor: string) {
    this.db.updateDraft(d => {
      const set = d.entradas[indiceExercicio].sets[indiceSet];
      set[campo] = valor;
      set.editada = true;
    });
  }

  toggleSetDone(indiceExercicio: number, indiceSet: number) {
    const draft = this.db.draft();
    const template = this.db.draftTemplate();
    if (!draft || !template) return;

    const entrada = draft.entradas[indiceExercicio];
    const set = entrada.sets[indiceSet];
    const ex = template.exercicios[indiceExercicio];
    const concluida = !set.concluida;
    const variante = entrada.variante ?? ex.movimento;
    if (concluida && !serieValida(ex, set)) {
      alert(`Informe ${ex.prescricao?.unidade === 's' ? 'os segundos' : 'as repetições'} em número inteiro positivo e, se aplicável, uma carga válida.`);
      return;
    }

    this.db.updateDraft(d => {
      const atual = d.entradas[indiceExercicio].sets[indiceSet];
      if (concluida) {
        atual.concluida = true;
        atual.variante = variante;
        if (variante && atual.rascunhos) delete atual.rascunhos[variante.id];
      } else if (atual.variante && variante && atual.variante.id !== variante.id) {
        const rascunhos = { ...atual.rascunhos, [atual.variante.id]: { kg: atual.kg, reps: atual.reps, editada: true } };
        d.entradas[indiceExercicio].sets[indiceSet] = {
          ...(rascunhos[variante.id] ?? { kg: '', reps: '', editada: false }), concluida: false, rascunhos
        };
      } else {
        atual.concluida = false;
        atual.variante = undefined;
      }
    });

    if (concluida) {
      this.restTimer.start(ex.descansoSegundos, `Descanso · ${variante?.nome ?? ex.nome}`);
    }
  }

  rir(ex: ExerciseDef) {
    const p = ex.prescricao;
    return !p ? '2–3' : p.rirMinimo === p.rirMaximo ? `${p.rirMinimo}` : `${p.rirMinimo}–${p.rirMaximo}`;
  }

  foraDaFaixa(ex: ExerciseDef, reps: string) {
    const valor = numeroRegistrado(reps);
    return !!ex.prescricao && valor !== null && (valor < ex.prescricao.minimo || valor > ex.prescricao.maximo);
  }

  getSugestao(i: number) {
    const chave = `${this.db.draft()?.id}:${i}:${this.db.draft()?.entradas[i]?.variante?.id ?? ''}`;
    return { chave, visivel: this.progresso()[i]?.aumentar && !this.ignoradas().includes(chave) };
  }

  ignorar(chave: string) {
    this.ignoradas.update(atual => [...atual, chave]);
  }

  trocar(i: number, id: string) {
    if (!this.db.trocarExercicio(i, id)) alert('Só é possível trocar o exercício quando há séries restantes.');
  }

  descartar() {
    if (confirm('Descartar esta sessão? Os dados registrados serão perdidos.')) {
      this.db.cancelSession();
      this.restTimer.stop();
    }
  }

  finalizar() {
    const pendentes = this.db.seriesPendentes();
    if (this.db.seriesEmOutraVariante() &&
        !confirm('Há séries não concluídas em outra variante. Finalizar sem registrar essas séries?')) return;
    if (pendentes && !confirm('Incluir as séries preenchidas e ainda não marcadas? Revise os valores antes de salvar.')) return;
    const ok = this.db.finishSession(pendentes);
    if (!ok) {
      alert('Registre pelo menos uma série e revise os valores preenchidos antes de finalizar.');
      return;
    }
    this.restTimer.stop();
    this.toast.show('Treino salvo! 💪');
  }
}
