/* Role-play: the app plays the staff (Japanese voice), you answer out loud or pick an answer.
   #/rp/<situation>/<scene number>
   Answering: the mic (where the phone allows speech recognition), the keyboard (type it, or dictate with
   the keyboard's own mic: that works in iPhone Home Screen apps too), or tap one of the answers. */
import { h, icon, btn, haptic, toast, esc } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { trip, shuffle } from '../lib/data.js';
import { settings, marks, log } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { tts, sr, best, PASS } from '../lib/speech.js';
import { plain } from '../lib/ruby.js';
import { topbar, jtext, mixed, say, playBtn, action, srError } from './parts.js';

export async function render(ctx) {
  const { root, params } = ctx;
  const s = await trip.get(params[0]), n = +params[1] || 0, scene = s.rp[n];
  if (!scene) { nav.go(`/sit/${s.id}?t=rp`, { replace: true }); return; }
  let slow = false, mode = settings.get('rpText'), i = 0, firstTry = 0, tries = 0, busy = false, alive = true;
  const slowB = action('slow', 'Slow voice', () => { slow = !slow; slowB.classList.toggle('on', slow); toast(slow ? 'Slow voice on' : 'Normal speed'); });
  const MODES = { tap: 'Staff text hidden until you tap it', after: 'Staff text shows after you answer', show: 'Staff text always shown' };
  const eyeB = action('eye', 'What staff text shows', () => { const order = ['tap', 'after', 'show']; mode = order[(order.indexOf(mode) + 1) % 3]; settings.set('rpText', mode); toast(MODES[mode]); chat.querySelectorAll('.bub.staff').forEach(b => veil(b, false)); });
  const bar = topbar({ title: scene.title, back: `/sit/${s.id}?t=rp`, sub: s.title, actions: [slowB, eyeB] });
  const chat = h('div.chat'), turn = h('div.turn');
  root.append(bar, chat, turn);

  function veil(b, answered) { b.classList.toggle('veil', mode === 'tap' ? !b._shown : mode === 'after' ? !answered && !b._shown : false); }
  function staffBubble(x, who = 'Staff') {
    const b = h('div.bub.staff', h('div.who', who), h('div.brow', jtext(x.j, 'm'), h('div', playBtn(x, { who: 'staff', sm: true }), playBtn(x, { who: 'staff', slow: true, sm: true }))), h('div.ro', x.r), h('div.en', x.e));
    b.addEventListener('click', () => { b._shown = true; b.classList.remove('veil'); b.classList.add('peek'); });
    veil(b, false); return b;
  }
  const scrollDown = () => requestAnimationFrame(() => scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }));

  async function step() {
    if (!alive) return;
    const x = scene.steps[i];
    if (!x) return finish();
    if (x.pre) chat.append(h('div.stage', mixed(x.pre, 'en')));
    tries = 0;
    if (x.who === 'A') {
      const b = staffBubble(x, 'Announcement'); chat.append(b); x._b = b;
      turn.replaceChildren(h('div.cue', 'An announcement. Listen, then:'), h('div.answers', btn('btn primary', 'Got it', () => { b._shown = true; veil(b, true); turn.replaceChildren(); firstTry++; i++; step(); })), h('div.turn-tools', btn('btn ghost sm', icon('refresh', 16) + 'Again', () => say(x, { who: 'staff', slow }))));
      scrollDown();
      if (settings.get('autoPlay')) say(x, { who: 'staff', slow });
      return;
    }
    if (x.who === 'S') {
      const b = staffBubble(x); chat.append(b); x._b = b;
      panel(x);
      if (settings.get('autoPlay')) { busy = true; await say(x, { who: 'staff', slow }); busy = false; }
      return;
    }
    panel(x);
  }

  function panel(x) {
    const heard = h('div.heard');
    const answers = h('div.answers', shuffle(x.a).map(a => { const ab = h('button.ans', { type: 'button', dataset: { id: a.id } }, jtext(a.j)); ab.addEventListener('click', () => choose(a, ab, null)); ab._a = a; return ab; }));
    const mic = h('button.mic', { type: 'button', 'aria-label': 'Answer out loud', html: icon('mic', 30) });
    mic.addEventListener('click', () => listen());
    const typeIn = h('input.field', { placeholder: 'Type or dictate (keyboard mic) your answer', lang: 'ja', enterkeyhint: 'send', autocomplete: 'off', autocapitalize: 'off' });
    const typeForm = h('form', { on: { submit: (e) => { e.preventDefault(); if (typeIn.value.trim()) judge([typeIn.value.trim()], 'typed'); } } }, typeIn);
    const tools = h('div.turn-tools', sr.ok() ? mic : null, btn('btn ghost sm', icon('keyboard', 16) + 'Type / dictate', () => { typeForm.hidden = !typeForm.hidden; if (!typeForm.hidden) typeIn.focus(); }), x.who === 'S' ? btn('btn ghost sm', icon('refresh', 16) + 'Again', () => say(x, { who: 'staff', slow })) : null);
    typeForm.hidden = true;
    const cue = x.cue ? h('div.cue', h('b', 'You: '), mixed(x.cue, 'en')) : h('div.cue', sr.ok() ? 'Answer out loud, or pick:' : 'Say your answer out loud, then tap it:');
    turn.replaceChildren(cue, answers, tools, typeForm, heard);
    scrollDown();

    async function listen() {
      if (busy) tts.stop();
      mic.classList.add('on'); heard.innerHTML = '<span class="mini">Listening…</span>';
      try {
        const r = await sr.listen({ onInterim: (t) => { heard.innerHTML = `<span class="jp">${esc(t)}</span>`; } });
        mic.classList.remove('on');
        if (!r.text) { heard.innerHTML = '<span class="mini">I didn’t catch that. Tap the mic and try again.</span>'; return; }
        judge(r.alts, 'spoke');
      } catch (e) {
        mic.classList.remove('on'); heard.innerHTML = `<span class="mini">${esc(srError(e))}</span>`;
        if (!sr.ok()) mic.remove();
      }
    }
    /* what you said or typed: which answer is it closest to? */
    function judge(texts, how) {
      const top = best(texts, x.a.map(a => ({ plain: plain(a.j), k: a.k, kw: a.kw })));
      heard.innerHTML = `Heard: <span class="jp">${esc(texts[0])}</span>`;
      if (top.s < PASS) { heard.innerHTML += '<br><small class="mini">Not sure what that was. Try again, or tap your answer.</small>'; tries++; return; }
      const a = x.a[top.i], ab = [...answers.children].find(c => c._a === a);
      choose(a, ab, how === 'spoke' ? texts[0] : null);
    }

    function choose(a, ab, spoken) {
      haptic(); tries++;
      answers.querySelectorAll('.why').forEach(w => w.remove());
      log.add({ item: a.id, kind: 'rp', tag: s.id, ok: a.ok }); activity.add('items', 1); activity.add(a.ok ? 'ok' : 'bad', 1);
      if (!a.ok) {
        ab && ab.classList.add('bad');
        const why = h('div.why', h('b', 'Not quite. '), mixed(a.n || 'That doesn’t fit here.', 'en'));
        (ab || answers).after(why);
        marks.patch(x.who === 'S' ? x.id : a.id, m => { m.bad++; }, 'trip');
        return;
      }
      if (tries === 1) firstTry++;
      if (x.who === 'S' && x._b) { x._b._shown = true; veil(x._b, true); }
      const me = h('div.bub.me', h('div.who', 'You'), h('div.brow', jtext(a.j, 'm'), playBtn(a, { sm: true })), h('div.ro', a.r), h('div.en', a.e), spoken ? h('div.note', 'You said: ' + spoken) : null, a.n ? mixed(a.n) : null);
      chat.append(me); turn.replaceChildren(); scrollDown();
      if (x.who === 'S') marks.patch(x.id, m => { m.ok++; }, 'trip');
      activity.add('speak', spoken ? 1 : 0);
      i++;
      const go = () => setTimeout(step, 450);
      if (!spoken && settings.get('autoPlay')) say(a, { slow }).then(go); else go();
    }
  }

  function finish() {
    const total = scene.steps.length, pct = Math.round(firstTry / total * 100);
    if (scene.end) chat.append(h('div.stage', mixed(scene.end, 'en')));
    marks.patch(`${s.id}.rp${n}`, m => { m.ok++; m.best = Math.max(m.best || 0, pct); }, 'rp');
    activity.done('trip');
    turn.replaceChildren(h('div.done-card', h('div.score', pct + '%'), h('h2', pct >= 80 ? 'Nicely done!' : pct >= 50 ? 'Getting there' : 'Keep going'), h('p', `${firstTry} of ${total} answered right the first time.`),
      h('div.row-btns.wrap', btn('btn primary', icon('refresh', 18) + 'Again', () => nav.go(`/rp/${s.id}/${n}`, { replace: true })),
        btn('btn ghost', icon('eyeOff', 18) + 'Again, text hidden', () => { settings.set('rpText', 'tap'); nav.go(`/rp/${s.id}/${n}`, { replace: true }); }),
        btn('btn ghost', icon('repeat', 18) + 'Shadow this dialogue', () => nav.go(`/shadow/${s.id}?rp=${n}`)),
        s.rp[n + 1] ? btn('btn ghost', 'Next role-play', () => nav.go(`/rp/${s.id}/${n + 1}`, { replace: true })) : null)));
    scrollDown();
  }
  step();
  return () => { alive = false; tts.stop(); sr.abort(); };
}
