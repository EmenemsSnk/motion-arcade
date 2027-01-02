import type { Motion } from '../engine/motion';

export interface Outcome { title: string; text: string; total: number; rows: [string, string, boolean?][]; ranking?: boolean }

/** What the shell (menu, calibration, pause, results) needs from a game. */
export interface Game {
  /** Name used on <body data-game> and for the stored record. */
  readonly id: string;
  /** Name the record is stored under, if one game keeps several. */
  readonly record?: string;
  begin(quick: boolean): void;
  /** One frame. `m.jumps` never counts jumps made while paused. */
  play(dt: number, m: Motion): void;
  /** Draws without moving anything. */
  still(m: Motion): void;
  /** Still running, so leaving the frame should pause it. */
  readonly active: boolean;
  /** Set once the final scene has been shown. */
  readonly outcome: Outcome | null;
  resized(): void;
  /** Something is being shown that the player may cut short. */
  readonly skippable?: boolean;
  cut?(): void;
  /** The results screen is up: keep the scene alive behind it. */
  after(dt: number, m: Motion): void;
}
