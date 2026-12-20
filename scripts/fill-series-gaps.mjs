// 補齊 series.json 中缺漏的交易日（逐日慢速抓取，避免證交所 307 限流）
import { readFileSync, writeFileSync } from 'node:fs';
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; taiwan-stock-ai-dashboard)' };
const num = v => { const n = Number(String(v ?? '').replace(/,/g, '').trim()); return Number.isFinite(n) ? n : null; };
const isStock = c => /^\d{4}$/.test(c);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJson(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(90000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) { if (i === 3) throw e; await sleep(8000 * (i + 1)); }
  }
}
const series = JSON.parse(readFileSync('data/series.json', 'utf8'));
const have = new Set(series.dates);
const missing = [];
for (let d = new Date(series.dates[0] + 'T12:00:00'); d <= new Date(series.dates.at(-1) + 'T12:00:00'); d.setDate(d.getDate() + 1)) {
  const iso = d.toISOString().slice(0, 10);
  if (d.getDay() !== 0 && d.getDay() !== 6 && !have.has(iso)) missing.push(new Date(d));
}
console.log('candidates', missing.map(d => d.toISOString().slice(0, 10)).join(' '));
for (const d of missing) {
  const iso = d.toISOString().slice(0, 10), ymd = iso.replace(/-/g, '');
  const roc = `${d.getFullYear() - 1911}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  try {
    const mi = await getJson(`https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date=${ymd}&type=ALLBUT0999&response=json`);
    const table = (mi.tables || []).find(t => (t.fields || []).includes('證券代號') && (t.fields || []).includes('收盤價'));
    if (!table?.data?.length) { console.log(iso, 'non-trading, skip'); continue; }
    const day = { close: {}, foreign: {}, trust: {}, dealer: {} };
    const ci = table.fields.indexOf('證券代號'), pi = table.fields.indexOf('收盤價');
    for (const row of table.data) if (isStock(row[ci])) day.close[row[ci]] = num(row[pi]);
    await sleep(3000);
    const t86 = await getJson(`https://www.twse.com.tw/rwd/zh/fund/T86?response=json&date=${ymd}&selectType=ALLBUT0999`);
    if (t86.stat === 'OK') {
      const f = t86.fields, idx = n => f.indexOf(n);
      const [c, fo, tr, de] = [idx('證券代號'), idx('外陸資買賣超股數(不含外資自營商)'), idx('投信買賣超股數'), idx('自營商買賣超股數')];
      for (const row of t86.data || []) if (isStock(row[c])) {
        day.foreign[row[c]] = Math.round((num(row[fo]) || 0) / 1000);
        day.trust[row[c]] = Math.round((num(row[tr]) || 0) / 1000);
        day.dealer[row[c]] = Math.round((num(row[de]) || 0) / 1000);
      }
    }
    await sleep(3000);
    const otc = await getJson(`https://www.tpex.org.tw/web/stock/aftertrading/daily_close_quotes/stk_quote_result.php?l=zh-tw&o=json&d=${roc}`);
    const ot = (otc.tables || [])[0];
    if (ot?.data?.length) {
      const c = ot.fields.indexOf('代號'), p = ot.fields.indexOf('收盤');
      for (const row of ot.data) if (isStock(row[c])) day.close[row[c]] = num(row[p]);
    }
    await sleep(3000);
    const oi = await getJson(`https://www.tpex.org.tw/web/stock/3insti/daily_trade/3itrade_hedge_result.php?l=zh-tw&o=json&se=EW&t=D&d=${roc}&s=0,asc`);
    const oit = (oi.tables || [])[0];
    if (oit?.data?.length) for (const row of oit.data) if (isStock(row[0])) {
      day.foreign[row[0]] = Math.round((num(row[4]) || 0) / 1000);
      day.trust[row[0]] = Math.round((num(row[13]) || 0) / 1000);
      day.dealer[row[0]] = Math.round((num(row[22]) || 0) / 1000);
    }
    const pos = series.dates.findIndex(x => x > iso);
    series.dates.splice(pos, 0, iso);
    for (const code of Object.keys(series.stocks)) {
      series.stocks[code].close.splice(pos, 0, day.close[code] ?? null);
      series.stocks[code].foreign.splice(pos, 0, day.foreign[code] ?? null);
      series.stocks[code].trust.splice(pos, 0, day.trust[code] ?? null);
      series.stocks[code].dealer.splice(pos, 0, day.dealer[code] ?? null);
    }
    for (const code of Object.keys(day.close)) if (!series.stocks[code]) {
      const n = series.dates.length;
      series.stocks[code] = { close: Array(n).fill(null), foreign: Array(n).fill(null), trust: Array(n).fill(null), dealer: Array(n).fill(null) };
      series.stocks[code].close[pos] = day.close[code];
    }
    console.log(iso, 'filled', Object.keys(day.close).length);
  } catch (e) { console.log(iso, 'failed', e.message); }
  await sleep(4000);
}
writeFileSync('data/series.json', JSON.stringify(series));
console.log('series days now', series.dates.length, series.dates[0], '→', series.dates.at(-1));
