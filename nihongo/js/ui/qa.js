/* Answer the question: real conversation questions, answered out loud in your own words.
   Then compare with two model answers (short, and fuller with N4/N3 patterns) and steal the pattern.
   {{name}} {{from}} {{job}} in the answers come from Settings → Your trip.
   #/qa   #/qa/<topic number | all> */
import { h, icon, btn, haptic, esc, frag } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { load, shuffle } from '../lib/data.js';
import { settings, marks, log } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { tts, sr } from '../lib/speech.js';
import { canRecord, start as startRec, recs, play as playBlob } from '../lib/recorder.js';
import { romaji, kana } from '../lib/ruby.js';
import { topbar, jtext, mixed, playBtn, pcard, srError } from './parts.js';

/* fill in your own details */
export function personal(item) {
  const me = settings.get('me') || {};
  const v = { name: me.name || '〇〇', from: me.from || '〇〇', job: me.job || '〇〇' };
  const sub = (s, f) => String(s || '').replace(/\{\{(name|from|job)\}\}/g, (_, k) => f(v[k]));
  return { ...item, j: sub(item.j, x => x), k: sub(item.k, x => kana(x)), r: sub(item.r, x => romaji(x)), e: sub(item.e, x => (/^[〇]+$/.test(x) ? '…' : romaji(x))), t: item.t };
}

export async function render(ctx) {
  const { root, params } = ctx;
  const topics = await load('speak/qa.json');
  if (params[0] != null) return run(ctx, topics, params[0]);
  const bar = topbar({ title: 'Answer the question', back: '/speak', sub: 'Your own words, out loud' });
  const me = settings.get('me') || {};
  root.append(bar, h('p.intro', 'Questions people really ask. Answer out loud in your own words first, then compare with two model answers and steal the pattern.'),
    !me.name ? h('div.qcard', h('div.prompt', 'Tip: put your name, country and job in Settings → Your trip, and the model answers will use them.'), btn('btn ghost sm', 'Open Settings', () => nav.go('/settings?s=trip'))) : null,
    h('div.modes', h('a.mode', { href: '#/qa/all', html: `${icon('shuffle')}<span>Mixed questions<small>${topics.reduce((n, t) => n + t.items.length, 0)} questions, shuffled</small></span>${icon('chevR', 18)}` }),
      topics.map((t, k) => h('a.mode', { href: '#/qa/' + k, html: `${icon('chat')}<span>${esc(t.topic)}<small>${t.items.length} questions</small></span>${icon('chevR', 18)}` }))));
  return () => bar._off && bar._off();
}

