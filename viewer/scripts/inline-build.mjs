// Inlines dist/assets/*.js and *.css into dist/index.html so the viewer is a single
// file that works from file:// (browsers block module scripts loaded from disk).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const htmlPath = path.join(dist, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
const read = (ref) => fs.readFileSync(path.join(dist, ref.replace(/^\.\//, '')), 'utf8');

html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/g, (_, src) =>
  `<script type="module">${read(src).replace(/<\/script/gi, '<\\/script')}</script>`,
);
html = html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/g, (_, href) => `<style>${read(href)}</style>`);

if (/src="\.\/assets\/|href="\.\/assets\//.test(html)) {
  console.error('inline-build: some assets were not inlined');
  process.exit(1);
}
fs.writeFileSync(htmlPath, html);
fs.rmSync(path.join(dist, 'assets'), { recursive: true, force: true });
console.log(`inline-build: dist/index.html (${(fs.statSync(htmlPath).size / 1024 / 1024).toFixed(2)} MB), single file`);
