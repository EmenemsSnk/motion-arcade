/** The commentators' voices. Only voices that live on this device are used: others would send the text to somebody's server. */
import { lang } from './i18n';

const engine = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
engine?.getVoices(); // some browsers start loading the list only when asked

export function speak(text: string, second: boolean, urgent: boolean) {
  if (!engine) return;
  const mine = engine.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith(lang())); if (!mine.length) return;
  if (engine.speaking) { if (!urgent) return; engine.cancel(); }
  const u = new SpeechSynthesisUtterance(text); u.voice = mine[second ? mine.length - 1 : 0]; u.lang = u.voice.lang; u.rate = urgent ? 1.3 : 1.15; u.pitch = second ? 1.25 : 0.85; u.volume = 0.9;
  engine.speak(u);
}
export const hush = () => engine?.cancel();
