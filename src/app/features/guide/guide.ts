import { Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ToastService } from '../../core/services/toast.service';
import { TreinoDataService } from '../../core/services/treino-data.service';
import { SyncService } from '../../core/sync/sync.service';

@Component({
  selector: 'app-guide',
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './guide.html',
  styleUrl: './guide.css'
})
export class GuideComponent {
  public db = inject(TreinoDataService);
  private toast = inject(ToastService);
  public sync = inject(SyncService);

  public email = '';
  public senha = '';
  public entrando = false;

  public readonly guia = computed<[string, string][]>(() => [
    ['Frequência', this.db.programa() === 'abc'
      ? 'O ABC propõe até 6 sessões por semana e um dia de descanso. A sequência é A1 → B1 → C1 → A2 → B2 → C2, sem dias fixos. Se descansar, retome de onde parou. Reduza a frequência se não estiver se recuperando.'
      : 'No A/B original, use 3 sessões semanais como referência, alternando A e B sem dias fixos.'],
    ['Aquecimento', 'Faça 3–5 minutos de atividade leve e mobilidade dinâmica. Antes dos exercícios principais, faça séries progressivas sem fadigar. Não conte aquecimento como série efetiva.'],
    ['Intensidade', 'RIR significa repetições em reserva com boa técnica: RIR 0 = nenhuma, 1 = mais uma, 2 = mais duas, 3 = mais três. Use o alvo do exercício; reserve margem sobretudo nos compostos e não busque a falha em toda série de isoladores.'],
    ['Progressão dupla', 'Mantenha a carga enquanto sobe as repetições. Ao atingir o topo da faixa em todas as séries com técnica e RIR adequados, considere o menor aumento disponível. Exemplo: no supino 3×6–10, 10/9/9 pede manter; com 10/10/10 e RIR 2, você pode subir a carga e voltar à parte baixa da faixa.'],
    ['Descanso', 'Siga o intervalo do card: em geral 90 s a 3 min em compostos e 45–90 s em isoladores. Dê tempo para recuperar a técnica e as repetições.'],
    ['Execução', 'O ritmo 3-0-1 significa 3 segundos na fase excêntrica, nenhuma pausa e 1 segundo na concêntrica. Use amplitude controlada; não sacrifique a técnica para subir a carga.'],
    ['Recuperação e segurança', 'Interrompa se houver dor aguda, tontura ou perda de controle. Reduza volume ou frequência diante de fadiga persistente e procure orientação profissional para exercícios cuja técnica você não domina.']
  ]);

  public readonly parametros: [string, string, string][] = [
    ['Aquecimento geral', '3–5 minutos', 'Atividade leve e mobilidade dinâmica.'],
    ['Aquecimento específico', 'Séries progressivas', 'Antes dos exercícios principais, sem contar como séries efetivas.'],
    ['Exercícios compostos', '90–180 segundos', 'Consulte a faixa no card e recupere a técnica antes da próxima série.'],
    ['Exercícios isoladores', '45–90 segundos', 'O intervalo varia conforme o exercício.'],
    ['Progressão de carga', 'Repetições, depois carga', 'Só progrida se todas as séries alcançarem o topo com técnica e RIR adequados.']
  ];

  exportar() {
    this.db.exportCSV();
  }

  async entrar() {
    if (this.entrando) return;
    this.entrando = true;
    const ok = await this.sync.entrar(this.email.trim(), this.senha);
    this.senha = '';
    this.entrando = false;
    if (ok) this.toast.show('Conectado ☁️');
  }

  descricaoProblema(tipo: string, clientId: string): string {
    if (tipo === 'session') {
      const s = this.db.sessions().find(r => r.clientId === clientId);
      return s ? `Sessão de ${s.data.split('-').reverse().join('/')} · ${this.db.templateNome(s.treino, s.treinoNome)}` : 'Sessão';
    }
    const m = this.db.evo().find(r => r.clientId === clientId);
    return m ? `Medição de ${m.data.split('-').reverse().join('/')}` : 'Medição';
  }

  apagarTudo() {
    const aviso = this.sync.habilitado
      ? 'Apagar TODOS os dados deste aparelho (treinos, histórico e medições)? Registros já enviados continuam na conta e voltam a ser baixados ao sincronizar.'
      : 'Apagar TODOS os dados (treinos, histórico e medições)? Essa ação não pode ser desfeita.';
    if (confirm(aviso)) {
      this.db.resetAll();
      this.toast.show('Dados apagados');
    }
  }
}
