#!/usr/bin/env node
// The Genshin Companion without Claude: fetches the newest game data, tests everything and puts it online,
// or hands the project to another AI. On Windows double-click update.bat, everywhere else:
//   node genshin/tools/update.mjs          asks what to do
//   node genshin/tools/update.mjs data     newest game data, test, put online
//   node genshin/tools/update.mjs send     test and put online what was changed in this folder
//   node genshin/tools/update.mjs ai       let another AI go on
//   --dry                                  do everything except putting it online
import { spawnSync } from 'node:child_process'; import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path'; import { createInterface } from 'node:readline/promises'; import { fileURLToPath } from 'node:url';

const OWNER = 'franzxsu', REPO = 'burnware', SITE = 'https://burnware-three.vercel.app/genshin/', MINE = ['genshin', 'api/genshin.mjs'];
const AUTHOR = ['-c', `user.name=${OWNER}`, '-c', `user.email=146557748+${OWNER}@users.noreply.github.com`, '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false'];
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2), dry = args.includes('--dry'), option = (n, or) => (args.includes(n) ? args[args.indexOf(n) + 1] : or);
// The name in front makes Git ask for this account, even when another one is signed in on this computer.
const TO = option('--to', `https://${OWNER}@github.com/${OWNER}/${REPO}.git`), LOG = path.join(tmpdir(), 'genshin-companion.log');

class Stop extends Error {}
const say = (t = '') => console.log(t), log = (t) => appendFileSync(LOG, `${t}\n`);
function run(cmd, list, { may = false, show = false } = {}) {
  log(`\n> ${cmd} ${list.join(' ')}`); const r = spawnSync(cmd, list, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: show ? 'inherit' : ['inherit', 'pipe', 'pipe'] }), out = `${r.stdout ?? ''}${r.stderr ?? ''}`; log(out);
  if (r.error) throw new Stop(`${cmd} doesn't start: ${r.error.message}`); if (r.status && !may) throw new Stop(out.trim().split('\n').slice(-6).join('\n') || `${cmd} ended with ${r.status}`); return { ok: !r.status, out: (r.stdout ?? '').trim(), all: out.trim() };
}
const git = (list, o) => run('git', [...AUTHOR, ...list], o), node = (list, o) => run(process.execPath, list, o);
const changed = () => git(['status', '--porcelain', '--', ...MINE]).out.split('\n').filter(Boolean);

function newest() {
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).out; if (branch !== 'main') throw new Stop(`This folder is on the branch "${branch}". Type "git switch main" in it first.`);
  const from = option('--to', `https://github.com/${OWNER}/${REPO}.git`); if (!git(['fetch', '-q', from, 'main'], { may: true }).ok) throw new Stop("GitHub can't be reached. Check the internet connection and open this again.");
  const r = git(['rebase', '-q', '--autostash', 'FETCH_HEAD'], { may: true }); if (!r.ok) { git(['rebase', '--abort'], { may: true }); throw new Stop('Your changes and the ones on GitHub touch the same lines. Ask an AI to put them together: choose 2.'); }
}
function build() { node(['genshin/tools/build-api.mjs']); git(['add', '-A', '--', ...MINE]); node(['genshin/tools/build-files.mjs', '--git']); git(['add', 'genshin/files.json']); }
function test() {
  const list = readdirSync(path.join(root, 'genshin/tests')).filter((f) => f.endsWith('.test.mjs')).map((f) => `genshin/tests/${f}`), r = node(['--test', '--test-reporter=tap', ...list], { may: true }), n = (w) => +(r.out.match(new RegExp(`^# ${w} (\\d+)`, 'm'))?.[1] ?? 0);
  return { ok: r.ok && n('pass') > 0, good: n('pass'), bad: [...r.out.matchAll(/^ *not ok \d+ - (.+)$/gm)].map((m) => m[1]).filter((t) => !t.endsWith('.mjs')) };
}
async function online(sha) {
  if (args.includes('--to')) return; const u = `https://api.github.com/repos/${OWNER}/${REPO}/commits/${sha}/status`, end = Date.now() + 240000;
  while (Date.now() < end) { await new Promise((ok) => setTimeout(ok, 8000)); const j = await fetch(u, { headers: { accept: 'application/vnd.github+json' } }).then((r) => r.json()).catch(() => null); if (j?.state === 'success') return 'yes'; if (['failure', 'error'].includes(j?.state)) return 'no'; }
}
/** Another AI may have made commits under its own name or added itself as an author. They become one commit by the owner. */
function onlyOwner() {
  const all = (f) => git(['log', 'FETCH_HEAD..HEAD', `--format=${f}`]).out, names = all('%an%n%cn').split('\n').filter(Boolean); if (names.every((n) => n === OWNER) && !/co-authored-by|generated (with|by)/i.test(all('%B'))) return;
  const text = all('%s').split('\n').reverse().join('\n'); git(['reset', '-q', '--soft', 'FETCH_HEAD']); git(['commit', '-q', '-m', text]);
}
async function send(text) {
  if (!dry) onlyOwner(); const news = !git(['diff', '--cached', '--quiet', 'HEAD', '--', ...MINE], { may: true }).ok; if (news && !dry) git(['commit', '-q', '-m', text, '--', ...MINE]);
  const ahead = +git(['rev-list', '--count', 'FETCH_HEAD..HEAD']).out; if (!news && !ahead) return say('Nothing new, so nothing to put online.');
  if (dry) { git(['reset', '-q', '--', ...MINE]); return say('Everything is fine. Because of --dry nothing was put online.'); }
  say('Putting it online ... if GitHub asks who you are, sign in as franzxsu.'); const r = git(['push', '-q', TO, 'HEAD:main'], { may: true });
  if (!r.ok) throw new Stop(`GitHub didn't take it. Your work is safe in this folder.\nOpen this again and sign in as ${OWNER} when GitHub asks. GitHub said:\n${r.all.split('\n').slice(-3).join('\n')}`);
  say('On GitHub. Waiting for the website ...'); const ok = await online(git(['rev-parse', 'HEAD']).out); say(ok === 'yes' ? `Done, it is online: ${SITE}` : ok === 'no' ? `The website couldn't be built. The old version stays online. See https://github.com/${OWNER}/${REPO}/commits/main` : `It should be online in a minute: ${SITE}`);
}

