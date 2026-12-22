// Lists the app's own files with a fingerprint each, so phones update all of them together or not at all.
// Run this after every change to Floor Plan:  node floorplan/tools/build-files.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url)).replaceAll('\\', '/'), skip = /^(tools|tests)\/|^(files\.json|sw\.js|README\.md)$|\.txt$/;
const names = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').replace(/\/+/g, '/').slice(root.length)).filter((f) => !skip.test(f)).sort();
const print = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
const files = Object.fromEntries(names.map((f) => [`/floorplan/${f === 'index.html' ? '' : f}`, print(readFileSync(root + f))]));
const version = print(JSON.stringify(files)).slice(0, 12), size = names.reduce((n, f) => n + readFileSync(root + f).length, 0);
writeFileSync(`${root}files.json`, JSON.stringify({ version, files }));
console.log(`floorplan ${version}, ${names.length} files, ${Math.round(size / 1024)} KB`);
