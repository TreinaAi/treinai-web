import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { TreinoDataService } from '../../core/services/treino-data.service';
import { SyncService } from '../../core/sync/sync.service';
import { RestTimerService } from '../../core/services/rest-timer.service';
import { RestTimerBarComponent } from '../../shared/rest-timer-bar/rest-timer-bar';
import { ToastComponent } from '../../shared/toast/toast';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, RestTimerBarComponent, ToastComponent],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css'
})
export class MainLayoutComponent {
  private router = inject(Router);
  public db = inject(TreinoDataService);
  public sync = inject(SyncService);

  /** Resumo curto da sincronização exibido no topo (apenas quando a API está configurada). */
  public syncStatus = computed(() => {
    const sync = this.sync;
    if (!sync.usuario()) return { texto: 'Entrar', alerta: sync.pendentes() > 0 };
    if (sync.sincronizando()) return { texto: 'Sincronizando…', alerta: false };
    if (sync.problemas().length || sync.mensagem()) return { texto: 'Verificar', alerta: true };
    if (!sync.online()) return { texto: 'Offline', alerta: sync.pendentes() > 0 };
    if (sync.pendentes()) return { texto: `${sync.pendentes()} pendente(s)`, alerta: false };
    return { texto: 'Sincronizado', alerta: false };
  });
  public timer = inject(RestTimerService);

  private urlAtual = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );

  /** Subtítulo exibido no topo, variando conforme a aba ativa e o estado do treino. */
  public subtitle = computed(() => {
    const url = this.urlAtual();
    if (url.startsWith('/workout')) {
      const draft = this.db.draft();
      return draft ? `Sessão em andamento · ${this.db.templateNome(draft.treino, draft.template?.nome)}` : 'Escolha o treino do dia';
    }
    if (url.startsWith('/history')) {
      return `${this.db.sessions().length} sessão(ões) registrada(s)`;
    }
    if (url.startsWith('/evolution')) {
      return 'Peso e medidas corporais';
    }
    if (url.startsWith('/guide')) {
      return 'Guia de uso e parâmetros';
    }
    return 'Registro de treinos';
  });
}
