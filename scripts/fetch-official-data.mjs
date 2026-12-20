// 官方資料抓取：證交所 TWSE OpenAPI、櫃買中心 TPEx OpenAPI、公開資訊觀測站彙總（t187ap05）。
// 產出 data/latest.json 供 GitHub Pages 前端讀取（同源，避免 CORS 與大 payload）。
// 原則：缺漏不編造（null）、每來源標示日期與狀態、失敗來源記錄於 meta.errors。
import { writeFileSync, mkdirSync, readdirSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; taiwan-stock-ai-dashboard/0.2)', Accept: 'application/json' };

const ENDPOINTS = {
  twseIndex: 'https://openapi.twse.com.tw/v1/exchangeReport/MI_INDEX',
  twseQuotes: 'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL',
  twsePE: 'https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL',
  twseMargin: 'https://openapi.twse.com.tw/v1/exchangeReport/MI_MARGN',
  twseRevenue: 'https://openapi.twse.com.tw/v1/opendata/t187ap05_L',
  twseBasic: 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L',
  twseInstSummary: 'https://www.twse.com.tw/rwd/zh/fund/BFI82U?response=json&type=day',
  twseInstStock: 'https://www.twse.com.tw/rwd/zh/fund/T86?response=json&selectType=ALLBUT0999',
  tpexQuotes: 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes',
  tpexPE: 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_peratio_analysis',
  tpexMargin: 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_margin_balance',
  tpexRevenue: 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap05_O',
  tpexBasic: 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O',
  tpexInstSummary: 'https://www.tpex.org.tw/openapi/v1/tpex_3insti_summary',
  tpexInstStock: 'https://www.tpex.org.tw/openapi/v1/tpex_3insti_daily_trading',
  tpexIndex: 'https://www.tpex.org.tw/openapi/v1/tpex_index'
};

async function fetchJson(url, attempt = 0) {
  const res = await fetch(url, { headers: UA, redirect: 'follow' });
  if (!res.ok) {
    if (attempt < 2) { await new Promise(r => setTimeout(r, 3000)); return fetchJson(url, attempt + 1); }
    throw new Error(`HTTP ${res.status}`);
  }
  const text = await res.text();
  try { return JSON.parse(text); } catch { throw new Error('non-JSON response'); }
}

const num = (v) => {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/,/g, '').replace(/＋/g, '+').trim();
  if (!s || s === '-' || s === '--' || s === '－') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const rocToIso = (d) => {
  const s = String(d || '').replace(/\D/g, '');
  if (s.length === 7) return `${Number(s.slice(0, 3)) + 1911}-${s.slice(3, 5)}-${s.slice(5, 7)}`;
  if (s.length === 8) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  return null;
};
const INDUSTRY = {'01':'水泥工業','02':'食品工業','03':'塑膠工業','04':'紡織纖維','05':'電機機械','06':'電器電纜','08':'玻璃陶瓷','09':'造紙工業','10':'鋼鐵工業','11':'橡膠工業','12':'汽車工業','14':'建材營造','15':'航運業','16':'觀光餐旅','17':'金融保險','18':'貿易百貨','20':'其他','21':'化學工業','22':'生技醫療業','23':'油電燃氣業','24':'半導體業','25':'電腦及週邊設備業','26':'光電業','27':'通信網路業','28':'電子零組件業','29':'電子通路業','30':'資訊服務業','31':'其他電子業','32':'文化創意業','33':'農業科技業','34':'電子商務','35':'綠能環保','36':'數位雲端','37':'運動休閒','38':'居家生活'};
const pick = (row, keys) => {
  for (const k of keys) if (row && row[k] !== undefined && row[k] !== '') return row[k];
  // 容忍欄位名前後空白（TPEx 已知問題）
  if (row) for (const k of Object.keys(row)) if (keys.includes(k.trim())) return row[k];
  return undefined;
};

