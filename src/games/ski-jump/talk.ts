/** Mietek and Bożena at the microphone. Pure: says what would be said, and never the same thing twice in a row. */
import { L } from '../../ui/i18n';
import type { Jump } from './sim';

export type Moment = 'hello' | 'trial' | 'tried' | 'guest' | 'bar' | 'perfect' | 'weak' | 'early' | 'missed' | 'gust' | 'wobble' | 'soar' | 'far' | 'landGood' | 'landOk' | 'landShort' | 'fall' | 'short' | 'retry' | 'down' | 'lead' | 'behind';
export interface Line { who: string; text: string; second: boolean; urgent: boolean }

const MIETEK = 'Mietek', BOZENA = () => L('Bożena', 'Bozena');
/** [second voice, text]. Called anew each time, because the language may change. */
const lines = (name: string, m: string): Record<Moment, [boolean, string][]> => ({
  hello: [[false, L('Dzień dobry państwu, witamy ze skoczni!', 'Good afternoon and welcome to the hill!')], [false, L('Trybuny pełne, oscypki gorące, zaczynamy!', 'The stands are full, the cheese is hot, off we go!')]],
  trial: [[false, L('Seria próbna. Spokojnie, to się jeszcze nie liczy.', 'A trial jump. Take it easy, this one does not count.')], [true, L('Najpierw skok na rozgrzewkę.', 'First a jump to warm up.')]],
  tried: [[true, L('Rozgrzewka za nami. Teraz skaczemy na punkty!', 'That was the warm-up. Now it counts!')], [false, L('Dobrze, próba zaliczona. Zaczynamy konkurs!', 'Good, the trial is done. Let the contest begin!')]],
  guest: [[true, L(`Na belce ${name}. Zobaczmy, co dziś pokaże.`, `On the bar: ${name}. Let us see what today brings.`)], [false, L(`A teraz ${name}, faworyt bukmacherów.`, `And now ${name}, the bookmakers' favourite.`)]],
  bar: [[false, L('Cisza na trybunach. Teraz reprezentant gospodarzy!', 'The stands go quiet. Now for the home favourite!')], [true, L('Zielone światło. Można ruszać.', 'The light is green. Ready to go.')], [false, L('Ostatni raz poprawia gogle…', 'One last touch to the goggles…')]],
  perfect: [[false, L('Co za wybicie! W punkt!', 'What a take-off! Spot on!')], [true, L('Idealnie na progu!', 'Perfect at the edge!')]],
  weak: [[true, L('Troszkę nie trafione wybicie.', 'The timing was a little off.')], [false, L('Próg nie ten, ale leci!', 'Not quite the edge, but still flying!')]],
  early: [[false, L('Oj, za wcześnie!', 'Oh, too early!')], [true, L('Spieszy się na obiad?', 'Late for lunch?')]],
  missed: [[true, L('Zapomniał się wybić… Zdarza się.', 'Nobody jumped there… It happens.')], [false, L('Gdzie było wybicie?!', 'Where was the take-off?!')]],
  gust: [[true, L('Uwaga, podmuch z boku!', 'Careful, a gust from the side!')], [false, L('Wieje jak w kieleckim!', 'That wind means business!')]],
  wobble: [[false, L('Trzymaj to! Trzymaj!', 'Hold it! Hold it!')], [true, L('Oj, przechyla go mocno!', 'Oh, leaning badly!')]],
  soar: [[false, L('Złapane noszenie! Ciągnie, ciągnie!', 'Caught the rising air! Up, up!')], [true, L('Pięknie poniosło!', 'Beautifully carried!')]],
  far: [[false, L('Leci, leci, leci…!', 'Flying, flying, flying…!')], [true, L('To jeszcze nie koniec!', 'And it is not over yet!')]],
  landGood: [[false, L(`${m} metrów! Ależ odległość!`, `${m} metres! What a distance!`)], [true, L(`${m}! Trybuny oszalały!`, `${m}! The crowd goes wild!`)]],
  landOk: [[true, L(`${m} metrów. Solidny skok.`, `${m} metres. A solid jump.`)], [false, L(`Jest ${m} metrów, przyzwoicie.`, `That is ${m} metres, quite decent.`)]],
  landShort: [[true, L(`${m} metrów. Będzie co poprawiać.`, `${m} metres. Room to improve.`)], [false, L(`Tylko ${m}. Oj, nie poniosło.`, `Only ${m}. No help from the air.`)]],
  fall: [[false, L('O nieee! Upadek!', 'Oh nooo! A fall!')], [true, L('Ojej! Nie mogę na to patrzeć!', 'Oh dear! I cannot look!')]],
  short: [[false, L('Za wcześnie! Narty zahaczyły o tor!', 'Far too early! The skis caught the track!')], [true, L('Oj! Próg był dalej!', 'Ouch! The edge was further on!')]],
  retry: [[true, L('To tylko próba. Wracamy na belkę!', 'Only a trial. Back to the bar!')], [false, L('Otrzepać się ze śniegu i jeszcze raz.', 'Shake off the snow and try again.')]],
  down: [[true, L('Macha ręką, wszystko w porządku. Uff.', 'A wave of the hand, all is well. Phew.')], [false, L('Cały i zdrowy. Narty znajdziemy na wiosnę.', 'Safe and sound. The skis will turn up in spring.')]],
  lead: [[false, L('I mamy prowadzenie!', 'And that takes the lead!')], [true, L('Na czele! Babcia w szoku!', 'In front! Grandma is in shock!')]],
  behind: [[true, L('Do lidera jeszcze trochę brakuje.', 'Still some way behind the leader.')], [false, L('Następny skok musi być dłuższy.', 'The next one has to be longer.')]],
});
const URGENT: Moment[] = ['fall', 'short', 'perfect', 'soar', 'landGood', 'landOk', 'landShort', 'early'];

