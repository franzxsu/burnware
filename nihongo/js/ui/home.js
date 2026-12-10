/* Today: the countdown to your trip, today's plan, your streak, and a phrase for the day. */
import { h, icon, btn, toast, dayKey } from '../lib/dom.js';
import { settings, bus } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { todayPlan } from '../lib/plan.js';
import { allTrip, seeded } from '../lib/data.js';
import { topbar, section, jtext, playBtn, mixed } from './parts.js';
import { rubyHTML } from '../lib/ruby.js';
import { days as dayCount } from '../lib/numbers.js';

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'Today', large: true, sub: new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) });
  const countEl = h('div'), planEl = h('div'), statsEl = h('div.tiles'), dayEl = h('div');
  root.append(bar, countEl, section('Today’s plan', null, planEl, 'target'), statsEl, section('Phrase of the day', null, dayEl, 'sparkle'));
  paintCount(); await Promise.all([paintPlan(), paintStats(), paintPhrase()]);
  const off = [bus.on('settings', (k) => { if (k === 'tripStart' || k === 'tripEnd') paintCount(); }), bus.on('activity', () => { paintPlan(); paintStats(); })];

  function paintCount() {
    const start = settings.get('tripStart'), end = settings.get('tripEnd');
    const today = Date.parse(dayKey()), d0 = start ? Date.parse(start) : NaN, d1 = end ? Date.parse(end) : NaN;
    if (!start) {
      const inp = h('input', { type: 'date', 'aria-label': 'First day in Japan' });
      countEl.replaceChildren(h('div.count', h('div', h('b', 'When do you land in Japan?'), h('p', 'Set the date for a countdown. You can change it any time in Settings.'), h('div', inp, btn('btn', 'Save', () => { if (!inp.value) return toast('Pick a date first'); settings.set('tripStart', inp.value); })))));
      return;
    }
    const days = Math.round((d0 - today) / 864e5);
    if (days > 0) countEl.replaceChildren(h('div.count', h('div.days', String(days), h('small', days === 1 ? 'day to go' : 'days to go')), h('div', h('b', days <= 7 ? 'Almost time!' : 'Until Japan'), h('div.jp', { lang: 'ja', html: rubyHTML(days <= 7 ? 'もうすぐ{日本|にほん}！' : '{日本|にほん}まで、あと{' + days + '日|' + dayCount(days) + '}。') }), h('p', 'Trip mode first: role-play a situation every day.'))));
    else if (isNaN(d1) || today <= d1) countEl.replaceChildren(h('div.count', h('div.days', String(1 - days), h('small', 'day in Japan')), h('div', h('b', 'You’re in Japan!'), h('div.jp', { lang: 'ja', html: rubyHTML('{楽|たの}しんでね！') }), h('p', 'Open the situation you are in, and use Show to show staff a phrase.'))));
    else countEl.replaceChildren(h('div.count', h('div.days', '✓'), h('div', h('b', 'Welcome back'), h('div.jp', { lang: 'ja', html: rubyHTML('お{帰|かえ}りなさい！') }), h('p', 'On to N3. Clear the trip dates in Settings to hide this card.'))));
  }
  async function paintPlan() {
    const [plan, t] = await Promise.all([todayPlan(), activity.today()]);
    const done = (k) => !!(t.tasks && t.tasks[k]);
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
    const all = (await allTrip()).filter(x => x.kind === 'say');
    const x = all[Math.floor(seeded('p' + dayKey())() * all.length)];
    dayEl.replaceChildren(h('div.phrase-day', h('div', jtext(x.j, 'l'), h('div.ro', x.r), h('div.en', x.e), x.n ? mixed(x.n) : null), playBtn(x)));
  }
  ctx.restore();
  return () => { off.forEach(f => f()); bar._off && bar._off(); };
}