async function main() {
  const raw = {};
  const errors = {};
  for (const [name, url] of Object.entries(ENDPOINTS)) {
    try {
      raw[name] = await fetchJson(url);
      const rows = Array.isArray(raw[name]) ? raw[name] : (raw[name].data || []);
      console.log(name, 'rows', Array.isArray(rows) ? rows.length : '?',
        'keys', Array.isArray(rows) && rows[0] ? Object.keys(rows[0]).slice(0, 14).join('|') : '');
      if (process.env.PROBE && Array.isArray(rows)) {
        const hit = rows.find(r => JSON.stringify(r).includes('2382'));
        if (hit) console.log('  2382:', JSON.stringify(hit).slice(0, 600));
      }
    } catch (e) {
      errors[name] = String(e.message || e);
      console.log(name, 'ERROR', errors[name]);
    }
  }
  if (process.env.PROBE) return;

  const arr = (x) => Array.isArray(x) ? x : (x && Array.isArray(x.data) ? x.data : []);
  const byCode = new Map();
  const ensure = (code, name, market) => {
    if (!code) return null;
    const key = String(code).trim();
    if (!byCode.has(key)) byCode.set(key, { code: key, name: name || key, market });
    const s = byCode.get(key);
    if (name) s.name = name;
    return s;
  };

  // 上市行情
  let listedAmount = 0, adv = 0, dec = 0, flat = 0, limitUp = 0, limitDown = 0;
  for (const r of arr(raw.twseQuotes)) {
    const s = ensure(r.Code, r.Name, '上市'); if (!s) continue;
    s.close = num(r.ClosingPrice); s.change = num(r.Change);
    s.volumeLots = num(r.TradeVolume) !== null ? Math.round(num(r.TradeVolume) / 1000) : null;
    s.amount = num(r.TradeValue); s.date = rocToIso(r.Date);
    if (s.close && s.change !== null && s.close - s.change !== 0)
      s.changePct = +(s.change / (s.close - s.change) * 100).toFixed(2);
    if (s.amount) listedAmount += s.amount;
    if (s.change > 0) adv++; else if (s.change < 0) dec++; else if (s.change === 0) flat++;
    if (s.changePct >= 9.5) limitUp++; if (s.changePct <= -9.5) limitDown++;
  }
  // 上櫃行情
  let otcAmount = 0;
  for (const r of arr(raw.tpexQuotes)) {
    const code = pick(r, ['SecuritiesCompanyCode']);
    if (!/^\d{4}$/.test(String(code || '').trim())) continue;
    const s = ensure(code, pick(r, ['CompanyName']), '上櫃'); if (!s) continue;
    if (s.market === '上市' && s.close !== undefined) continue; // 同代號以上市為準
    s.close = num(pick(r, ['Close'])); s.change = num(pick(r, ['Change']));
    const shares = num(pick(r, ['TradingShares']));
    s.volumeLots = shares !== null ? Math.round(shares / 1000) : null;
    s.amount = num(pick(r, ['TransactionAmount'])); s.date = rocToIso(pick(r, ['Date']));
    if (s.close && s.change !== null && s.close - s.change !== 0)
      s.changePct = +(s.change / (s.close - s.change) * 100).toFixed(2);
    if (s.amount) otcAmount += s.amount;
    if (s.change > 0) adv++; else if (s.change < 0) dec++; else if (s.change === 0) flat++;
    if (s.changePct >= 9.5) limitUp++; if (s.changePct <= -9.5) limitDown++;
  }
  // 本益比/殖利率/淨值比
  for (const r of arr(raw.twsePE)) {
    const s = byCode.get(String(r.Code || '').trim()); if (!s) continue;
    s.pe = num(r.PEratio); s.yieldPct = num(r.DividendYield); s.pb = num(r.PBratio);
  }
  for (const r of arr(raw.tpexPE)) {
    const s = byCode.get(String(pick(r, ['SecuritiesCompanyCode']) || '').trim()); if (!s) continue;
    s.pe = num(pick(r, ['PriceEarningRatio'])); s.yieldPct = num(pick(r, ['YieldRatio'])); s.pb = num(pick(r, ['PriceBookRatio']));
  }
  // 基本資料（產業別）
  for (const r of arr(raw.twseBasic)) {
    const s = byCode.get(String(pick(r, ['公司代號']) || '').trim()); if (!s) continue;
    const c = pick(r, ['產業別']); s.industry = INDUSTRY[c] || c || s.industry;
  }
  for (const r of arr(raw.tpexBasic)) {
    const s = byCode.get(String(pick(r, ['SecuritiesCompanyCode', '公司代號']) || '').trim()); if (!s) continue;
    const c = pick(r, ['IndustryCode', '產業別', 'SecuritiesIndustryCode']); s.industry = INDUSTRY[c] || c || s.industry;
  }
  // 月營收（公開資訊觀測站彙總）
  for (const r of [...arr(raw.twseRevenue), ...arr(raw.tpexRevenue)]) {
    const s = byCode.get(String(pick(r, ['公司代號']) || '').trim()); if (!s) continue;
    s.revenueYoY = num(pick(r, ['營業收入-去年同月增減(%)']));
    if (pick(r, ['產業別'])) s.industry = pick(r, ['產業別']);
    s.revenueMonth = pick(r, ['資料年月']) || null;
    const rev = num(pick(r, ['營業收入-當月營收']));
    s.revenue = rev !== null ? rev * 1000 : null; // 仟元→元
  }
  // 融資融券餘額（欄位名以實際回傳為準，容忍多種命名）
  for (const r of arr(raw.twseMargin)) {
    const s = byCode.get(String(pick(r, ['股票代號', 'Code']) || '').trim()); if (!s) continue;
    s.marginBalance = num(pick(r, ['融資今日餘額', 'MarginPurchaseBalance', '融資餘額']));
    s.shortBalance = num(pick(r, ['融券今日餘額', 'ShortSaleBalance', '融券餘額']));
  }
  for (const r of arr(raw.tpexMargin)) {
    const s = byCode.get(String(pick(r, ['SecuritiesCompanyCode']) || '').trim()); if (!s) continue;
    s.marginBalance = num(pick(r, ['MarginPurchaseBalance', '融資餘額']));
    s.shortBalance = num(pick(r, ['ShortSaleBalance', '融券餘額']));
  }
  // 個股三大法人（上市 T86 / 上櫃明細；單位股→張）
  const t86 = raw.twseInstStock && Array.isArray(raw.twseInstStock.data) ? raw.twseInstStock.data : [];
  const t86Fields = raw.twseInstStock && raw.twseInstStock.fields ? raw.twseInstStock.fields : [];
  const fi = (label) => t86Fields.findIndex(f => String(f).includes(label));
  for (const row of t86) {
    if (!Array.isArray(row)) continue;
    const s = byCode.get(String(row[0] || '').trim()); if (!s) continue;
    const lots = (idx) => idx >= 0 && num(row[idx]) !== null ? Math.round(num(row[idx]) / 1000) : null;
    s.foreignNetLots = lots(fi('外陸資買賣超股數'));
    s.trustNetLots = lots(fi('投信買賣超股數'));
    s.dealerNetLots = lots(t86Fields.findIndex(f => String(f).trim() === '自營商買賣超股數'));
  }
  for (const r of arr(raw.tpexInstStock)) {
    const s = byCode.get(String(pick(r, ['SecuritiesCompanyCode']) || '').trim()); if (!s) continue;
    const lots = (keys) => { const v = num(pick(r, keys)); return v !== null ? Math.round(v / 1000) : null; };
    const diff = (re) => { const k = Object.keys(r).find(k => re.test(k) && /Difference/i.test(k)); return k ? lots([k]) : null; };
    s.foreignNetLots = diff(/Foreign Investors include/i);
    s.trustNetLots = diff(/SecuritiesInvestmentTrustCompanies/i);
    s.dealerNetLots = diff(/^Dealers/i);
  }

  const stocks = [...byCode.values()].filter(s => s.close !== undefined && s.close !== null);
  // 家數與金額以最終個股清單重算（排除權證等）
  adv = dec = flat = limitUp = limitDown = 0; listedAmount = 0; otcAmount = 0;
  for (const s of stocks) {
    if (s.change > 0) adv++; else if (s.change < 0) dec++; else if (s.change === 0) flat++;
    if (s.changePct >= 9.5) limitUp++; if (s.changePct <= -9.5) limitDown++;
    if (s.amount) { if (s.market === '上市') listedAmount += s.amount; else otcAmount += s.amount; }
  }
  // 產業彙總（依產業別；成交金額加權漲跌幅）
  const indMap = new Map();
  for (const s of stocks) {
    if (!s.industry || s.changePct === undefined || !s.amount) continue;
    const k = String(s.industry);
    if (!indMap.has(k)) indMap.set(k, { industry: k, amount: 0, weighted: 0, count: 0 });
    const g = indMap.get(k);
    g.amount += s.amount; g.weighted += s.changePct * s.amount; g.count++;
  }
  const industry = [...indMap.values()]
    .map(g => ({ industry: g.industry, amount: g.amount, count: g.count, changePct: +(g.weighted / g.amount).toFixed(2) }))
    .sort((a, b) => b.amount - a.amount);

  // 大盤指數
  const idx = arr(raw.twseIndex);
  const findIdx = (name) => idx.find(r => r['指數'] === name);
  const taiex = findIdx('發行量加權股價指數');
  const tpexIdxRows = arr(raw.tpexIndex);
  const tpexIdx = tpexIdxRows.slice().sort((a,b)=>String(pick(a,['Date'])).localeCompare(String(pick(b,['Date'])))).pop() || null;

  const out = {
    meta: {
      generatedAt: new Date().toISOString(),
      status: 'close',
      sources: ['臺灣證券交易所 TWSE OpenAPI', '證券櫃檯買賣中心 TPEx OpenAPI', '公開資訊觀測站彙總 t187ap05'],
      errors
    },
    market: {
      date: taiex ? rocToIso(taiex['日期']) : (stocks[0] && stocks[0].date) || null,
      taiex: taiex ? { close: num(taiex['收盤指數']), change: num(taiex['漲跌點數']) * (taiex['漲跌'] === '-' ? -1 : 1), changePct: num(taiex['漲跌百分比']) } : null,
      tpexIndex: tpexIdx ? { close: num(pick(tpexIdx, ['Close', '收盤指數'])), change: num(pick(tpexIdx, ['Change', '漲跌'])), date: rocToIso(pick(tpexIdx, ['Date', '日期'])) } : null,
      listedAmount, otcAmount,
      advancers: adv, decliners: dec, unchanged: flat, limitUp, limitDown,
      sectorIndices: idx.filter(r => String(r['指數']).endsWith('類指數'))
        .map(r => ({ name: r['指數'].replace('類指數', ''), changePct: num(r['漲跌百分比']) }))
        .sort((a, b) => (b.changePct ?? -99) - (a.changePct ?? -99))
    },
    institutional: {
      twse: arr(raw.twseInstSummary).filter(r => Array.isArray(r)).map(r => ({ label: String(r[0]).trim(), buy: num(r[1]), sell: num(r[2]), net: num(r[3]) })),
      twseDate: raw.twseInstSummary && raw.twseInstSummary.date ? String(raw.twseInstSummary.date) : null,
      tpex: arr(raw.tpexInstSummary).map(r => ({ label: pick(r, ['Investor']), buy: num(pick(r, ['PurchaseAmount'])), sell: num(pick(r, ['SaleAmount'])), net: num(pick(r, ['Net'])), date: rocToIso(pick(r, ['Date'])) }))
    },
    industry,
    stocks
  };
  mkdirSync(join(root, 'data/history'), { recursive: true });
  writeFileSync(join(root, 'data/latest.json'), JSON.stringify(out));
  if (out.market.date) writeFileSync(join(root, 'data/history', out.market.date + '.json'), JSON.stringify(out));
  const dates = existsSync(join(root, 'data/history'))
    ? readdirSync(join(root, 'data/history')).filter(f => f.endsWith('.json')).map(f => f.replace('.json', '')).sort()
    : [];
  writeFileSync(join(root, 'data/index.json'), JSON.stringify({ dates, latest: out.market.date }));
  // 個人法寶序列追加：收盤價與三大法人（張），供 MA 與法人20日計算
  try {
    const seriesPath = join(root, 'data/series.json');
    if (existsSync(seriesPath) && out.market.date) {
      const series = JSON.parse(readFileSync(seriesPath, 'utf8'));
      if (!series.dates.includes(out.market.date) && out.market.date > series.dates[series.dates.length - 1]) {
        const byCode = new Map(stocks.map(st => [st.code, st]));
        series.dates.push(out.market.date);
        for (const code of Object.keys(series.stocks)) {
          const st = byCode.get(code);
          series.stocks[code].close.push(st ? st.close : null);
          series.stocks[code].foreign.push(st ? st.foreignNetLots : null);
          series.stocks[code].trust.push(st ? st.trustNetLots : null);
          series.stocks[code].dealer.push(st ? st.dealerNetLots : null);
        }
        for (const st of stocks) {
          if (!series.stocks[st.code]) {
            const n = series.dates.length - 1;
            series.stocks[st.code] = {
              close: [...Array(n).fill(null), st.close],
              foreign: [...Array(n).fill(null), st.foreignNetLots],
              trust: [...Array(n).fill(null), st.trustNetLots],
              dealer: [...Array(n).fill(null), st.dealerNetLots]
            };
          }
        }
        while (series.dates.length > 90) {
          series.dates.shift();
          for (const code of Object.keys(series.stocks))
            for (const k of ['close', 'foreign', 'trust', 'dealer']) series.stocks[code][k].shift();
        }
        writeFileSync(seriesPath, JSON.stringify(series));
        console.log('series appended', out.market.date, series.dates.length, 'days');
      }
    }
  } catch (e) { console.log('series append failed', e.message); }
  // 集保大戶持股（千張以上，持股分級 15）每週快照累積
  try {
    const r = await fetch('https://smart.tdcc.com.tw/opendata/getOD.ashx?id=1-5',
      { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; taiwan-stock-ai-dashboard)' }, signal: AbortSignal.timeout(150000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const csv = await r.text();
    let snapDate = null; const holders = {};
    for (const line of csv.split(/\r?\n/).slice(1)) {
      const [date, rawCode, level, , , pct] = line.split(','); const code = (rawCode || '').trim();
      if (level === '15' && /^\d{4}$/.test(code || '')) {
        snapDate = date; holders[code] = num(pct);
      }
    }
    if (snapDate && Object.keys(holders).length) {
      const isoDate = `${snapDate.slice(0, 4)}-${snapDate.slice(4, 6)}-${snapDate.slice(6, 8)}`;
      const bigPath = join(root, 'data/big-holder.json');
      const big = existsSync(bigPath) ? JSON.parse(readFileSync(bigPath, 'utf8')) : { snapshots: [] };
      if (!big.snapshots.some(x => x.date === isoDate)) {
        big.snapshots.push({ date: isoDate, stocks: holders });
        big.snapshots.sort((a, b) => a.date.localeCompare(b.date));
        big.snapshots = big.snapshots.slice(-30);
        writeFileSync(bigPath, JSON.stringify(big));
      }
      console.log('big-holder snapshot', isoDate, Object.keys(holders).length, 'stocks, total snapshots', big.snapshots.length);
    }
  } catch (e) { console.log('big-holder fetch failed', e.message); }
  console.log('written data/latest.json stocks', stocks.length, 'industry', industry.length,
    'taiex', JSON.stringify(out.market.taiex), 'date', out.market.date, 'errors', errors);
}

main().catch(e => { console.error(e); process.exit(1); });
