/** "How to jump": four pictures of a ski jump and what the player does at each, for the camera and for the keyboard. */
import { Figure, figure } from './figures';
import { L } from './i18n';

// Seen from the side, always flying to the right. Red is what moves, as in the prompts.
const SCENE = {
  run: '<path class="snow" d="M0 30 150 84V100H0z"/><path class="ski" d="M34 39 88 58.500q5 1.500 7-3"/><circle cx="82" cy="33" r="7"/><path class="man" d="M60 46l17 1-13 -14M77 47l-15 1M64 33 48 42"/><path class="move" d="M100 20v18m-6-6 6 6 6-6"/>',
  edge: '<path class="snow" d="M0 52 84 76V100H0z"/><path class="ski" d="M40 60 94 75q5 1 7-3"/><circle cx="92" cy="27" r="7"/><path class="man" d="M68 66 74 50 86 36M85 38 70 46"/><path class="move" d="M112 62V34m-7 8 7-8 7 8"/>',
  fly: '<path class="snow" d="M0 84 150 100V100H0z"/><path class="ski" d="M50 62 108 40q5-2 5-7M46 70 110 52q5-2 5-7"/><circle cx="108" cy="24" r="7"/><path class="man" d="M72 56 84 44 102 29M99 31 80 38"/><path class="move" d="M16 36h22M10 48h22M16 60h22"/>',
  land: '<path class="snow" d="M0 62 150 88V100H0z"/><path class="ski" d="M26 65 78 74q5 1 7-3M60 72 112 81q5 1 7-3"/><circle cx="78" cy="22" r="7"/><path class="man" d="M58 70 64 58 75 48 76 31M75 48 90 58 88 74M76 35 54 30M76 35 98 30"/><path class="move" d="M128 34v22m-7-8 7 8 7-8"/>',
};
const cap = (k: string) => `<kbd>${k}</kbd>`;
interface Step { scene: keyof typeof SCENE; move: Figure; keys: string; title: string; body: string; board: string }
const steps = (): Step[] => [
  { scene: 'run', move: 'crouch', keys: cap('↓'), title: L('Najazd', 'In-run'), body: L('Przysiądź, żeby ruszyć, i zostań nisko aż do progu. Kto wstaje, ten wyraźnie zwalnia.', 'Crouch to set off and stay low all the way to the edge. Standing up slows you down a lot.'), board: L('Wciśnij i trzymaj aż do progu. Kto puszcza, ten wyraźnie zwalnia.', 'Press and hold all the way to the edge. Letting go slows you down a lot.') },
  { scene: 'edge', move: 'jump', keys: cap(L('spacja', 'space')), title: L('Wybicie', 'Take-off'), body: L('Podskocz, gdy narty dojeżdżają do krawędzi. Trochę za wcześnie lub za późno: krótszy skok. Dużo za wcześnie: upadek.', 'Jump as your skis reach the edge. A little early or late: a shorter jump. Far too early: a fall.'), board: L('Wciśnij, gdy narty dojeżdżają do krawędzi. Trochę za wcześnie lub za późno: krótszy skok. Dużo za wcześnie: upadek.', 'Press as your skis reach the edge. A little early or late: a shorter jump. Far too early: a fall.') },
  { scene: 'fly', move: 'lean', keys: cap('←') + cap('→'), title: L('Lot', 'Flight'), body: L('Stój prosto, narty same ułożą się w V. Gdy Cię przechyla, lekko pochyl się w drugą stronę. Na hasło „Noszenie” podskocz albo unieś ręce: poniesie Cię dalej.', 'Stand straight, the V opens by itself. When you tip over, lean gently the other way. When it says “Rising air”, jump or raise your arms: it carries you further.'), board: L('Gdy Cię przechyla, krótko wciśnij strzałkę w drugą stronę. Na hasło „Noszenie” wciśnij spację: poniesie Cię dalej.', 'When you tip over, tap the arrow the other way. When it says “Rising air”, press space: it carries you further.') },
  { scene: 'land', move: 'lunge', keys: cap('↓'), title: L('Lądowanie', 'Landing'), body: L('Tuż nad śniegiem ugnij kolana albo zrób wykrok. To telemark, sędziowie dają za niego wyższe noty. Lądując w przechyle, upadniesz.', 'Just above the snow bend your knees or step forward. That is a telemark and the judges love it. Land tilted and you fall.'), board: L('Wciśnij tuż nad śniegiem. To telemark, sędziowie dają za niego wyższe noty. Lądując w przechyle, upadniesz.', 'Press just above the snow. That is a telemark and the judges love it. Land tilted and you fall.') },
];
export function howToJump(box: Element, keyboard: boolean) {
  box.innerHTML = steps().map((s, i) => `<li><svg class="scene" viewBox="0 0 150 100" aria-hidden="true">${SCENE[s.scene]}</svg><h3><i>${i + 1}</i>${s.title}<span>${keyboard ? s.keys : figure(s.move)}</span></h3><p>${keyboard ? s.board : s.body}</p></li>`).join('');
}
