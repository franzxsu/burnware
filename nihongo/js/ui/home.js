/* Today: countdowns (N3 exam, trip) if you set them, today's plan, your streak, and an everyday phrase for the day. */
import { h, icon, btn, toast, dayKey } from '../lib/dom.js';
import { settings, bus } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { todayPlan } from '../lib/plan.js';
import { allTrip, load, seeded } from '../lib/data.js';
import { topbar, section, jtext, playBtn, mixed } from './parts.js';
import { rubyHTML } from '../lib/ruby.js';
import { days as dayCount } from '../lib/numbers.js';

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'Today', large: true, sub: new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) });
  const countEl = h('div'), planEl = h('div'), statsEl = h('div.tiles'), dayEl = h('div');
  root.append(bar, countEl, section('Today’s plan', null, planEl, 'target'), statsEl, section('Phrase of the day', null, dayEl, 'sparkle'));
  paintCount(); await Promise.all([paintPlan(), paintStats(), paintPhrase()]);
  const off = [bus.on('settings', (k) => { if (['tripStart', 'tripEnd', 'examDate'].includes(k)) paintCount(); }), bus.on('activity', () => { paintPlan(); paintStats(); })];

  /* countdowns only when you've set a date: the N3 exam, and a trip if you have one */
  function paintCount() {
    const today = Date.parse(dayKey()), cards = [];
    const exam = settings.get('examDate'), start = settings.get('tripStart'), end = settings.get('tripEnd');
    if (exam) {
      const d = Math.round((Date.parse(exam) - today) / 864e5);
      if (d >= 0) cards.push(h('div.count', h('div.days', String(d), h('small', d === 1 ? 'day to go' : 'days to go')), h('div', h('b', 'JLPT N3'), h('div.jp', { lang: 'ja', html: rubyHTML(d === 0 ? '{今日|きょう}は{試験|しけん}！がんばって！' : 'N3まで、あと{' + d + '日|' + dayCount(d) + '}。') }), h('p', d <= 30 ? 'Last stretch: mock tests and your weak areas.' : 'A little every day beats a lot once a week.'))));
    }
    if (start) {
      const d0 = Math.round((Date.parse(start) - today) / 864e5), d1 = end ? Math.round((Date.parse(end) - today) / 864e5) : 0;
      if (d0 > 0) cards.push(h('div.count', h('div.days', String(d0), h('small', d0 === 1 ? 'day to go' : 'days to go')), h('div', h('b', 'Japan trip'), h('div.jp', { lang: 'ja', html: rubyHTML('{日本|にほん}まで、あと{' + d0 + '日|' + dayCount(d0) + '}。') }), h('p', 'Speak → Out and about has the everyday situations.'))));
      else if (d1 >= 0 || !end && d0 > -14) cards.push(h('div.count', h('div.days', String(1 - d0), h('small', 'day in Japan')), h('div', h('b', 'You’re in Japan!'), h('div.jp', { lang: 'ja', html: rubyHTML('{楽|たの}しんでね！') }), h('p', 'Speak → Out and about, and Show to show staff a phrase.'))));
    }
    countEl.replaceChildren(...(cards.length ? cards : [h('p.hint', { style: { padding: '0 18px 6px' } }, h('a', { href: '#/settings?s=trip' }, 'Set your N3 exam date'), ' for a countdown.')]));
  }
  async function paintPlan() {
    const [plan, t] = await Promise.all([todayPlan(), activity.today()]);
    const done = (k) => !!(t.tasks && t.tasks[k]) || plan.tasks.some(x => x.key === k && x.done);
    const n = plan.tasks.filter(x => done(x.key)).length, mins = Math.round(t.ms / 60000);
    planEl.replaceChildren(h('div.today', plan.tasks.map(x => {
      const row = h('a.task' + (done(x.key) ? '.done' : ''), { href: x.href }, h('i.tk', { html: icon('check', 16) }), h('span', x.title, h('small', x.sub)), h('b.min', x.min + ' min'));
      row.querySelector('.tk').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); activity.done(x.key).then(() => toast('Marked done')); });
      return row;
    })), h('p.hint', { style: { paddingTop: '8px' } }, n === plan.tasks.length ? `All done for today 🎉 ${mins} minutes.` : `${n} of ${plan.tasks.length} done · ${mins} of ${plan.goal} minutes · tap a circle to tick it yourself`));
  }
  async function paintStats() {
    const s = await activity.summary(), t = s.last30[s.last30.length - 1];
    statsEl.replaceChildren(h('div.tile', h('b', String(s.streak)), h('span', s.streak === 1 ? 'day streak' : 'day streak')), h('div.tile', h('b', String(Math.round(t.ms / 60000))), h('span', 'minutes today')), h('div.tile', h('b', String(t.speak || 0)), h('span', 'lines said today')));
  }
  async function paintPhrase() {
    /* everyday lines: things you'd say or hear any day, not just on a trip */
    const EVERYDAY = ['basics', 'smalltalk', 'konbini', 'cafe', 'restaurant', 'shopping', 'directions', 'train'];
    const quick = await load('speak/quick.json').catch(() => []);
    const all = [...(await allTrip()).filter(x => x.kind === 'say' && EVERYDAY.includes(x.sit)), ...quick, ...quick.flatMap(q => q.a.filter(a => a.ok))];
    const x = all[Math.floor(seeded('p' + dayKey())() * all.length)];
    dayEl.replaceChildren(h('div.phrase-day', h('div', jtext(x.j, 'l'), h('div.ro', x.r), h('div.en', x.e), x.n ? mixed(x.n) : null), playBtn(x)));
  }
  ctx.restore();
  return () => { off.forEach(f => f()); bar._off && bar._off(); };
}
