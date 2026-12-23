import { vi } from 'vitest';
import { RestTimerService } from './rest-timer.service';

describe('RestTimerService', () => {
  it('pausa, retoma, ajusta e reinicia sem perder o intervalo recomendado', () => {
    vi.useFakeTimers();
    const timer = new RestTimerService();
    try {
      timer.start(60, 'Descanso · Supino');
      vi.advanceTimersByTime(5_000);
      timer.togglePause();
      vi.advanceTimersByTime(10_000);
      expect(timer.remaining()).toBe(55);
      timer.addTime(15);
      expect(timer.remaining()).toBe(70);
      timer.togglePause();
      vi.advanceTimersByTime(2_000);
      expect(timer.remaining()).toBe(68);
      timer.restart();
      expect(timer.remaining()).toBe(60);
      timer.stop();
      expect(timer.visible()).toBe(false);
    } finally {
      timer.stop();
      vi.useRealTimers();
    }
  });
});
