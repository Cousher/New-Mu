// Bundles modular Three.js ES project into a standalone self-contained HTML file
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname);
const css = fs.readFileSync(path.join(root, 'styles/main.css'), 'utf8');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const res = await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  target: ['es2022'],
  write: false
});

const bundledJs = res.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');

html = html.replace(
  /<link\s+rel="stylesheet"\s+href="\.\/styles\/main\.css"\s*\/>/,
  () => `<style>\n${css}\n</style>`
);
html = html.replace(
  /<script\s+type="module"\s+src="\.\/src\/main\.js"><\/script>/,
  () => `<script>\n${bundledJs}\n</script>`
);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const outPath = path.join(root, 'dist/mu_s6_warcraft.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Built ${outPath} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
