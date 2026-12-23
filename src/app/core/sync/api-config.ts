import { InjectionToken } from '@angular/core';

/** Substituído no build via `define` (angular.json ou `ng build --define`). Vazio desativa a sincronização. */
declare const TREINAI_API_URL: string | undefined;

/** Aceita apenas HTTPS, ou HTTP em localhost para desenvolvimento. Retorna '' para valores inválidos. */
export function normalizarApiUrl(valor: string | undefined): string {
  const texto = (valor ?? '').trim().replace(/\/+$/, '');
  if (!texto) return '';
  try {
    const url = new URL(texto);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol === 'https:' || (url.protocol === 'http:' && local)) return texto;
  } catch {
    /* tratado abaixo */
  }
  console.warn('TREINAI_API_URL inválida; sincronização desativada.');
  return '';
}

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => normalizarApiUrl(typeof TREINAI_API_URL === 'string' ? TREINAI_API_URL : '')
});
