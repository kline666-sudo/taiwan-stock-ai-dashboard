// 個人法寶 Personal Strategy：策略 E × 盤前流動性
// 全部輸入保存在 localStorage；資料不足標示待補，不推測。
(function () {
  'use strict';
  var KEY = 'personalStrategy';
  var state = { inputs: {}, branches: [{ name: '兆豐－嘉義', nets: '', vol: '' }, { name: '凱基－台北', nets: '', vol: '' }],
    batches: [], history: [], riskLog: [] };
  try { var saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved) state = Object.assign(state, saved); } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function $(id) { return document.getElementById(id); }
  function val(id) { var el = $(id); return el ? el.value.trim() : ''; }
  function num(id) { var v = val(id); if (v === '') return null; var n = Number(v); return isFinite(n) ? n : null; }
  function series(text) {
    return String(text || '').split(/[,\s]+/).map(function (x) { return Number(x); }).filter(function (x) { return isFinite(x); });
  }
  function fmt(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return '待補資料';
    return Number(n).toLocaleString('zh-TW', { maximumFractionDigits: d === undefined ? 2 : d });
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // 子頁籤
  document.querySelectorAll('[data-ps-tab]').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('[data-ps-tab]').forEach(function (x) { x.classList.toggle('on', x === b); });
      document.querySelectorAll('.ps-pane').forEach(function (p) { p.hidden = p.id !== 'ps-pane-' + b.dataset.psTab; });
      recalc();
    });
  });

  // 載入官方收盤
  $('psLoad').addEventListener('click', function () {
    var q = val('psCode');
    var stocks = window.__stocks || [];
    var st = stocks.find(function (s) { return s.code === q || s.name === q; }) ||
      stocks.find(function (s) { return s.name && s.name.indexOf(q) !== -1; });
    if (!st) { $('psQuote').textContent = '找不到「' + q + '」的官方收盤資料，請確認股號或名稱；其餘欄位可人工輸入。'; return; }
    $('psCode').value = st.code + ' ' + st.name;
    $('psPrice').value = st.close;
    $('psQuote').textContent = st.code + ' ' + st.name + '（' + (st.industry || '') + '）收盤 ' + st.close +
      '，漲跌 ' + (st.changePct > 0 ? '+' : '') + st.changePct + '%，當日外資 ' + fmt(st.foreignNetLots, 0) +
      ' 張、投信 ' + fmt(st.trustNetLots, 0) + ' 張、自營商 ' + fmt(st.dealerNetLots, 0) + ' 張（' + (st.date || '') + ' 官方資料）。正在載入歷史序列與大戶持股…';
    loadOfficialSeries(st);
    $('psDate').textContent = st.date || today();
    persistInputs(); recalc();
  });


  var seriesCache = null;
  function loadOfficialSeries(st) {
    if (!seriesCache) {
      seriesCache = Promise.all([
        fetch('data/series.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
        fetch('data/big-holder.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      ]);
    }
    seriesCache.then(function (res) {
      var series = res[0], big = res[1], notes = [];
      if (series && series.stocks[st.code]) {
        var rec = series.stocks[st.code];
        var closes = rec.close.filter(function (x) { return x !== null; });
        if (closes.length) { $('psCloses').value = closes.join(','); notes.push('歷史收盤 ' + closes.length + ' 日（MA自動計算）'); }
        var sum20 = function (arr) {
          var v = arr.slice(-20).filter(function (x) { return x !== null; });
          return v.length >= 20 ? v.reduce(function (a, b) { return a + b; }, 0) : null;
        };
        var f20 = sum20(rec.foreign), t20 = sum20(rec.trust), d20 = sum20(rec.dealer);
        if (f20 !== null) { $('psInstForeign').value = f20; $('psInstTrust').value = t20; $('psInstDealer').value = d20;
          notes.push('法人20日累積已帶入（外資 ' + fmt(f20, 0) + '、投信 ' + fmt(t20, 0) + '、自營商 ' + fmt(d20, 0) + ' 張）'); }
      }
      if (big && big.snapshots && big.snapshots.length) {
        var snaps = big.snapshots.filter(function (x) { return x.stocks[st.code] !== undefined && x.stocks[st.code] !== null; });
        if (snaps.length) {
          var latest = snaps[snaps.length - 1];
          $('psBigPct').value = latest.stocks[st.code];
          notes.push('千張大戶 ' + latest.stocks[st.code] + '%（集保 ' + latest.date + '）');
          if (snaps.length >= 2) {
            var wk = latest.stocks[st.code] - snaps[snaps.length - 2].stocks[st.code];
            $('psBigWeek').value = Math.round(wk * 100) / 100;
            $('psBigTrend').value = wk > 0.01 ? 'up' : (wk < -0.01 ? 'down' : 'flat');
            notes.push('近週變化 ' + fmt(wk) + ' 個百分點');
          }
          if (snaps.length >= 5) {
            var mo = latest.stocks[st.code] - snaps[snaps.length - 5].stocks[st.code];
            $('psBigMonth').value = Math.round(mo * 100) / 100;
            notes.push('近月變化 ' + fmt(mo) + ' 個百分點');
          } else notes.push('大戶近月變化待累積快照（目前 ' + snaps.length + ' 週）');
        }
      }
      $('psQuote').textContent += notes.length ? '已自動帶入官方資料：' + notes.join('；') + '。' : '歷史序列尚未就緒，其餘欄位可人工輸入。';
      persistInputs(); recalc();
    });
  }
  function persistInputs() {
    document.querySelectorAll('#page-personal input, #page-personal select, #page-personal textarea').forEach(function (el) {
      if (el.id) state.inputs[el.id] = el.value;
    });
    save();
  }
  function restoreInputs() {
    Object.keys(state.inputs || {}).forEach(function (id) { var el = $(id); if (el) el.value = state.inputs[id]; });
  }

  function judge() {
    var r = {};
    // A 大戶
    var bigPct = num('psBigPct'), bigWeek = num('psBigWeek'), bigMonth = num('psBigMonth');
    var bigTrend = val('psBigTrend'), bigDiv = val('psBigDivergence');
    if (bigPct === null || bigWeek === null || bigMonth === null || !bigTrend) r.big = { s: 'wait', t: '資料不足（待補資料）' };
    else if (bigTrend === 'down' || (bigWeek < 0 && bigMonth < 0) || bigDiv === 'yes') r.big = { s: 'fail', t: '拒絕配置：大戶持股連續下降或出現背離' };
    else r.big = { s: 'pass', t: '通過：大戶持股穩定或增加' };
    r.bigDetail = '大戶比例 ' + fmt(bigPct) + '%，近週 ' + fmt(bigWeek) + ' 個百分點，近月 ' + fmt(bigMonth) + ' 個百分點，狀態 ' + (bigTrend || '待補資料');
    // B 法人20日
    var instSeries = series(val('psInstSeries'));
    var f = num('psInstForeign'), t = num('psInstTrust'), d = num('psInstDealer');
    var instTotal = null;
    if (instSeries.length >= 20) instTotal = instSeries.slice(-20).reduce(function (a, b) { return a + b; }, 0);
    else if (f !== null && t !== null && d !== null) instTotal = f + t + d;
    r.instTotal = instTotal;
    if (instTotal === null) r.inst = { s: 'wait', t: '資料不足（待補資料）：需三法人20日累積或20日每日序列' };
    else if (instTotal > 0) r.inst = { s: 'pass', t: '淨累積：20日合計 +' + fmt(instTotal, 0) + ' 張' };
    else if (instTotal < 0) r.inst = { s: 'fail', t: '淨賣出：20日合計 ' + fmt(instTotal, 0) + ' 張' };
    else r.inst = { s: 'wait', t: '中性：20日合計 0 張' };
    r.instDetail = '外資 ' + fmt(f, 0) + ' 張、投信 ' + fmt(t, 0) + ' 張、自營商 ' + fmt(d, 0) + ' 張' +
      (instSeries.length ? '；每日序列 ' + instSeries.length + ' 筆' : '');
    // C 技術
    var closes = series(val('psCloses'));
    var price = num('psPrice') !== null ? num('psPrice') : (closes.length ? closes[closes.length - 1] : null);
    var ma = function (n) {
      if (closes.length < n) return null;
      return closes.slice(-n).reduce(function (a, b) { return a + b; }, 0) / n;
    };
    r.ma5 = ma(5); r.ma20 = ma(20); r.ma60 = ma(60); r.price = price;
    r.bias20 = (price !== null && r.ma20) ? (price - r.ma20) / r.ma20 * 100 : null;
    r.bias60 = (price !== null && r.ma60) ? (price - r.ma60) / r.ma60 * 100 : null;
    var overheat = num('psOverheat');
    r.overheat = overheat;
    r.arrange = (r.ma5 && r.ma20 && r.ma60)
      ? (r.ma5 > r.ma20 && r.ma20 > r.ma60 ? '多頭排列 MA5>MA20>MA60'
        : (r.ma5 < r.ma20 && r.ma20 < r.ma60 ? '空頭排列 MA5<MA20<MA60' : '均線糾結')) : '待補資料';
    if (r.ma60 === null || price === null) r.tech = { s: 'wait', t: '資料不足（待補資料）：需至少60筆收盤價' };
    else if (price < r.ma60) r.tech = { s: 'fail', t: '跌破 MA60：啟動風險監控' };
    else if (overheat !== null && r.bias60 > overheat) r.tech = { s: 'wait', t: '正乖離過大（超過自設門檻 ' + fmt(overheat) + '%）：暫停追價，回歸觀察' };
    else if (overheat === null) r.tech = { s: 'wait', t: 'MA60 過熱門檻未設定：請自行設定後再判定（不代為假設）' };
    else r.tech = { s: 'pass', t: '通過：位階在自設門檻內' };
    r.techDetail = '股價 ' + fmt(price) + '，MA5 ' + fmt(r.ma5) + '，MA20 ' + fmt(r.ma20) + '，MA60 ' + fmt(r.ma60) +
      '，MA20乖離 ' + fmt(r.bias20) + '%，MA60乖離 ' + fmt(r.bias60) + '%，' + r.arrange +
      '，週線 ' + (val('psWeekTrend') || '待補資料') + '，月線 ' + (val('psMonthTrend') || '待補資料');
    // 第一階段
    var parts = [r.big, r.inst, r.tech];
    if (parts.some(function (p) { return p.s === 'fail'; })) r.stage1 = '拒絕配置';
    else if (parts.every(function (p) { return p.s === 'pass'; })) r.stage1 = '結構通過';
    else if (r.tech.s === 'wait' && r.big.s === 'pass' && r.inst.s === 'pass') r.stage1 = '回歸觀察';
    else r.stage1 = '資料不足';
    // 盤前
    var fxPrev = num('psFxPrev'), fxNow = num('psFxNow');
    r.fxDiff = (fxPrev !== null && fxNow !== null) ? fxPrev - fxNow : null; // 正值=台幣升值
    r.fx = r.fxDiff === null ? { s: 'wait', t: '待補資料' }
      : r.fxDiff > 0.1 ? { s: 'pass', t: '台幣升值 ' + fmt(r.fxDiff, 3) + ' 元：提高權值標的執行權重' }
      : r.fxDiff < -0.1 ? { s: 'fail', t: '台幣貶值 ' + fmt(-r.fxDiff, 3) + ' 元：停止追價，採低接模式' }
      : { s: 'wait', t: '平盤附近（變動 ' + fmt(r.fxDiff, 3) + ' 元）：回歸個股籌碼評估' };
    var fut = num('psFutNight'), spot = num('psSpotRef'), div = num('psDivAdj') || 0;
    r.basis = (fut !== null && spot !== null) ? fut - spot : null;
    r.basisAdj = r.basis !== null ? r.basis + div : null;
    r.fut = r.basisAdj === null ? { s: 'wait', t: '待補資料' }
      : r.basisAdj > 100 ? { s: 'pass', t: '調整後正價差 ' + fmt(r.basisAdj, 0) + ' 點：偏向開高' }
      : r.basisAdj < -100 ? { s: 'fail', t: '調整後逆價差 ' + fmt(-r.basisAdj, 0) + ' 點：偏向開低' }
      : { s: 'wait', t: '調整後價差 ' + fmt(r.basisAdj, 0) + ' 點：中性' };
    if (val('psUsMarket') === 'up' && r.basisAdj !== null && r.basisAdj < 0)
      r.fut = { s: 'fail', t: r.fut.t + '；美股上漲但台指期夜盤疲弱：降低進場權重' };
    // 分點
    r.branches = state.branches.map(function (b) {
      var nets = series(b.nets);
      var total5 = nets.length >= 5 ? nets.slice(-5).reduce(function (a, x) { return a + x; }, 0) : null;
      var streak = 0;
      for (var i = nets.length - 1; i >= 0; i--) { if (nets[i] > 0) streak++; else break; }
      var last = nets.length ? nets[nets.length - 1] : null;
      var status = total5 === null ? '無法確認（資料不足）'
        : (last !== null && last < 0 && total5 > 0) ? '出現轉賣：停止當日執行'
        : (total5 < 0) ? '五日淨賣超：停止當日執行'
        : (streak >= 2 && Number(b.vol) > 0) ? '連續買超且量增：維持進場計畫'
        : '觀察';
      return { name: b.name, nets: nets, total5: total5, streak: streak, vol: b.vol, status: status };
    });
    r.branchStop = r.branches.some(function (b) { return b.status.indexOf('停止當日執行') !== -1; });
    r.branchOk = r.branches.length > 0 && r.branches.every(function (b) { return b.total5 !== null; }) && !r.branchStop;
    // 集合競價
    var trial = num('psTrialPrice'), ref = num('psRefPrice');
    r.trialPct = (trial !== null && ref) ? (trial - ref) / ref * 100 : null;
    r.auction = val('psAuctionBook') === 'volatile' ? { s: 'fail', t: '試撮劇烈變動：異常訊號' }
      : r.trialPct === null ? { s: 'wait', t: '待補資料（人工輸入試撮價格）' }
      : r.trialPct > 2 ? { s: 'wait', t: '試撮拉高 ' + fmt(r.trialPct) + '%：保守，不追逐第一波' }
      : r.trialPct < -1 ? { s: 'wait', t: '試撮壓低 ' + fmt(r.trialPct) + '%：觀察開盤下方承接' }
      : { s: 'pass', t: '試撮平穩（' + fmt(r.trialPct) + '%）' };
    // 第一根K
    var ko = num('psKOpen'), kh = num('psKHigh'), kl = num('psKLow'), kc = num('psKClose');
    var kv = num('psKVolume'), kva = num('psKVolumeAvg');
    r.kPct = (ko && kc !== null) ? (kc - ko) / ko * 100 : null;
    r.kVolRatio = (kv !== null && kva) ? kv / kva : null;
    r.k = (ko === null || kc === null) ? { s: 'wait', t: '待開盤後填寫（不可提前判斷）' }
      : (r.kPct < -1 && r.kVolRatio !== null && r.kVolRatio > 1.5) ? { s: 'fail', t: '爆量長黑（' + fmt(r.kPct) + '%，量比 ' + fmt(r.kVolRatio) + '）：取消當日進場' }
      : (r.kPct > 1 && r.kVolRatio !== null && r.kVolRatio < 0.7) ? { s: 'wait', t: '長紅虛量（' + fmt(r.kPct) + '%，量比 ' + fmt(r.kVolRatio) + '）：提高警戒' }
      : { s: 'pass', t: '第一根K ' + fmt(r.kPct) + '%，量比 ' + fmt(r.kVolRatio) + '，收盤位置 ' +
          ((kh !== null && kl !== null && kh > kl) ? fmt((kc - kl) / (kh - kl) * 100, 0) + '%' : '待補資料') + '：可依計畫分批執行' };
    // 最終判斷
    var majorRisk = (r.fx.s === 'fail' && r.fxDiff < -0.1) || r.branchStop || r.k.s === 'fail' ||
      (r.fut.s === 'fail' && r.basisAdj !== null && r.basisAdj < -100);
    if (r.stage1 === '拒絕配置') r.final = '拒絕配置';
    else if (majorRisk) r.final = '停止當日交易';
    else if (r.stage1 === '結構通過' && r.branchOk && r.k.s === 'pass') r.final = '允許分批建倉';
    else if (r.stage1 === '結構通過' || r.stage1 === '回歸觀察') r.final = '回歸觀察';
    else r.final = '資料不足';
    return r;
  }

  function line(label, j, detail) {
    return '<div><span class="' + j.s + '">' + label + '：' + j.t + '</span>' +
      (detail ? '<div class="note">' + detail + '</div>' : '') + '</div>';
  }

  function renderBranches() {
    $('psBranches').innerHTML = state.branches.map(function (b, i) {
      return '<div class="branch-row"><b>' + b.name + '</b> ' +
        '<button class="seg" data-branch-del="' + i + '">刪除</button>' +
        '<div class="form-grid"><label>過去5日淨買賣超（張）<input data-branch-nets="' + i + '" value="' + (b.nets || '') + '" placeholder="例如 300,450,-100,600,800"></label>' +
        '<label>成交量變化 %<input data-branch-vol="' + i + '" type="number" step="any" value="' + (b.vol || '') + '"></label></div></div>';
    }).join('') || '<div class="note">尚無分點，請新增。</div>';
    document.querySelectorAll('[data-branch-del]').forEach(function (btn) {
      btn.addEventListener('click', function () { state.branches.splice(Number(btn.dataset.branchDel), 1); save(); renderBranches(); recalc(); });
    });
    document.querySelectorAll('[data-branch-nets]').forEach(function (inp) {
      inp.addEventListener('input', function () { state.branches[Number(inp.dataset.branchNets)].nets = inp.value; save(); recalc(); });
    });
    document.querySelectorAll('[data-branch-vol]').forEach(function (inp) {
      inp.addEventListener('input', function () { state.branches[Number(inp.dataset.branchVol)].vol = inp.value; save(); recalc(); });
    });
  }
  $('psBranchAdd').addEventListener('click', function () {
    var name = val('psBranchName'); if (!name) return;
    state.branches.push({ name: name, nets: '', vol: '' });
    $('psBranchName').value = ''; save(); renderBranches(); recalc();
  });

  function renderBatches(r) {
    var count = Number(val('psBatchCount') || 4);
    var capital = num('psCapital');
    while (state.batches.length < count) state.batches.push({ pct: 25, date: '', price: '', lots: '', reason: '' });
    var rows = state.batches.slice(0, count).map(function (b, i) {
      var amt = capital !== null ? capital * (Number(b.pct) || 0) / 100 : null;
      var planLots = (amt !== null && r.price) ? Math.floor(amt / (r.price * 1000)) : null;
      return '<div class="card"><b>第 ' + (i + 1) + ' 批</b>　可用金額 ' + fmt(amt, 0) + ' 元，依現價預計 ' + fmt(planLots, 0) + ' 張' +
        '<div class="form-grid">' +
        '<label>比例 %<input data-batch="' + i + ':pct" type="number" step="any" value="' + (b.pct || '') + '"></label>' +
        '<label>成交日期<input data-batch="' + i + ':date" type="date" value="' + (b.date || '') + '"></label>' +
        '<label>實際成交價格<input data-batch="' + i + ':price" type="number" step="any" value="' + (b.price || '') + '"></label>' +
        '<label>成交張數<input data-batch="' + i + ':lots" type="number" step="any" value="' + (b.lots || '') + '"></label></div>' +
        '<label class="wide">進場理由與當時策略判斷<input data-batch="' + i + ':reason" value="' + (b.reason || '').replace(/"/g, '&quot;') + '" placeholder="例如 結構通過、盤前中性、回測MA20"></label></div>';
    }).join('');
    $('psBatches').innerHTML = rows;
    document.querySelectorAll('[data-batch]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var parts = inp.dataset.batch.split(':');
        state.batches[Number(parts[0])][parts[1]] = inp.value;
        save(); recalc(true);
      });
    });
    var invested = 0, lotsTotal = 0;
    var byDate = {};
    state.batches.slice(0, count).forEach(function (b) {
      var amt = (Number(b.price) || 0) * (Number(b.lots) || 0) * 1000;
      invested += amt; lotsTotal += Number(b.lots) || 0;
      if (b.date && amt) byDate[b.date] = (byDate[b.date] || 0) + amt;
    });
    var sameDayAll = capital !== null && Object.keys(byDate).some(function (d) { return byDate[d] >= capital * 0.999; });
    $('psBatchSummary').innerHTML =
      '<div class="label">資金管理摘要</div><div class="result">總資金 ' + fmt(capital, 0) + ' 元，已投入 ' + fmt(invested, 0) +
      ' 元，剩餘 ' + fmt(capital !== null ? capital - invested : null, 0) + ' 元，持有 ' + fmt(lotsTotal, 0) +
      ' 張，平均成本 ' + fmt(lotsTotal ? invested / (lotsTotal * 1000) : null) + ' 元' +
      (sameDayAll ? '<div class="fail">警示：單一交易日投入已達全部預定資金，違反分批原則。</div>' : '') + '</div>';
  }

  function recalc(skipBatches) {
    var r = judge();
    $('psStatus').textContent = r.final;
    $('psUpdated').textContent = new Date().toLocaleString('zh-TW', { hour12: false });
    if (!$('psDate').textContent || $('psDate').textContent === '—') $('psDate').textContent = today();
    $('psBigResult').innerHTML = line('A 大戶持股', r.big, r.bigDetail);
    $('psInstResult').innerHTML = line('B 法人20日', r.inst, r.instDetail);
    $('psTechResult').innerHTML = line('C 技術位階', r.tech, r.techDetail);
    $('psStage1').innerHTML = '<b class="gold">第一階段輸出：' + r.stage1 + '</b><div class="note">' +
      (r.stage1 === '結構通過' ? '三項結構條件通過，允許進入第二階段盤前監控。'
        : r.stage1 === '拒絕配置' ? '結構條件失敗，不進入交易評估。'
        : r.stage1 === '回歸觀察' ? '等待 MA20 或 MA60 附近回測，或補齊門檻設定。'
        : '資料不足，補齊後再判定；不足時不可判定通過。') + '</div>';
    $('psFxResult').innerHTML = line('匯率', r.fx, '前日基準 ' + fmt(num('psFxPrev'), 3) + '，盤前 ' + fmt(num('psFxNow'), 3));
    $('psFutResult').innerHTML = line('台指期', r.fut,
      '夜盤 ' + fmt(num('psFutNight'), 0) + '，現貨參考 ' + fmt(num('psSpotRef'), 0) + '，價差 ' + fmt(r.basis, 0) +
      ' 點，除息調整 ' + fmt(num('psDivAdj') || 0, 0) + ' 點，調整後 ' + fmt(r.basisAdj, 0) + ' 點');
    $('psBranchResult').innerHTML = r.branches.map(function (b) {
      return '<div>' + b.name + '：五日累積 ' + fmt(b.total5, 0) + ' 張，連續買超 ' + b.streak + ' 天，量變 ' +
        fmt(Number(b.vol)) + '% → <b>' + b.status + '</b></div>';
    }).join('') || '尚無分點資料。';
    $('psAuctionResult').innerHTML = line('集合競價', r.auction, '試撮 ' + fmt(num('psTrialPrice')) + '，參考價 ' + fmt(num('psRefPrice')));
    $('psKResult').innerHTML = line('第一根K線', r.k, '');
    // 診斷報告
    $('psReport').innerHTML = '<div class="label">策略診斷報告・' + today() + '</div>' +
      '<div class="big gold">' + r.final + '</div><div class="result">' +
      '<div>標的：' + (val('psCode') || '待補資料') + '，股價 ' + fmt(r.price) + '</div>' +
      line('第一階段', { s: r.stage1 === '結構通過' ? 'pass' : (r.stage1 === '拒絕配置' ? 'fail' : 'wait'), t: r.stage1 }, '') +
      line('A 大戶持股', r.big, r.bigDetail) + line('B 法人20日', r.inst, r.instDetail) +
      line('C 技術位階', r.tech, r.techDetail) +
      line('匯率', r.fx, '') + line('台指期', r.fut, '') +
      '<div>主力分點：' + (r.branchStop ? '<span class="fail">出現轉賣或倒貨，停止當日執行</span>' : r.branchOk ? '正常' : '無法確認（資料不足）') + '</div>' +
      line('集合競價', r.auction, '') + line('第一根K線', r.k, '') +
      '<div class="note">執行原則：重大風險條件可覆蓋建倉許可。本報告為規則式診斷，不是投資建議或確定結果。</div></div>';
    // 風險
    var risks = [];
    if (r.price !== null && r.ma60 && r.price < r.ma60 && (val('psBigTrend') === 'down' || (num('psBigWeek') < 0 && num('psBigMonth') < 0)))
      risks.push({ level: '紅色警示（減碼條件）', t: '跌破 MA60 且大戶持股持續惡化：停止新增部位，啟動減碼或出清評估。觸發價格 ' + fmt(r.price) });
    else if (r.price !== null && r.ma60 && r.price < r.ma60)
      risks.push({ level: '預警', t: '股價跌破 MA60，密切監控大戶持股變化。' });
    if (r.instTotal !== null && r.instTotal < 0) risks.push({ level: '預警', t: '法人20日累積為淨賣出 ' + fmt(r.instTotal, 0) + ' 張。' });
    if (val('psBigTrend') === 'down') risks.push({ level: '預警', t: '大戶持股連續下滑。' });
    if (r.fx.s === 'fail' && r.fut.s === 'fail') risks.push({ level: '預警', t: '盤前匯率及期貨同時轉弱。' });
    if (r.k.s === 'fail') risks.push({ level: '紅色警示（停止當日交易）', t: '開盤爆量長黑，取消當日進場。' });
    r.risks = risks;
    $('psRisk').innerHTML = '<div class="label">風險防守監控（MA60 防守）</div><div class="result">' +
      (risks.length ? risks.map(function (x) { return '<div><b>' + x.level + '</b>：' + x.t + '</div>'; }).join('')
        : '目前輸入資料未觸發風險條件（資料不足項目仍須補齊後確認）。') +
      '<div class="note">區分：預警＝監控、減碼條件＝啟動評估、實際執行須另行記錄於分批建倉與歷史紀錄，提示不等於已執行。</div></div>';
    $('psRiskLog').innerHTML = state.riskLog.length
      ? state.riskLog.slice().reverse().map(function (x) { return '<div>' + x.date + '｜' + x.code + '｜' + x.text + '</div>'; }).join('')
      : '尚無紀錄。';
    // 歷史
    var counts = {};
    state.history.forEach(function (h) { counts[h.final] = (counts[h.final] || 0) + 1; });
    $('psHistoryStats').innerHTML = '<div class="label">歷史績效紀錄統計</div><div class="result">累積診斷 ' +
      state.history.length + ' 筆' +
      Object.keys(counts).map(function (k) { return '，' + k + ' ' + counts[k] + ' 筆'; }).join('') +
      '<div class="note">績效以實際成交紀錄為準；未記錄成交前不計算報酬率，不捏造績效。</div></div>';
    $('psHistory').innerHTML = state.history.length
      ? state.history.slice().reverse().map(function (h) {
          return '<div>' + h.date + '｜' + h.code + '｜股價 ' + fmt(h.price) + '｜<b>' + h.final + '</b>（第一階段 ' + h.stage1 + '）</div>';
        }).join('')
      : '尚無紀錄。在診斷報告頁儲存本次診斷後開始累積。';
    if (!skipBatches) renderBatches(r);
    else {
      // 批次輸入時只更新摘要，避免輸入框重繪失焦
      var count = Number(val('psBatchCount') || 4);
      var capital = num('psCapital');
      var invested = 0, lotsTotal = 0;
      state.batches.slice(0, count).forEach(function (b) {
        invested += (Number(b.price) || 0) * (Number(b.lots) || 0) * 1000;
        lotsTotal += Number(b.lots) || 0;
      });
      $('psBatchSummary').innerHTML = '<div class="label">資金管理摘要</div><div class="result">總資金 ' + fmt(capital, 0) +
        ' 元，已投入 ' + fmt(invested, 0) + ' 元，剩餘 ' + fmt(capital !== null ? capital - invested : null, 0) +
        ' 元，持有 ' + fmt(lotsTotal, 0) + ' 張，平均成本 ' + fmt(lotsTotal ? invested / (lotsTotal * 1000) : null) + ' 元</div>';
    }
    window.__psJudge = r;
    return r;
  }

  $('psSaveReport').addEventListener('click', function () {
    var r = recalc();
    state.history.push({ date: today(), code: val('psCode') || '未填標的', price: r.price, stage1: r.stage1, final: r.final });
    save(); recalc();
    if (window.__toast) window.__toast('✓ 已儲存診斷紀錄');
  });
  $('psSaveRisk').addEventListener('click', function () {
    var r = recalc();
    var text = r.risks && r.risks.length ? r.risks.map(function (x) { return x.level + '：' + x.t; }).join('；') : '未觸發風險條件';
    state.riskLog.push({ date: today(), code: val('psCode') || '未填標的', text: text + '（股價 ' + fmt(r.price) + '）' });
    save(); recalc();
  });

  document.querySelectorAll('#page-personal input, #page-personal select, #page-personal textarea').forEach(function (el) {
    el.addEventListener('input', function () { persistInputs(); recalc(el.id === 'psCapital' || el.id === 'psBatchCount' ? false : true); });
    el.addEventListener('change', function () { persistInputs(); recalc(); });
  });

  restoreInputs();
  renderBranches();
  recalc();
})();
