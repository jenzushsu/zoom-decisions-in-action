import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';

const root = new URL('../', import.meta.url);
const output = new URL('dist/server/', root);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.txt': 'text/plain' };
const dist = new URL('dist/', root);
const assets = {};
for (const file of (await readdir(dist)).sort()) {
  const type = types[extname(file)];
  if (type) assets['/' + file] = [type, (await readFile(new URL(file, dist))).toString('base64')];
}
const modules = ['dist/demo-data.js', 'dist/decision-questions.js', 'server/zoom.js', 'server/api.js', 'server/access.js', 'server/site.js'];
const source = await Promise.all(modules.map(async name => {
  const code = await readFile(new URL(name, root), 'utf8');
  return code.replace(/^import .*;\n/gm, '').replace(/^export (?=const |function |async function )/gm, '');
}));
await mkdir(output, { recursive: true });
await writeFile(new URL('index.js', output), `const siteAssets = ${JSON.stringify(assets)};\n${source.join('\n')}`);