export class Talk {
  private used = new Map<Moment, number>();
  constructor(private first = 0) {}
  say(k: Moment, name = '', metres = ''): Line {
    const all = lines(name, metres)[k], n = this.used.get(k) ?? this.first; this.used.set(k, n + 1);
    const [second, text] = all[n % all.length]; return { who: second ? BOZENA() : MIETEK, text, second, urgent: URGENT.includes(k) };
  }
}

export const LOSS = (j: Jump): [string, string] => {
  const { tuck, push, balance, air } = j.parts, worst = Math.min(tuck, push, balance), n = (v: number) => Math.round(-v) + ' m';
  if (j.short) return [L('Wybicie dużo za wcześnie: narty wróciły na tor i zahaczyły. Poczekaj na krawędź.', 'You jumped far too early: the skis came down on the track and caught. Wait for the edge.'), 'push'];
  if (j.fell) return [L('Przed lądowaniem wyprostuj lot.', 'Level out before you land.'), 'balance'];
  if (worst > -4 && air < 5) return [L('Podskocz, gdy pojawi się noszenie: to najwięcej metrów.', 'Jump when rising air shows up: that is where the metres are.'), 'air'];
  if (worst > -4) return [L('Świetny skok. Tu prawie nic już nie urwiesz.', 'Great jump. There is hardly anything left to gain.'), ''];
  if (worst === tuck) return [L(`Trzymaj przysiad do samego progu (uciekło ${n(tuck)}).`, `Stay low until the very edge (${n(tuck)} lost).`), 'tuck'];
  if (worst === push) return [L(`Wybij się tuż przy progu (uciekło ${n(push)}).`, `Jump right at the edge (${n(push)} lost).`), 'push'];
  return [L(`Prostuj lot krótkimi przechyłami (uciekło ${n(balance)}).`, `Level out with short leans (${n(balance)} lost).`), 'balance'];
};
