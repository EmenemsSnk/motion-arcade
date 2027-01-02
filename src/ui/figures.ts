/** Stick figures for the move prompts: readable from across the room. */
const F = {
  lean: '<circle cx="66" cy="16" r="12"/><path d="M61 32 46 66M46 66l-12 28M46 66l14 28M58 38 36 48M58 38l18 18"/><path class="move" d="M84 40h12m-5-6 6 6-6 6M24 40H8m5-6-6 6 6 6"/>',
  left: '<circle cx="44" cy="16" r="12"/><path d="M48 32 62 66M62 66 48 94M62 66l12 28M52 38l22 10M52 38 34 56"/><path class="move" d="M30 78H6m10-10L6 78l10 10"/>',
  right: '<circle cx="56" cy="16" r="12"/><path d="M52 32 38 66M38 66l14 28M38 66 26 94M48 38 26 48M48 38l18 18"/><path class="move" d="M70 78h24M84 68l10 10-10 10"/>',
  jump: '<circle cx="50" cy="13" r="12"/><path d="M50 28v28M50 56 34 72l4 12M50 56l16 16-4 12M50 36 30 28M50 36l20-8"/><path class="move" d="M16 84V56m-7 8 7-8 7 8M84 84V56m-7 8 7-8 7 8"/>',
  crouch: '<circle cx="50" cy="40" r="12"/><path d="M50 54v18M50 72 30 74l6 20M50 72l20 2-6 20M50 60 32 62M50 60l18 2"/><path class="move" d="M16 26v26m-7-8 7 8 7-8M84 26v26m-7-8 7 8 7-8"/>',
  up: '<circle cx="50" cy="28" r="12"/><path d="M50 42v26M50 68 38 95M50 68l12 27"/><path class="move" d="M50 48 28 34V8M50 48l22-14V8"/>',
  wide: '<circle cx="50" cy="18" r="12"/><path d="M50 32v32M50 64 38 94M50 64l12 30"/><path class="move" d="M50 40H8M50 40h42"/>',
  turn: '<circle cx="50" cy="16" r="12"/><path d="M50 30v32M50 62 40 92M50 62l12 30M50 38l-8 18M50 38l10 16"/><path class="move" d="M18 50c0 22 64 22 64 0m-8 6 8-8 7 9"/>',
  flap: '<circle cx="50" cy="20" r="12"/><path d="M50 34v30M50 64 38 94M50 64l12 30M50 42 22 34M50 42l28-8"/><path class="move" d="M12 24v32m-7-8 7 8 7-8M12 24l-6 7M12 24l6 7M88 24v32m-7-8 7 8 7-8M88 24l-6 7M88 24l6 7"/>',
  lunge: '<circle cx="50" cy="20" r="12"/><path d="M50 34v26M50 42H14M50 42h36"/><path class="move" d="M50 60 28 68v24M50 60l18 14 18 18"/>',
  stand: '<circle cx="50" cy="16" r="12"/><path d="M50 30v34M50 64 42 95M50 64l8 31M50 38 38 62M50 38l12 24"/>',
  one: '<circle cx="50" cy="28" r="12"/><path d="M50 42v26M50 68 38 95M50 68l12 27M50 48 32 66"/><path class="move" d="M50 48l22-14V8"/>',
};
export type Figure = keyof typeof F;
export const figure = (f: Figure) => `<svg viewBox="0 0 100 100" aria-hidden="true">${F[f]}</svg>`;
