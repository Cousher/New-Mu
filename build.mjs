// Production Build Pipeline (esbuild):
// Generates minified public/app.bundle.js, public/styles.bundle.css, and cache-busted public/index.html
// Pass --standalone to also emit dist/mu_s6_warcraft.html
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname);
const standalone = process.argv.includes('--standalone');

const jsRes = await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  target: ['es2022'],
  write: false
});

const cssRes = await build({
  entryPoints: [path.join(root, 'styles/main.css')],
  bundle: true,
  minify: true,
  target: ['chrome100', 'firefox100', 'safari15'],
  write: false
});

const jsText = jsRes.outputFiles[0].text;
const cssText = cssRes.outputFiles[0].text;
const artCssPath = path.join(root, 'assets/ui/art.css');
const artHash = fs.existsSync(artCssPath)
  ? crypto.createHash('sha256').update(fs.readFileSync(artCssPath)).digest('hex').slice(0, 10)
  : '';
const jsHash = crypto.createHash('sha256').update(jsText).digest('hex').slice(0, 10);
const cssHash = crypto.createHash('sha256').update(cssText).digest('hex').slice(0, 10);

const pubDir = path.join(root, 'public');
fs.mkdirSync(pubDir, { recursive: true });
fs.writeFileSync(path.join(pubDir, 'app.bundle.js'), jsText, 'utf8');
fs.writeFileSync(path.join(pubDir, 'styles.bundle.css'), cssText, 'utf8');

let pubHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
if (artHash) {
  pubHtml = pubHtml.replace(
    /<link\s+rel="stylesheet"\s+href="\.\/assets\/ui\/art\.css"\s*\/>/,
    `<link rel="stylesheet" href="./assets/ui/art.css?v=${artHash}" />`
  );
}
pubHtml = pubHtml.replace(
  /<link\s+rel="stylesheet"\s+href="\.\/styles\/main\.css"\s*\/>/,
  `<link rel="stylesheet" href="./styles.bundle.css?v=${cssHash}" />`
);
pubHtml = pubHtml.replace(
  /<script\s+type="module"\s+src="\.\/src\/main\.js"><\/script>/,
  `<script defer src="./app.bundle.js?v=${jsHash}"></script>`
);
fs.writeFileSync(path.join(pubDir, 'index.html'), pubHtml, 'utf8');

console.log(
  `Built public/ -> app.bundle.js (${(Buffer.byteLength(jsText) / 1024).toFixed(1)} KB, v=${jsHash}), ` +
  `styles.bundle.css (${(Buffer.byteLength(cssText) / 1024).toFixed(1)} KB, v=${cssHash}), ` +
  `${artHash ? `art.css (v=${artHash}), ` : ''}index.html`
);

if (standalone) {
  let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  // The standalone page lives one level below the shared artwork and fonts.
  html = html.replace('<head>', '<head>\n  <base href="../">');
  const safeJs = jsText.replace(/<\/script>/gi, '<\\/script>');
  html = html.replace(/<link\s+rel="stylesheet"\s+href="\.\/styles\/main\.css"\s*\/>/, () => `<style>\n${cssText}\n</style>`);
  html = html.replace(/<script\s+type="module"\s+src="\.\/src\/main\.js"><\/script>/, () => `<script>\n${safeJs}\n</script>`);
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  const outPath = path.join(root, 'dist/mu_s6_warcraft.html');
  fs.writeFileSync(outPath, html, 'utf8');
  console.log(`Built standalone ${outPath} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
}
