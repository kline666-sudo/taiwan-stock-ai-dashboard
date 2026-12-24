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
assert.deepStrictEqual(pages, ['overview', 'institutional', 'futures', 'industry', 'ai', 'history', 'stock', 'personal', 'audit']);
assert.deepStrictEqual(nav, ['overview', 'market', 'stock', 'personal', 'data']);
assert.ok(html.includes('官方收盤資料'), 'official data label');
assert.ok(html.includes('個股查詢', '個人法寶'), 'stock module');
assert.ok(html.includes('不是投資建議或買賣訊號'), 'ai disclaimer');
for (const label of ['大盤總覽', '法人籌碼', '期貨監控', '產業輪動', 'AI 分析', '歷史紀錄', '個股查詢', '個人法寶']) {
  assert.ok(html.includes(label), `missing label ${label}`);
}
console.log('smoke test OK:', pages.length, 'pages, nav matches');

// 個人法寶批次掃描邏輯
import { createRequire } from 'node:module';
const scan = createRequire(import.meta.url)('../assets/js/scan.js');
assert.deepStrictEqual(scan.dedupe(['2382', '2330', '2382', '']), ['2382', '2330']);
const closes = Array.from({ length: 70 }, (_, i) => 100 + i * 0.1); // 緩升，MA60乖離小
const base = { code: '9999', name: '測試', price: closes[69], closes,
  foreign: Array(20).fill(100), trust: Array(20).fill(10), dealer: Array(20).fill(0),
  bigPct: 60, bigWeek: 0.2, bigMonth: 0.5, bigSnapshots: 6, overheat: 15 };
assert.strictEqual(scan.evaluateStock(base).category, '通過結構篩選');
assert.strictEqual(scan.evaluateStock({ ...base, foreign: Array(20).fill(-100) }).category, '拒絕配置');
assert.strictEqual(scan.evaluateStock({ ...base, bigWeek: -0.3, bigMonth: -0.8 }).category, '拒絕配置');
assert.strictEqual(scan.evaluateStock({ ...base, price: 90 }).category, '回歸觀察'); // 跌破MA60
assert.strictEqual(scan.evaluateStock({ ...base, price: 140 }).category, '回歸觀察'); // 過熱
assert.strictEqual(scan.evaluateStock({ ...base, bigWeek: null, bigMonth: null, bigSnapshots: 1 }).category, '資料不足');
assert.strictEqual(scan.evaluateStock({ ...base, overheat: null }).category, '資料不足');
assert.strictEqual(scan.diffCategory('回歸觀察', '通過結構篩選'), '轉強');
assert.strictEqual(scan.diffCategory('通過結構篩選', '拒絕配置'), '轉弱');
assert.strictEqual(scan.diffCategory('拒絕配置', '拒絕配置'), '持續弱勢');
assert.ok(html.includes('一鍵掃描全部自選股') && html.includes('自選股掃描中心'), 'scan center UI');
console.log('scan logic OK: 四分類/去重/差異比較');
assert.ok(html.includes('psRefreshBtn') && html.includes('立即更新'), 'refresh button');
assert.ok(readFileSync(join(root, 'assets/js/scan.js'), 'utf8').includes("cache: 'no-store'"), 'cache busting refresh');
console.log('refresh button OK');
