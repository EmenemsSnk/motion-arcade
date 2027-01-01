import { Figure, figure } from './figures';
import { L } from './i18n';

export const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
export const text = (s: string, v: string) => { const e = $(s); if (e.textContent !== v) e.textContent = v; };
export const num = (n: number, digits = 0) => n.toLocaleString(L('pl-PL', 'en-GB'), { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Remembered between visits when the browser allows it. */
export const store = {
  get: (k: string) => { try { return localStorage.getItem('motion-arcade.' + k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem('motion-arcade.' + k, v); } catch { /* private mode */ } },
};

export function pop(t: string, cls = '') {
  const s = document.createElement('span'); s.textContent = t; s.className = cls;
  const box = $('#pops'); box.append(s); s.style.top = `${(box.children.length - 1) * 2.4}em`;
  s.addEventListener('animationend', () => s.remove());
}

export type Prompt = [Figure, string, boolean?] | null;
let shown = '';
/** The move the player should make. `true` marks the moment to do it. */
export function prompt(p: Prompt) {
  const key = p ? p.join() : '';
  if (key === shown) return;
  shown = key;
  const e = $('#prompt');
  if (!p) { e.className = ''; return; }
  e.innerHTML = figure(p[0]); e.append(p[1]); e.className = p[2] ? 'on now' : 'on';
}

export function big(t: string, say = false) { text('#big', t); $('#big').className = say ? 'say' : ''; }
