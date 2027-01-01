/** Polish and English side by side, so a joke and its translation are never far apart. */
export type Lang = 'pl' | 'en';
let now: Lang = 'pl';
export const lang = () => now;
/** Picks the text for the language in use. Call it when the text is shown, not when the page loads. */
export const L = <T>(pl: T, en: T): T => (now === 'pl' ? pl : en);
/** Polish for anyone whose browser asks for it, English for everyone else. */
export const preferred = (saved: string | null, languages: readonly string[]): Lang =>
  saved === 'pl' || saved === 'en' ? saved : (languages.find((l) => /^(pl|en)\b/i.test(l)) ?? 'en').slice(0, 2).toLowerCase() as Lang;

const signs: (() => void)[] = [];
/** Draws something with words on it, and again when the language changes or the font arrives. */
export const repaint = () => signs.forEach((draw) => draw());
export function paint(draw: () => void) { signs.push(draw); draw(); }

/** Sets the language and swaps the fixed texts of the page: Polish stands in the HTML, English in data-en. */
export function setLang(l: Lang, root: Document = document) {
  now = l; root.documentElement.lang = l; root.documentElement.dataset.lang = l;
  for (const e of root.querySelectorAll<HTMLElement>('[data-en]')) {
    const s = e.dataset; s.pl ??= e.textContent ?? ''; e.textContent = (l === 'pl' ? s.pl : s.en) ?? '';
  }
  for (const e of root.querySelectorAll<HTMLElement>('[data-en-label]')) { const s = e.dataset; s.plLabel ??= e.getAttribute('aria-label') ?? ''; e.setAttribute('aria-label', (l === 'pl' ? s.plLabel : s.enLabel) ?? ''); }
  repaint();
}
