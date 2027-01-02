/** How hard the games are. Every game has its own table of what a level changes. */
export type Level = 'easy' | 'normal' | 'hard';
export const LEVELS: Level[] = ['easy', 'normal', 'hard'];
/** Each level keeps its own records; the normal one under the old name. */
export const recordAt = (id: string, level: Level) => (level === 'normal' ? id : `${id}-${level}`);