async function data() {
  const own = changed(); say('1 of 4  Getting the newest version of the app'); newest();
  say('2 of 4  Getting the newest game data'); const r = node(['genshin/tools/update-data.mjs'], { may: true }); say(r.out.split('\n').filter((l) => l && !/^(Downloading|Written|Note|map labels|without a note)/.test(l)).map((l) => `        ${l}`).join('\n'));
  if (!r.ok) throw new Stop('The game data is not complete right now. Nothing was changed. Try again tomorrow.');
  await check(() => git(own.length ? ['reset', '-q', '--', ...MINE] : ['checkout', '-q', 'HEAD', '--', ...MINE]), '3 of 4'); await send(own.length ? 'Genshin Companion: changes and newest game data' : `Genshin Companion: game data of ${new Date().toISOString().slice(0, 10)}`);
}
async function mine() {
  if (!changed().length) say('Nothing was changed in this folder.'); say('1 of 3  Getting the newest version of the app'); newest(); await check(() => git(['reset', '-q', '--', ...MINE]), '2 of 3');
  let text = option('--say', ''); if (!text && changed().length && process.stdin.isTTY) text = await ask('What changed? A few words, then Enter: '); await send(text.trim() || 'Genshin Companion: changes');
}
async function check(back, step) {
  say(`${step}  Building and testing`); build(); const t = test(); if (t.ok) return say(`        All ${t.good} tests passed`);
  back(); throw new Stop(`${t.bad.length || 'Some'} tests failed, so nothing was put online:\n${t.bad.slice(0, 8).map((b) => `- ${b}`).join('\n')}\nChoose 2 and let an AI fix it. The whole text is in ${LOG}`);
}

function ai() {
  const prompt = 'Read genshin/tools/HANDOFF.md first. Then tell me in a few plain sentences what you would do next, and wait for my yes.', win = process.platform === 'win32';
  const has = (c) => !spawnSync(win ? 'where' : 'which', [c], { stdio: 'ignore' }).status, found = [['codex', 'Codex'], ['gemini', 'Gemini'], ['claude', 'Claude Code']].filter(([c]) => has(c)), pick = option('--with', found[0]?.[0]), it = found.find(([c]) => c === pick);
  try { newest(); } catch (e) { say(e.message); }
  if (it) { say(`Starting ${it[1]} in ${root}\nWhen it is finished, open this again and choose 3.`); if (!args.includes('--dry')) spawnSync(`${it[0]} "${prompt}"`, { cwd: root, stdio: 'inherit', shell: true }); return; }
  const text = readFileSync(new URL('HANDOFF.md', import.meta.url), 'utf8'), clip = win ? ['clip'] : process.platform === 'darwin' ? ['pbcopy'] : null, copied = clip && !spawnSync(clip[0], { input: win ? Buffer.from(`\ufeff${text}`, 'utf16le') : text, shell: win }).status;
  say(copied ? 'The instructions for the other AI are copied.\n\n1. Open the other AI, in an app that can change files on this computer\n   (Codex, Cursor, Gemini CLI, VS Code with Copilot).\n2. Open this folder in it:' : `The instructions for the other AI are in genshin/tools/HANDOFF.md.\nOpen this folder in the other AI and paste them:`);
  say(`   ${root}`); if (copied) say('3. Paste (Ctrl+V) and press Enter.\n4. When it is finished, open this again and choose 3.'); if (win) spawnSync('explorer', [root]);
}

async function ask(q) { const io = createInterface({ input: process.stdin, output: process.stdout }); try { return (await io.question(q)).trim(); } finally { io.close(); } }
async function main() {
  writeFileSync(LOG, `${new Date().toISOString()} ${process.platform} node ${process.version} ${args.join(' ')}\n`); const [v, w] = process.versions.node.split('.').map(Number); if (v < 20 || (v === 20 && w < 12)) throw new Stop(`Your Node is too old (${process.version}). Install the LTS version from https://nodejs.org`);
  let what = args.find((a) => ['data', 'send', 'ai'].includes(a));
  while (!what) { say('Genshin Companion\n\n  1  Get the newest game data and put it online\n  2  Let another AI go on with the app\n  3  Put online what the other AI changed\n'); what = { 1: 'data', 2: 'ai', 3: 'send' }[await ask('Type 1, 2 or 3 and press Enter: ')]; say(); }
  await { data, send: mine, ai }[what]();
}
main().catch((e) => { log(e.stack); say(`\nStopped. ${e instanceof Stop ? e.message : `${e.message}\nThe whole text is in ${LOG}`}`); process.exitCode = 1; });
