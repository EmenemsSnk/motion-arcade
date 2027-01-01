/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import page from '../index.html?raw';
import { L, lang, preferred } from '../src/ui/i18n';

const POLISH = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;
describe('language', () => {
  it('follows the player, then the browser', () => {
    expect(preferred(null, ['pl-PL', 'en'])).toBe('pl'); expect(preferred(null, ['de-DE', 'pl'])).toBe('pl'); expect(preferred(null, ['de-DE'])).toBe('en'); expect(preferred(null, [])).toBe('en');
    expect(preferred('en', ['pl'])).toBe('en'); expect(preferred('xx', ['EN-us'])).toBe('en'); expect(lang()).toBe('pl'); expect(L('a', 'b')).toBe('a');
  });
  it('the page has English for every Polish text', () => {
    const html = page.replace(/<svg[\s\S]*?<\/svg>/g, '');
    for (const [, tag, body] of html.matchAll(/<((?:h\d|p|button|span|small|i|em)\b[^>]*)>([^<]*\p{L}[^<]*)</gu)) {
      if (/class="(sound|shakes)"|id="(eyes|gap|jUnit)"/.test(tag) || /^(Yeti Run|Last Chance Keeper|Menu|Motion.*Arcade)$/.test(body)) continue; // filled in by the game, or the same in both
      expect(tag, body).toMatch(/data-en="[^"]+"/);
    }
    for (const [, tag] of html.matchAll(/<(\w+[^>]*aria-label=[^>]*)>/g)) expect(tag).toContain('data-en-label=');
    expect([...html.matchAll(/data-en(?:-label)?="([^"]*)"/g)].filter((m) => POLISH.test(m[1]))).toEqual([]);
  });
  it('no Polish text stands in the code without English next to it', () => {
    const files = import.meta.glob<string>('../src/**/*.ts', { query: '?raw', import: 'default', eager: true }); expect(Object.keys(files).length).toBeGreaterThan(20);
    for (const [f, source] of Object.entries(files)) source.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/ .*$/, '');
      // Tables that are translated whole are checked by eye in the browser.
      if (/hints\(|^ {2}(nobody|'too-|headroom|hips|center|hold|finish|caught)|row\('|fonts\.load/.test(code)) return;
      if (POLISH.test(code)) expect(code, `${f}:${i + 1}`).toMatch(/\bL\(/);
    });
  });
});
