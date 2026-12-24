// Puts the parts in genshin/server/ into one file, api/genshin.mjs, because every file in api/ becomes a function of its own.
// Run it after every change in genshin/server/:  node genshin/tools/build-api.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), dir = path.join(here, '../server');
/** Every part keeps its own names: it becomes a function that hands out what it exports. */
export function build() {
  const main = fs.readFileSync(path.join(dir, 'index.mjs'), 'utf8'), head = main.slice(0, main.indexOf('*/') + 2), seen = new Map();
  const take = (file) => {
    if (seen.has(file)) return seen.get(file); const name = `part_${path.basename(file, '.mjs').replace(/\W/g, '_')}`; seen.set(file, name);
    let code = fs.readFileSync(file, 'utf8'); const out = [];
    code = code.replace(/^import\s*\{([^}]*)\}\s*from\s*'(\.[^']+)';?[ \t]*$/gm, (_, names, from) => `const {${names.replace(/(\w+)\s+as\s+(\w+)/g, '$1: $2')}} = ${take(path.join(path.dirname(file), from))};`);
    if (/^import\s/m.test(code)) throw new Error(`${file}: only "import { a } from './other.mjs'" can be put together`);
    code = code.replace(/^export\s+(async\s+function\*?|function\*?|class|const|let)\s+(\w+)/gm, (_, kind, n) => { out.push(n); return `${kind} ${n}`; });
    if (/^export\s/m.test(code)) throw new Error(`${file}: only exports in front of a name can be put together`);
    parts.push(`const ${name} = (() => {\n${code.trim()}\nreturn { ${out.join(', ')} };\n})();`); return name;
  }, parts = [];
  const name = take(path.join(dir, 'index.mjs')); return `${head}\n${parts.join('\n\n').replace(head, '').replace(/\n{3,}/g, '\n\n')}\n\nexport const GET = ${name}.GET;\n`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const to = path.join(here, '../../api/genshin.mjs'); fs.writeFileSync(to, build()); console.log('api/genshin.mjs', fs.statSync(to).size, 'bytes'); }
