import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const outFile = path.join(root, 'vendor', 'three-engine.js');
fs.mkdirSync(path.dirname(outFile), { recursive: true });

await build({
  entryPoints: [path.join(root, 'scripts', 'three-entry.js')],
  bundle: true,
  format: 'esm',
  minify: true,
  target: ['es2022'],
  outfile: outFile
});

const kb = (fs.statSync(outFile).size / 1024).toFixed(1);
console.log(`Built ${outFile} (${kb} KB)`);
