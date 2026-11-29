// Zero-dependency bundler: compiles modular ES project into a standalone self-contained HTML file
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname);
const order = [
  'src/engine/math.js',
  'src/engine/audio.js',
  'src/engine/textures.js',
  'src/engine/meshes.js',
  'src/data/classes.js',
  'src/data/items.js',
  'src/data/world.js',
  'src/engine/renderer.js',
  'src/game/state.js',
  'src/net/client.js',
  'src/ui/icons.js',
  'src/ui/hud.js',
  'src/ui/panels.js',
  'src/main.js'
];

const css = fs.readFileSync(path.join(root, 'styles/main.css'), 'utf8');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const bundledJs = order.map(rel => {
  let code = fs.readFileSync(path.join(root, rel), 'utf8');
  code = code.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '');
  code = code.replace(/^export\s+(?=(const|let|var|function|class)\b)/gm, '');
  return `// === ${rel} ===\n${code}`;
}).join('\n\n');

// Wrap in an IIFE inside a standard script tag so it runs cleanly even on file:// or sandboxed iframes
const safeJs = `(() => {\n'use strict';\n${bundledJs}\n})();`;

html = html.replace(
  /<link\s+rel="stylesheet"\s+href="\.\/styles\/main\.css"\s*\/>/,
  `<style>\n${css}\n</style>`
);
html = html.replace(
  /<script\s+type="module"\s+src="\.\/src\/main\.js"><\/script>/,
  `<script>\n${safeJs}\n</script>`
);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const outPath = path.join(root, 'dist/mu_s6_warcraft.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Built ${outPath} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
