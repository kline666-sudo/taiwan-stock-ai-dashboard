// 第一階段煙霧測試：檔案結構、六大模組與導覽對應、示意標示、無個股功能。
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const required = [
  'index.html', 'assets/css/styles.css',
  'assets/js/demo-data.js', 'assets/js/charts.js', 'assets/js/app.js',
  'docs/data-plan.md', 'db/schema.sql', 'src/api/README.md', 'src/ai/README.md'
];
for (const f of required) assert.ok(existsSync(join(root, f)), `missing ${f}`);

const html = readFileSync(join(root, 'index.html'), 'utf8');
const pages = [...html.matchAll(/id="page-([a-z]+)"/g)].map(m => m[1]);
const nav = [...html.matchAll(/data-page="([a-z]+)"/g)].map(m => m[1]);
assert.deepStrictEqual(pages, ['overview', 'institutional', 'futures', 'industry', 'ai', 'history', 'stock', 'personal']);
assert.deepStrictEqual(nav, pages);
assert.ok(html.includes('官方收盤資料'), 'official data label');
assert.ok(html.includes('個股查詢', '個人法寶'), 'stock module');
assert.ok(html.includes('不是投資建議或買賣訊號'), 'ai disclaimer');
for (const label of ['大盤總覽', '法人籌碼', '期貨監控', '產業輪動', 'AI 分析', '歷史紀錄', '個股查詢', '個人法寶']) {
  assert.ok(html.includes(label), `missing label ${label}`);
}
console.log('smoke test OK:', pages.length, 'pages, nav matches');
