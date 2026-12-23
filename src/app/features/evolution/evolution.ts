import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Measurement } from '../../core/models/app.models';
import { ToastService } from '../../core/services/toast.service';
import { TreinoDataService } from '../../core/services/treino-data.service';
import { parseNumber, todayISO } from '../../core/utils/format.util';
import { semanaAtual } from '../../core/utils/workout-progress.util';

type Metrica = 'peso' | 'cintura' | 'peito' | 'braco' | 'coxa';

interface Ponto {
  data: string;
  valor: number;
}

interface GraficoPeso {
  viewBox: string;
  area: string;
  linha: string;
  pontos: { x: number; y: number }[];
  inicio: string;
  fim: string;
}

interface Resumo {
  ultima: Measurement;
  deltaPeso: number | null;
  deltaCintura: number | null;
  deltaBraco: number | null;
  deltaPeito: number | null;
  deltaCoxa: number | null;
}

@Component({
  selector: 'app-evolution',
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './evolution.html',
  styleUrl: './evolution.css'
})
export class EvolutionComponent {
  public db = inject(TreinoDataService);
  private toast = inject(ToastService);

  public novaMedicao = this.medicaoVazia();
  public readonly periodo = signal<'30' | '90' | 'todos'>('todos');
  public readonly metrica = signal<Metrica>('peso');
  public readonly resumoSemanal = computed(() => semanaAtual(this.db.sessions()));
  public readonly metricas: { id: Metrica; nome: string }[] = [
    { id: 'peso', nome: 'Peso' }, { id: 'cintura', nome: 'Cintura' }, { id: 'peito', nome: 'Peito' },
    { id: 'braco', nome: 'Braço' }, { id: 'coxa', nome: 'Coxa' }
  ];

  public listaOrdenada = computed(() => [...this.db.evo()].sort((a, b) => (a.data < b.data ? 1 : -1)));
  private readonly listaNoPeriodo = computed(() => {
    const periodo = this.periodo();
    if (periodo === 'todos') return this.listaOrdenada();
    const hoje = new Date();
    const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - Number(periodo) + 1);
    return this.listaOrdenada().filter(e => e.data >= todayISO(inicio) && e.data <= todayISO(hoje));
  });

  public resumo = computed<Resumo | null>(() => {
    const lista = this.listaNoPeriodo();
    if (!lista.length) return null;
    const ultima = { ...lista[0] };
    const diferenca = (campo: Metrica) => {
      const valores = lista.map(e => e[campo]).filter(valor => parseNumber(valor) !== null);
      ultima[campo] = valores[0] ?? '';
      return valores.length >= 2 ? this.delta(valores[valores.length - 1], valores[0]) : null;
    };
    return {
      ultima,
      deltaPeso: diferenca('peso'),
      deltaCintura: diferenca('cintura'),
      deltaBraco: diferenca('braco'),
      deltaPeito: diferenca('peito'),
      deltaCoxa: diferenca('coxa')
    };
  });

  public chart = computed<GraficoPeso | null>(() => {
    const pontos: Ponto[] = [...this.listaNoPeriodo()]
      .reverse()
      .map(e => ({ data: e.data, valor: parseNumber(e[this.metrica()]) }))
      .filter((p): p is Ponto => p.valor !== null);
    return this.construirGrafico(pontos);
  });

  salvar() {
    const m = this.novaMedicao;
    if (!m.peso && !m.cintura && !m.peito && !m.braco && !m.coxa) {
      alert('Preencha pelo menos uma medida.');
      return;
    }
    this.db.addEvo({ ...m, data: m.data || todayISO() });
    this.novaMedicao = this.medicaoVazia();
    this.toast.show('Medição salva 📈');
  }

  excluir(id: number) {
    if (confirm('Excluir esta medição?')) {
      this.db.removeEvo(id);
    }
  }

  /** Classe CSS (up/down/same) da variação. `inverter` troca o sentido "bom" (ex.: cintura menor é melhor). */
  variacaoClasse(delta: number | null, inverter = false): string {
    if (delta === null || Math.abs(delta) < 0.05) return 'same';
    return (delta > 0) !== inverter ? 'up' : 'down';
  }

  variacaoTexto(delta: number | null): string {
    if (delta === null) return '—';
    if (Math.abs(delta) < 0.05) return 'sem variação';
    return `${delta > 0 ? '+' : ''}${delta.toFixed(1)} no período`;
  }

  private delta(a: string, b: string): number | null {
    const na = parseNumber(a);
    const nb = parseNumber(b);
    if (na === null || nb === null) return null;
    return nb - na;
  }

  private medicaoVazia(): Omit<Measurement, 'id'> {
    return { data: todayISO(), peso: '', cintura: '', peito: '', braco: '', coxa: '', sono: '', observacoes: '' };
  }

  private construirGrafico(pontos: Ponto[]): GraficoPeso | null {
    if (pontos.length < 2) return null;

    const largura = 340;
    const altura = 130;
    const margem = 16;
    const valores = pontos.map(p => p.valor);
    let min = Math.min(...valores);
    let max = Math.max(...valores);
    if (max - min < 1) {
      min -= 1;
      max += 1;
    }
    const amplitude = max - min || 1;

    const coords = pontos.map((p, i) => ({
      x: margem + (i * (largura - 2 * margem)) / (pontos.length - 1),
      y: altura - margem - ((p.valor - min) / amplitude) * (altura - 2 * margem)
    }));

    const linha = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const area = `${margem},${altura - margem} ${linha} ${largura - margem},${altura - margem}`;

    return {
      viewBox: `0 0 ${largura} ${altura}`,
      area,
      linha,
      pontos: coords,
      inicio: this.formatarDataCurta(pontos[0].data),
      fim: this.formatarDataCurta(pontos[pontos.length - 1].data)
    };
  }

  private formatarDataCurta(iso: string): string {
    const [, mes, dia] = iso.split('-');
    return `${dia}/${mes}`;
  }
}
