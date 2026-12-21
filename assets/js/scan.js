// 個人法寶｜自選股批次掃描引擎（2026-12-21）
// 自動讀取既有自選清單（localStorage 'watchlist'，與個股查詢同一份），逐檔跑策略 E 三關。
// 資料來源：data/latest.json、data/series.json、data/big-holder.json（官方收盤/集保）。
// 資料不足一律標示，不捏造、不視為通過。規則式診斷，不是投資建議。
(function (root) {
  'use strict';

  function dedupe(codes) {
    var seen = {}, out = [];
    (codes || []).forEach(function (c) {
      c = String(c || '').trim();
      if (c && !seen[c]) { seen[c] = 1; out.push(c); }
    });
    return out;
  }
  function avg(arr, n) {
    var v = arr.filter(function (x) { return x !== null && x !== undefined && isFinite(x); });
    if (v.length < n) return null;
    return v.slice(-n).reduce(function (a, b) { return a + b; }, 0) / n;
  }
  function sumLast(arr, n) {
    if (!arr || arr.length < n) return null;
    var v = arr.slice(-n);
    if (v.some(function (x) { return x === null || x === undefined || !isFinite(x); })) return null;
    return v.reduce(function (a, b) { return a + b; }, 0);
  }

  // input: {code,name,price,closes[],foreign[],trust[],dealer[],
  //         bigPct,bigWeek,bigMonth,bigSnapshots,overheat}
  function evaluateStock(input) {
    var r = { code: input.code, name: input.name || '', price: input.price != null ? input.price : null,
      reasons: [], missing: [] };
    // 第一關 千張大戶變化（需至少 2 週快照才能算變化；近月為輔助）
    r.bigPct = input.bigPct != null ? input.bigPct : null;
    r.bigWeek = input.bigWeek != null ? input.bigWeek : null;
    r.bigMonth = input.bigMonth != null ? input.bigMonth : null;
    r.bigSnapshots = input.bigSnapshots || 0;
    if (r.bigPct === null) { r.big = 'wait'; r.missing.push('千張大戶持股'); }
    else if (r.bigWeek === null) { r.big = 'wait'; r.missing.push('大戶持股變化（快照累積中，目前 ' + r.bigSnapshots + ' 週，需至少 2 週）'); }
    else if (r.bigWeek < 0 && (r.bigMonth === null || r.bigMonth < 0) && r.bigWeek < -0.01) {
      r.big = 'fail'; r.reasons.push('大戶持股下降（近週 ' + r.bigWeek.toFixed(2) + ' 個百分點' +
        (r.bigMonth !== null ? '、近月 ' + r.bigMonth.toFixed(2) + ' 個百分點' : '') + '）');
    } else r.big = 'pass';
    // 第二關 20 日三大法人累積
    var f = sumLast(input.foreign, 20), t = sumLast(input.trust, 20), d = sumLast(input.dealer, 20);
    r.instForeign = f; r.instTrust = t; r.instDealer = d;
    r.instTotal = (f !== null && t !== null && d !== null) ? f + t + d : null;
    if (r.instTotal === null) { r.inst = 'wait'; r.missing.push('法人20日累積'); }
    else if (r.instTotal > 0) r.inst = 'pass';
    else if (r.instTotal < 0) { r.inst = 'fail'; r.reasons.push('法人20日累積淨賣出 ' + Math.round(r.instTotal).toLocaleString('zh-TW') + ' 張'); }
    else { r.inst = 'wait'; r.reasons.push('法人20日累積為 0，中性'); }
    // 第三關 MA20/MA60/排列/乖離
    var closes = (input.closes || []).filter(function (x) { return x !== null && isFinite(x); });
    if (r.price === null && closes.length) r.price = closes[closes.length - 1];
    r.ma5 = avg(closes, 5); r.ma20 = avg(closes, 20); r.ma60 = avg(closes, 60);
    r.bias20 = (r.price !== null && r.ma20) ? (r.price - r.ma20) / r.ma20 * 100 : null;
    r.bias60 = (r.price !== null && r.ma60) ? (r.price - r.ma60) / r.ma60 * 100 : null;
    r.arrange = (r.ma5 && r.ma20 && r.ma60)
      ? (r.ma5 > r.ma20 && r.ma20 > r.ma60 ? '多頭排列' : (r.ma5 < r.ma20 && r.ma20 < r.ma60 ? '空頭排列' : '均線糾結'))
      : '待補資料';
    var overheat = input.overheat != null && isFinite(input.overheat) ? input.overheat : null;
    r.overheat = overheat;
    if (r.ma60 === null || r.price === null) { r.tech = 'wait'; r.missing.push('MA60（需至少60筆收盤）'); }
    else if (r.price < r.ma60) { r.tech = 'observe'; r.reasons.push('跌破 MA60（乖離 ' + r.bias60.toFixed(2) + '%），尚未回到合理建倉區間'); }
    else if (overheat !== null && r.bias60 > overheat) { r.tech = 'observe'; r.reasons.push('MA60 正乖離 ' + r.bias60.toFixed(2) + '% 超過自設門檻 ' + overheat + '%，過熱不追價'); }
    else if (overheat === null) { r.tech = 'wait'; r.missing.push('MA60 過熱門檻未設定'); }
    else r.tech = 'pass';
    // 四分類
    if (r.big === 'fail' || r.inst === 'fail') r.category = '拒絕配置';
    else if (r.big === 'pass' && r.inst === 'pass' && r.tech === 'pass') r.category = '通過結構篩選';
    else if (r.tech === 'observe' && r.big !== 'wait' && r.inst !== 'wait') r.category = '回歸觀察';
    else if (r.tech === 'observe' && (r.big === 'pass' || r.inst === 'pass')) r.category = '回歸觀察';
    else r.category = '資料不足';
    if (r.category === '資料不足' && r.missing.length) r.reasons.push('資料不足：' + r.missing.join('、'));
    if (r.category === '通過結構篩選') r.reasons.push('三關通過，進入盤前監控');
    return r;
  }

  var RANK = { '拒絕配置': 0, '資料不足': 1, '回歸觀察': 2, '通過結構篩選': 3 };
  function diffCategory(prev, curr) {
    if (!prev) return '新增';
    if (prev === curr) return curr === '拒絕配置' ? '持續弱勢' : '持平';
    return RANK[curr] > RANK[prev] ? '轉強' : '轉弱';
  }
  function buildDiff(prevScan, currScan) {
    var prevMap = {};
    ((prevScan && prevScan.results) || []).forEach(function (x) { prevMap[x.code] = x.category; });
    return ((currScan && currScan.results) || []).map(function (x) {
      return { code: x.code, name: x.name, prev: prevMap[x.code] || '—', curr: x.category,
        change: diffCategory(prevMap[x.code], x.category) };
    });
  }

  var api = { dedupe: dedupe, evaluateStock: evaluateStock, diffCategory: diffCategory, buildDiff: buildDiff };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.PersonalScan = api;

  // ---------- 瀏覽器 UI ----------
  function $(id) { return document.getElementById(id); }
  if (!$('psScanBtn')) return;
  var HIST_KEY = 'personalScanHistory';
  var dataCache = null, lastScan = null, scanning = false;

  function watchlist() {
    try { return dedupe(JSON.parse(localStorage.getItem('watchlist') || '[]')); } catch (e) { return []; }
  }
  function history() {
    try { return JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); } catch (e) { return []; }
  }
  function fmt(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return '待補資料';
    return Number(n).toLocaleString('zh-TW', { maximumFractionDigits: d === undefined ? 2 : d });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function overheatVal() {
    var el = $('psScanOverheat') || $('psOverheat');
    var v = el ? el.value.trim() : '';
    return v === '' ? null : Number(v);
  }
  var lastFetchOkAt = null;
  function loadData(force) {
    if (!dataCache || force) {
      var bust = force ? ('?t=' + Date.now()) : '';
      var grab = function (url) {
        return fetch(url + bust, force ? { cache: 'no-store' } : undefined)
          .then(function (r) { if (!r.ok) throw new Error(url + ' HTTP ' + r.status); return r.json(); });
      };
      dataCache = Promise.all([grab('data/latest.json'), grab('data/series.json'), grab('data/big-holder.json')]).then(function (res) {
        var latest = res[0], series = res[1], big = res[2];
        var byCode = {};
        ((latest && latest.stocks) || []).forEach(function (s) { byCode[s.code] = s; });
        lastFetchOkAt = new Date().toLocaleString('zh-TW', { hour12: false });
        return { latest: latest, series: series, big: big, byCode: byCode,
          dataDate: (latest && latest.market && latest.market.date) || (series && series.dates && series.dates[series.dates.length - 1]) || '',
          generatedAt: (latest && latest.meta && latest.meta.generatedAt) || '' };
      }).catch(function (err) { dataCache = null; throw err; });
    }
    return dataCache;
  }
  function stockInput(code, data) {
    var st = data.byCode[code] || {};
    var rec = (data.series && data.series.stocks && data.series.stocks[code]) || {};
    var snaps = ((data.big && data.big.snapshots) || []).filter(function (x) {
      return x.stocks && x.stocks[code] !== undefined && x.stocks[code] !== null;
    });
    var bigPct = snaps.length ? snaps[snaps.length - 1].stocks[code] : null;
    var bigWeek = snaps.length >= 2 ? Math.round((bigPct - snaps[snaps.length - 2].stocks[code]) * 100) / 100 : null;
    var bigMonth = snaps.length >= 5 ? Math.round((bigPct - snaps[snaps.length - 5].stocks[code]) * 100) / 100 : null;
    return { code: code, name: st.name || '', price: st.close != null ? st.close : null,
      closes: rec.close || [], foreign: rec.foreign || [], trust: rec.trust || [], dealer: rec.dealer || [],
      bigPct: bigPct, bigWeek: bigWeek, bigMonth: bigMonth, bigSnapshots: snaps.length,
      overheat: overheatVal() };
  }
  var CAT_CLASS = { '通過結構篩選': 'pass', '回歸觀察': 'wait', '拒絕配置': 'fail', '資料不足': 'wait' };
  function gateMark(s) { return s === 'pass' ? '✓通過' : s === 'fail' ? '✗未通過' : s === 'observe' ? '◐觀察' : '？資料不足'; }

  function render(scan, data) {
    var codes = watchlist();
    var results = scan ? scan.results : [];
    var counts = { '通過結構篩選': 0, '回歸觀察': 0, '拒絕配置': 0, '資料不足': 0 };
    results.forEach(function (r) { counts[r.category]++; });
    var scannedCodes = {};
    results.forEach(function (r) { scannedCodes[r.code] = 1; });
    var scanned = codes.filter(function (c) { return scannedCodes[c]; }).length;
    $('psScanSummary').innerHTML =
      '<div class="grid4">' +
      '<div class="card"><div class="label">自選股票</div><div class="big">' + codes.length + '</div></div>' +
      '<div class="card"><div class="label">已掃描／未掃描</div><div class="big">' + scanned + '／' + (codes.length - scanned) + '</div></div>' +
      '<div class="card"><div class="label">通過結構篩選</div><div class="big pass">' + counts['通過結構篩選'] + '</div></div>' +
      '<div class="card"><div class="label">拒絕配置</div><div class="big fail">' + counts['拒絕配置'] + '</div></div>' +
      '<div class="card"><div class="label">回歸觀察</div><div class="mid gold">' + counts['回歸觀察'] + '</div></div>' +
      '<div class="card"><div class="label">資料不足</div><div class="mid gold">' + counts['資料不足'] + '</div></div>' +
      '<div class="card"><div class="label">最後掃描時間</div><div class="mid" style="font-size:15px">' + (scan ? esc(scan.at) : '尚未掃描') + '</div></div>' +
      '<div class="card"><div class="label">資料日期（官方收盤）</div><div class="mid" style="font-size:15px">' + esc((data && data.dataDate) || (scan && scan.dataDate) || '載入中') + '</div></div></div>' +
      (codes.length === 0 ? '<div class="note">自選清單是空的。先到「個股查詢」加入自選股，個人法寶會自動讀取同一份清單掃描，不必手動輸入代號。</div>' : '') +
      '<div class="note">大戶持股為集保週資料；盤前即時資料（匯率／期貨／分點／試撮／第一根K）無即時來源，於盤前監控頁手動輸入。規則式診斷，不是投資建議。</div>';
    var order = ['通過結構篩選', '回歸觀察', '拒絕配置', '資料不足'];
    $('psScanResults').innerHTML = order.map(function (cat) {
      var list = results.filter(function (r) { return r.category === cat; });
      if (!list.length) return '';
      return '<h2>' + cat + '（' + list.length + '）</h2>' + list.map(function (r) {
        return '<div class="card scan-card"><div class="scan-head"><b>' + esc(r.code) + ' ' + esc(r.name) + '</b>' +
          '<span class="' + CAT_CLASS[cat] + '"><b>' + cat + '</b></span></div>' +
          '<div class="result">股價 ' + fmt(r.price) + '｜大戶 ' + fmt(r.bigPct) + '%（近週 ' +
          (r.bigWeek === null ? '待累積快照' : fmt(r.bigWeek) + ' 百分點') + '）｜法人20日 ' + fmt(r.instTotal, 0) + ' 張' +
          '（外資 ' + fmt(r.instForeign, 0) + '／投信 ' + fmt(r.instTrust, 0) + '／自營 ' + fmt(r.instDealer, 0) + '）' +
          '<br>MA20 ' + fmt(r.ma20) + '｜MA60 ' + fmt(r.ma60) + '｜MA60乖離 ' + fmt(r.bias60) + '%｜' + esc(r.arrange) +
          '<br>三關：大戶 ' + gateMark(r.big) + '｜法人 ' + gateMark(r.inst) + '｜技術 ' + gateMark(r.tech) +
          (r.reasons.length ? '<div class="note">' + esc(r.reasons.join('；')) + '</div>' : '') +
          '<div class="btns"><button class="seg" data-scan-view="' + esc(r.code) + '">查看單檔診斷</button></div></div></div>';
      }).join('');
    }).join('') || (codes.length ? '<div class="note">尚未掃描，按「一鍵掃描全部自選股」。</div>' : '');
    document.querySelectorAll('[data-scan-view]').forEach(function (b) {
      b.addEventListener('click', function () {
        var codeEl = $('psCode'); if (codeEl) codeEl.value = b.dataset.scanView;
        document.querySelector('[data-ps-tab="structure"]').click();
        var load = $('psLoad'); if (load) load.click();
      });
    });
    // 盤前監控：通過名單自動銜接
    var passed = results.filter(function (r) { return r.category === '通過結構篩選'; });
    var pre = $('psPreopenPassed');
    if (pre) {
      pre.innerHTML = '<div class="label">盤前監控名單（通過結構篩選，自動銜接）</div>' +
        (passed.length ? passed.map(function (r) {
          return '<div class="result"><b>' + esc(r.code) + ' ' + esc(r.name) + '</b>｜股價 ' + fmt(r.price) +
            '<div class="note">08:30 匯率 → 08:40 台指期 → 08:50 主力分點 → 08:58 集合競價 → 09:00 第一根K：下方欄位手動輸入（無即時資料來源，不自動捏造），逐檔判斷沿用既有盤前邏輯。</div></div>';
        }).join('') : '<div class="note">目前沒有通過結構篩選的股票；掃描後通過者會自動列在這裡進入盤前監控。</div>');
    }
    // 每日差異
    var hist = history();
    var prev = hist.length >= 2 ? hist[hist.length - 2] : null;
    var diffEl = $('psScanDiff');
    if (diffEl) {
      if (!scan || !prev) diffEl.innerHTML = '<div class="note">累積兩次掃描後顯示昨日 vs 今日差異（轉強／轉弱／持續弱勢／持平）。</div>';
      else {
        diffEl.innerHTML = '<div class="card scroll"><table><tr><th>股票</th><th>上次結果</th><th>本次結果</th><th>變化</th></tr>' +
          buildDiff(prev, scan).map(function (x) {
            return '<tr><td>' + esc(x.code) + ' ' + esc(x.name) + '</td><td>' + esc(x.prev) + '</td><td>' + esc(x.curr) + '</td><td><b>' + esc(x.change) + '</b></td></tr>';
          }).join('') + '</table><div class="note">上次掃描 ' + esc(prev.at) + '（資料 ' + esc(prev.dataDate) + '）→ 本次 ' + esc(scan.at) + '（資料 ' + esc(scan.dataDate) + '）</div></div>';
      }
    }
    var histEl = $('psScanHistory');
    if (histEl) {
      histEl.innerHTML = hist.length ? hist.slice().reverse().slice(0, 20).map(function (h) {
        var c = {};
        h.results.forEach(function (r) { c[r.category] = (c[r.category] || 0) + 1; });
        return '<div>' + esc(h.at) + '｜資料 ' + esc(h.dataDate) + '｜共 ' + h.results.length + ' 檔：' +
          order.filter(function (k) { return c[k]; }).map(function (k) { return k + ' ' + c[k]; }).join('、') + '</div>';
      }).join('') : '尚無掃描紀錄。';
    }
    var st = $('psStatus');
    if (st && scan) st.textContent = '通過 ' + counts['通過結構篩選'] + '／觀察 ' + counts['回歸觀察'] +
      '／拒絕 ' + counts['拒絕配置'] + '／資料不足 ' + counts['資料不足'];
  }

  function runScan(auto, forceRefresh) {
    if (scanning) return Promise.resolve();
    scanning = true;
    var btn = $('psScanBtn');
    var rbtn = $('psRefreshBtn');
    var statusEl = $('psRefreshStatus');
    if (btn) { btn.disabled = true; btn.textContent = '掃描中…'; }
    if (forceRefresh && rbtn) { rbtn.disabled = true; rbtn.textContent = '⟳ 更新中…'; }
    if (forceRefresh && statusEl) statusEl.textContent = '更新中：重新抓取最新官方資料…';
    return loadData(forceRefresh).then(function (data) {
      var codes = watchlist();
      var results = codes.map(function (code) { return evaluateStock(stockInput(code, data)); });
      var now = new Date();
      lastScan = { at: now.toLocaleString('zh-TW', { hour12: false }), dataDate: data.dataDate,
        auto: !!auto, results: results };
      if (codes.length) {
        var hist = history();
        hist.push(lastScan);
        if (hist.length > 90) hist = hist.slice(-90);
        try { localStorage.setItem(HIST_KEY, JSON.stringify(hist)); } catch (e) {}
      }
      render(lastScan, data);
      if (forceRefresh && statusEl) statusEl.textContent = '✓ 已更新：資料日期 ' + data.dataDate +
        '（官方收盤資料，非盤中即時價），抓取時間 ' + lastFetchOkAt + '，已自動重掃 ' + codes.length + ' 檔自選股。';
      if (window.__toast) window.__toast(forceRefresh ? '✓ 資料已更新並重掃 ' + codes.length + ' 檔' : '✓ 已掃描 ' + codes.length + ' 檔自選股');
    }).catch(function (err) {
      var el = $('psScanResults');
      if (forceRefresh && statusEl) statusEl.textContent = '⚠ 更新失敗（' + (err && err.message ? err.message : '網路錯誤') +
        '），未假裝更新；上次成功抓取：' + (lastFetchOkAt || '無') + '，畫面維持上次掃描結果。';
      else if (el) el.innerHTML = '<div class="note">官方資料載入失敗，無法掃描；請確認網路後重試。未產生任何判斷。</div>';
    }).then(function () {
      scanning = false;
      if (btn) { btn.disabled = false; btn.textContent = '一鍵掃描全部自選股'; }
      if (rbtn) { rbtn.disabled = false; rbtn.textContent = '⟳ 立即更新'; }
    });
  }

  $('psScanBtn').addEventListener('click', function () { runScan(false); });
  var refreshBtn = $('psRefreshBtn');
  if (refreshBtn) refreshBtn.addEventListener('click', function () { runScan(false, true); });
  var oh = $('psScanOverheat');
  if (oh) {
    var main = $('psOverheat');
    if (main && main.value) oh.value = main.value;
    oh.addEventListener('input', function () {
      if (main) { main.value = oh.value; main.dispatchEvent(new Event('input', { bubbles: true })); }
    });
  }
  var timer = null;
  window.addEventListener('watchlist-changed', function () {
    clearTimeout(timer);
    timer = setTimeout(function () { runScan(true); }, 300);
  });
  window.addEventListener('storage', function (e) {
    if (e.key === 'watchlist') runScan(true);
  });

  // 載入：顯示上次掃描；資料日期更新或自選變動時自動重掃
  var hist0 = history();
  lastScan = hist0.length ? hist0[hist0.length - 1] : null;
  render(lastScan, null);
  loadData().then(function (data) {
    var codes = watchlist();
    var lastCodes = lastScan ? dedupe(lastScan.results.map(function (r) { return r.code; })).sort().join(',') : '';
    var changed = codes.slice().sort().join(',') !== lastCodes;
    if (codes.length && (!lastScan || data.dataDate > lastScan.dataDate || changed)) runScan(true);
    else render(lastScan, data);
  }).catch(function () {
    var el = $('psRefreshStatus');
    if (el) el.textContent = '⚠ 官方資料載入失敗；按「立即更新」重試。畫面維持上次掃描結果，未產生新判斷。';
  });
})(typeof window !== 'undefined' ? window : this);
