// 將模組化原始碼打包成單檔預覽 dist/preview.html（CSS/JS 內嵌），方便直接開啟檢視。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let html = readFileSync(join(root, 'index.html'), 'utf8');
const css = readFileSync(join(root, 'assets/css/styles.css'), 'utf8');
html = html.replace('<link rel="stylesheet" href="assets/css/styles.css">', `<style>\n${css}</style>`);
for (const name of ['demo-data.js', 'charts.js', 'app.js']) {
  const js = readFileSync(join(root, 'assets/js', name), 'utf8');
  html = html.replace(`<script src="assets/js/${name}"></script>`, `<script>\n${js}</script>`);
}
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/preview.html'), html);
console.log('dist/preview.html', html.length, 'chars');
