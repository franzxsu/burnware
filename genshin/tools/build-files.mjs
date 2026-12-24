// Lists the app's own files with a fingerprint each, so devices update all of them together or not at all.
// Run this after every change:  node genshin/tools/build-files.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url)).replaceAll('\\', '/'), skip = /^(tools|tests|server)\/|^(files\.json|sw\.js|README\.md)$|\.txt$/;
// --git: only files that git knows, so half-finished parts stay out
const known = process.argv.includes('--git') ? new Set(execSync('git ls-files', { cwd: root }).toString().split('\n')) : null;
const names = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => `${f.parentPath ?? f.path}/${f.name}`.replaceAll('\\', '/').replace(/\/+/g, '/').slice(root.length)).filter((f) => !skip.test(f)).filter((f) => !known || known.has(f)).sort();
const print = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
// lib/ is big and only fetched when it is needed for the first time, see sw.js
const big = (f) => f.startsWith('lib/'), list = (some) => Object.fromEntries(some.map((f) => [`/genshin/${f === 'index.html' ? '' : f}`, print(readFileSync(root + f))])), files = list(names.filter((f) => !big(f))), later = list(names.filter(big));
const version = print(JSON.stringify([files, later])).slice(0, 12), size = (some) => Math.round(some.reduce((n, f) => n + readFileSync(root + f).length, 0) / 1024);
writeFileSync(`${root}files.json`, JSON.stringify({ version, files, later }));
console.log(`genshin ${version}, ${names.length} files, ${size(names.filter((f) => !big(f)))} KB, and ${size(names.filter(big))} KB for later`);