function run(ctx, topics, which) {
  const { root } = ctx;
  const list = which === 'all' ? shuffle(topics.flatMap(t => t.items)) : (topics[+which] || topics[0]).items;
  let i = 0, live = null;
  const bar = topbar({ title: which === 'all' ? 'Mixed questions' : (topics[+which] || topics[0]).topic, back: '/qa' });
  const head = h('div.qhead'), card = h('div.qcard'), you = h('div'), models = h('div'), after = h('div.cta-row');
  root.append(bar, head, card, you, models, after);
  paint();

  function paint() {
    tts.stop(); models.replaceChildren(); after.replaceChildren();
    const q = personal(list[i]);
    head.replaceChildren(h('span', `${i + 1} / ${list.length}`), h('span', 'Answer before you look'));
    const en = btn('btn ghost sm', icon('eye', 16) + 'English', () => en.replaceWith(h('div.en', q.e)));
    card.replaceChildren(h('div.prompt', 'They ask you:'), jtext(q.j, 'l'), h('div.ro', q.r), h('div.row-btns', playBtn(q, { who: 'staff' }), playBtn(q, { who: 'staff', slow: true }), en));
    setTimeout(() => tts.speak(q.t || q.j.replace(/\{([^|}]+)\|[^}]+\}/g, '$1'), { who: 'staff' }), 250);
    const heard = h('div.heard');
    const mic = h('button.mic', { type: 'button', 'aria-label': 'Answer out loud', html: icon('mic', 30) });
    mic.addEventListener('click', () => (sr.ok() ? listen() : record()));
    const mine = btn('btn ghost sm', icon('headphones', 16) + 'My answer', async () => { const r = await recs.get(q.id + '.mine'); if (r) playBlob(r.blob); }, { disabled: true });
    recs.get(q.id + '.mine').then(r => { if (r) mine.disabled = false; }).catch(() => {});
    you.replaceChildren(h('div.qcard', h('div.prompt', sr.ok() ? 'Tap the mic and answer out loud. Full sentences!' : (canRecord() ? 'Tap the mic to record your answer, then listen back.' : 'Say your answer out loud.')), h('div.turn-tools', (sr.ok() || canRecord()) ? mic : null, mine), heard),
      h('div.cta-row', btn('btn primary', icon('eye', 18) + 'Show model answers', reveal)));
    async function listen() {
      mic.classList.add('on'); heard.innerHTML = '<span class="mini">Listening… answer now</span>';
      try {
        const r = await sr.listen({ ms: 15000, onInterim: (t) => { heard.innerHTML = `<span class="jp">${esc(t)}</span>`; } });
        mic.classList.remove('on');
        heard.innerHTML = r.text ? `You said: <span class="jp">${esc(r.text)}</span>` : '<span class="mini">I didn’t catch anything.</span>';
        if (r.text) { activity.add('speak', 1); if (!/(です|ます|ました|でした|ません)[。！？!?]?$/.test(r.text.trim()) && r.text.length > 2) heard.innerHTML += '<br><small class="mini">Tip: with strangers, end with です／ます.</small>'; }
      } catch (e) { mic.classList.remove('on'); heard.innerHTML = `<span class="mini">${esc(srError(e))}</span>`; if (!sr.ok()) mic.onclick = record; }
    }
    async function record() {
      if (live) { live.stop(); return; }
      if (!canRecord()) return;
      try {
        mic.classList.add('on'); heard.innerHTML = '<span class="mini">Recording… answer now (it stops when you pause)</span>';
        live = await startRec({ maxMs: 20000, silenceMs: 1800 });
        const { blob, ms } = await live.done; live = null; mic.classList.remove('on');
        if (blob.size > 800) { await recs.save(q.id + '.mine', blob, ms); mine.disabled = false; heard.innerHTML = '<span class="mini">Recorded. Listen to yourself, then compare with the models.</span>'; activity.add('speak', 1); }
        else heard.innerHTML = '<span class="mini">Nothing recorded. Check the microphone permission.</span>';
      } catch (e) { live = null; mic.classList.remove('on'); heard.innerHTML = `<span class="mini">Could not record: ${esc(e.message || String(e))}</span>`; }
    }
  }
  function reveal() {
    haptic();
    const q = list[i];
    models.replaceChildren(h('section.sec', h('div.sec-head', h('h2', { html: icon('sparkle', 18) + 'Model answers' })),
      h('div.plist', q.a.map((a, k) => { const c = pcard(personal(a), { kind: 'qa' }); if (k === 0) c.querySelector('.en').prepend(h('b', 'Short: ')); else c.querySelector('.en').prepend(h('b', 'Fuller: ')); return c; })),
      q.p ? h('div.qcard', { style: { textAlign: 'left', alignItems: 'stretch' } }, h('div.prompt', { html: icon('bulb', 16) + ' The pattern to steal' }), mixed(q.p, 'en')) : null));
    after.replaceChildren(h('p.hint', { style: { width: '100%' } }, 'How did your answer go?'),
      btn('btn ghost', 'Hard', () => rate(false)), btn('btn ghost', 'OK', () => rate(true)), btn('btn primary', 'Easy', () => rate(true)));
    models.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function rate(ok) {
    const q = list[i];
    log.add({ item: q.id, kind: 'qa', tag: 'qa', ok }); marks.patch(q.id, m => { ok ? m.ok++ : m.bad++; }, 'qa'); activity.add('items', 1);
    if (i + 1 < list.length) { i++; paint(); scrollTo(0, 0); }
    else { activity.done('qa'); you.replaceChildren(); models.replaceChildren(); card.replaceChildren(frag(h('div.score', '✓'), h('div.prompt', `${list.length} questions answered out loud.`))); after.replaceChildren(btn('btn primary', 'Again, shuffled', () => { list.sort(() => Math.random() - 0.5); i = 0; paint(); }), btn('btn ghost', 'Other topics', () => nav.back('/qa'))); }
  }
  return () => { tts.stop(); sr.abort(); if (live) live.stop(); bar._off && bar._off(); };
}
