// 一次性回補官方歷史序列（上市 MI_INDEX/T86、上櫃每日收盤/三大法人），供個人法寶 MA 與法人20日計算。
// 之後每日由 fetch-official-data.mjs 追加最新交易日，不需重跑本腳本。
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; taiwan-stock-ai-dashboard)' };
const num = v => { const n = Number(String(v ?? '').replace(/,/g, '').trim()); return Number.isFinite(n) ? n : null; };
const isStock = c => /^\d{4}$/.test(c);

async function getJson(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(90000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (i === tries - 1) throw e;
      await new Promise(r => setTimeout(r, 3000 * (i + 1)));
    }
  }
}

function rocDate(d) {
  return `${d.getFullYear() - 1911}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}
function ymd(d) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}
function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function fetchDay(d) {
  const day = { date: iso(d), close: {}, foreign: {}, trust: {}, dealer: {} };
  const mi = await getJson(`https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date=${ymd(d)}&type=ALLBUT0999&response=json`);
  const table = (mi.tables || []).find(t => (t.fields || []).includes('證券代號') && (t.fields || []).includes('收盤價'));
  if (!table || !table.data?.length) return null; // 非交易日
  const ci = table.fields.indexOf('證券代號'), pi = table.fields.indexOf('收盤價');
  for (const row of table.data) if (isStock(row[ci])) day.close[row[ci]] = num(row[pi]);

  const t86 = await getJson(`https://www.twse.com.tw/rwd/zh/fund/T86?response=json&date=${ymd(d)}&selectType=ALLBUT0999`);
  if (t86.stat === 'OK') {
    const f = t86.fields;
    const idx = name => f.indexOf(name);
    const [c, fo, tr, de] = [idx('證券代號'), idx('外陸資買賣超股數(不含外資自營商)'), idx('投信買賣超股數'), idx('自營商買賣超股數')];
    for (const row of t86.data || []) if (isStock(row[c])) {
      day.foreign[row[c]] = Math.round((num(row[fo]) || 0) / 1000);
      day.trust[row[c]] = Math.round((num(row[tr]) || 0) / 1000);
      day.dealer[row[c]] = Math.round((num(row[de]) || 0) / 1000);
    }
  }

  const otc = await getJson(`https://www.tpex.org.tw/web/stock/aftertrading/daily_close_quotes/stk_quote_result.php?l=zh-tw&o=json&d=${rocDate(d)}`);
  const ot = (otc.tables || [])[0];
  if (ot?.data?.length) {
    const c = ot.fields.indexOf('代號'), p = ot.fields.indexOf('收盤');
    for (const row of ot.data) if (isStock(row[c])) day.close[row[c]] = num(row[p]);
  }
  const oi = await getJson(`https://www.tpex.org.tw/web/stock/3insti/daily_trade/3itrade_hedge_result.php?l=zh-tw&o=json&se=EW&t=D&d=${rocDate(d)}&s=0,asc`);
  const oit = (oi.tables || [])[0];
  if (oit?.data?.length) {
    // 欄位組：外資(不含自營)買賣超=4、投信=13、自營商合計=22（股→張）
    for (const row of oit.data) if (isStock(row[0])) {
      day.foreign[row[0]] = Math.round((num(row[4]) || 0) / 1000);
      day.trust[row[0]] = Math.round((num(row[13]) || 0) / 1000);
      day.dealer[row[0]] = Math.round((num(row[22]) || 0) / 1000);
    }
  }
  return day;
}

const TARGET = 65;
const days = [];
let cursor = new Date();
cursor.setHours(12, 0, 0, 0);
// 從最近可能的交易日往回；先收集候選日，併發 4 抓取
const candidates = [];
while (candidates.length < 110) {
  if (cursor.getDay() !== 0 && cursor.getDay() !== 6) candidates.push(new Date(cursor));
  cursor.setDate(cursor.getDate() - 1);
}
let next = 0;
async function worker() {
  while (next < candidates.length && days.length < TARGET + 8) {
    const d = candidates[next++];
    try {
      const day = await fetchDay(d);
      if (day) { days.push(day); console.log(day.date, Object.keys(day.close).length, 'stocks; total days', days.length); }
    } catch (e) { console.log(iso(d), 'failed', e.message); }
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);
days.sort((a, b) => a.date.localeCompare(b.date));
const trimmed = days.slice(-TARGET);
const dates = trimmed.map(d => d.date);
const codes = new Set();
trimmed.forEach(d => Object.keys(d.close).forEach(c => codes.add(c)));
const stocks = {};
for (const code of codes) {
  stocks[code] = {
    close: trimmed.map(d => d.close[code] ?? null),
    foreign: trimmed.map(d => d.foreign[code] ?? null),
    trust: trimmed.map(d => d.trust[code] ?? null),
    dealer: trimmed.map(d => d.dealer[code] ?? null)
  };
}
mkdirSync(join(root, 'data'), { recursive: true });
writeFileSync(join(root, 'data/series.json'), JSON.stringify({
  meta: { generatedAt: new Date().toISOString(), sources: ['TWSE MI_INDEX/T86', 'TPEx 每日收盤/三大法人'], unit: '法人為張' },
  dates, stocks
}));
console.log('series.json written:', dates.length, 'days', dates[0], '→', dates[dates.length - 1], Object.keys(stocks).length, 'stocks');
