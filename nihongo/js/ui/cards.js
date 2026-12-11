/* Flashcards for vocabulary and kanji, scheduled with FSRS.
   #/cards/<vocab|kanji>/learn    new cards: look at each one, then test yourself on all of them
   #/cards/<vocab|kanji>/review   what's due
   You grade yourself: Again (forgot), Hard, Good, Easy. Each button shows when you'll see the card next. */
import { h, icon, btn, haptic, frag } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { vocab, kanji, wordCard, kanjiCard, DECKS } from '../lib/vocab.js';
import { srs, isDue, untilText } from '../lib/srs.js';
import { AGAIN, HARD, GOOD, EASY } from '../lib/fsrs.js';
import { shuffle } from '../lib/data.js';
import { settings, log } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { tts } from '../lib/speech.js';
import { topbar, empty, say } from './parts.js';
import { wordFront, wordBack, kanjiFront, kanjiBack } from './kparts.js';

const GRADES = [[AGAIN, 'Again', 'again'], [HARD, 'Hard', 'hard'], [GOOD, 'Good', 'good'], [EASY, 'Easy', 'easy']];
const short = (ms) => ms < 3600e3 ? Math.max(1, Math.round(ms / 60e3)) + ' min' : ms < 864e5 ? Math.round(ms / 3600e3) + ' h' : ms < 30 * 864e5 ? Math.round(ms / 864e5) + ' d' : ms < 365 * 864e5 ? Math.round(ms / (30 * 864e5)) + ' mo' : (ms / (365 * 864e5)).toFixed(1) + ' y';

export async function render(ctx) {
  const { root, params } = ctx;
  const deck = params[0] === 'kanji' ? 'kanji' : 'vocab', mode = params[1] === 'learn' ? 'learn' : 'review', isV = deck === 'vocab';
  const items = isV ? await vocab.words() : await kanji.all();
  const exs = isV ? await vocab.examples() : {};
  const idOf = isV ? (w) => wordCard(w.id) : (k) => kanjiCard(k.c);
  const byCard = new Map(items.map(x => [idOf(x), x]));
  const back = isV ? '/v' : '/k';
  let queue = [];
  if (mode === 'learn') {
    const have = new Set((await srs.deck(deck)).map(c => c.id));
    const per = +settings.get(isV ? 'newWords' : 'newKanji') || (isV ? 10 : 5);
    const fresh = items.filter(x => !have.has(idOf(x))).slice(0, per);
    queue = [...fresh.map(x => ({ x, intro: true })), ...shuffle(fresh).map(x => ({ x }))];
  } else {
    for (const c of await srs.due(deck)) { const x = byCard.get(c.id); if (x) queue.push({ x }); }
  }
  const title = `${DECKS[deck].name}: ${mode === 'learn' ? 'new' : 'review'}`;
  const bar = topbar({ title, back });
  const head = h('div.qhead'), card = h('div.fcard'), actions = h('div.fact');
  root.append(bar, head, card, actions);
  if (!queue.length) {
    const next = (await srs.deck(deck)).sort((a, b) => a.due - b.due)[0];
    card.replaceChildren(frag(h('div.score', '✓'), h('div.prompt', mode === 'review' ? 'Nothing due right now.' : 'You’ve started every card in this deck.'), next ? h('p.mini', 'Next review ' + untilText(next.due) + '.') : null));
    actions.replaceChildren(h('div.cta-row', mode === 'review' ? btn('btn primary', icon('plus', 18) + 'Learn new ones', () => nav.go(`/cards/${deck}/learn`)) : null, btn('btn ghost', 'Back', () => nav.back(back))));
    return () => bar._off && bar._off();
  }
  const total = queue.length;
  let i = 0, again = 0, done = 0;
  const repeats = {};
  paint();

  function front(x) { return isV ? wordFront(x) : kanjiFront(x); }
  async function backOf(x) { return isV ? wordBack(x, exs[x.id] || []) : kanjiBack(x, await kanji.strokes(x.c)); }
  async function paint() {
    tts.stop();
    const it = queue[i];
    if (!it) return finish();
    const x = it.x, id = idOf(x), c = await srs.get(id);
    head.replaceChildren(h('span', `${Math.min(i + 1, queue.length)} / ${queue.length}`), h('span', it.intro ? 'New' : c ? 'Review' : 'Test yourself'));
    if (it.intro) {
      card.replaceChildren(...front(x), h('div.fsep'), ...(await backOf(x)));
      if (isV && settings.get('autoPlay')) say({ j: x.w });
      actions.replaceChildren(h('div.cta-row', btn('btn primary', 'Next', () => { i++; paint(); scrollTo(0, 0); })));
      return;
    }
    card.replaceChildren(...front(x));
    actions.replaceChildren(h('div.cta-row', btn('btn primary big', 'Show answer', () => reveal(x, id, c))));
  }
  async function reveal(x, id, c) {
    card.append(h('div.fsep'), ...(await backOf(x)));
    if (isV && settings.get('autoPlay')) say({ j: x.w });
    const pv = await srs.preview(c || { id, deck });
    actions.replaceChildren(h('div.grades', GRADES.map(([g, label, cls]) => btn('grade.' + cls, `<b>${label}</b><small>${short(pv[g])}</small>`, () => grade(x, id, g)))));
  }
  async function grade(x, id, g) {
    haptic();
    if (!(await srs.get(id))) { await srs.add(id, deck); activity.add(isV ? 'newWords' : 'newKanji', 1); }
    const c = await srs.rate(id, g);
    log.add({ item: id, kind: deck, ok: g > AGAIN }).catch(() => {});
    activity.add('reviews', 1); activity.add(g > AGAIN ? 'ok' : 'bad', 1);
    done++;
    if (g === AGAIN) again++;
    if (c && isDue(c) && (repeats[id] = (repeats[id] || 0) + 1) <= 3) queue.push({ x });
    i++; paint(); scrollTo(0, 0);
  }
  async function finish() {
    tts.stop();
    head.replaceChildren();
    if (mode === 'learn') {
      const t = await activity.today(), per = +settings.get(isV ? 'newWords' : 'newKanji') || (isV ? 10 : 5);
      if ((t[isV ? 'newWords' : 'newKanji'] || 0) >= per) activity.done(isV ? 'words' : 'kanji');
    } else activity.done(deck + 'Review');
    const right = done ? Math.round((done - again) / done * 100) : 100;
    card.replaceChildren(h('div.score', right + '%'), h('div.prompt', `${done} answers · ${again} “Again”`), h('p.mini', mode === 'learn' ? 'These are in your reviews now. They come back soon, then less and less often.' : 'All done for now.'));
    actions.replaceChildren(h('div.cta-row', mode === 'learn' ? btn('btn primary', 'Learn more', () => nav.go(`/cards/${deck}/learn`, { replace: true })) : btn('btn primary', 'Done', () => nav.go('/review')), btn('btn ghost', 'Back', () => nav.back(back))));
  }
  return () => { tts.stop(); bar._off && bar._off(); };
}
