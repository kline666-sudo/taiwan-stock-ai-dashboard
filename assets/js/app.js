// 導覽與互動：底部導覽切換六大模組、hash 路由、趨勢區間、日期標籤、產業排序、歷史篩選。
(function () {
  var groups = {overview:['overview'],market:['institutional','industry','ai'],stock:['stock'],audit:['audit'],personal:['personal'],data:['history','futures']};
  var legacy = {institutional:'market',industry:'market',ai:'market',history:'data',futures:'data'};

  function showPage(name, pushHash) {
    if (legacy[name]) name = legacy[name];
    if (!groups[name]) name = 'overview';
    var navName = name === 'audit' ? 'stock' : name;
    document.querySelectorAll('nav button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.page === navName);
    });
    document.querySelectorAll('.page').forEach(function (p) {
      p.classList.toggle('active', groups[name].indexOf(p.id.replace('page-','')) !== -1);
    });
    if (pushHash && location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.querySelectorAll('nav button').forEach(function (b) {
    b.addEventListener('click', function () { showPage(b.dataset.page, true); });
  });
  window.addEventListener('hashchange', function () {
    showPage(location.hash.replace('#', ''), false);
  });
  showPage(location.hash.replace('#', '') || 'overview', false);

  document.querySelectorAll('[data-range]').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('[data-range]').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      window.StockCharts.setTrend(b.dataset.range);
    });
  });
  window.StockCharts.setTrend('day');


  document.querySelectorAll('[data-industry-sort]').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('[data-industry-sort]').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      var table = document.getElementById('industryTable');
      if (!table) return;
      var key = b.dataset.industrySort;
      var rows = Array.prototype.slice.call(table.querySelectorAll('tr[data-change]'));
      rows.sort(function (a, c) { return Number(c.dataset[key]) - Number(a.dataset[key]); });
      rows.forEach(function (r) { table.appendChild(r); });
    });
  });

  document.querySelectorAll('[data-history-filter]').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('[data-history-filter]').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      var f = b.dataset.historyFilter;
      document.querySelectorAll('#historyTable tr[data-result]').forEach(function (r) {
        r.style.display = (f === 'all' || r.dataset.result === f) ? '' : 'none';
      });
    });
  });
  // ---- 個股查詢＋自選＋AI 分析（示意資料）----
  var stocks = (window.DEMO_DATA && window.DEMO_DATA.stocks) || [];
  var selected = stocks[0] || null;
  var watch = [];
  try { watch = JSON.parse(localStorage.getItem('watchlist') || '[]'); } catch (e) { watch = []; }

  function saveWatch() { try { localStorage.setItem('watchlist', JSON.stringify(watch)); } catch (e) {} }
  function pctClass(v) { return v > 0 ? 'up' : (v < 0 ? 'down' : 'flat'); }
  function pctText(v) { return (v > 0 ? '▲ +' : (v < 0 ? '▼ ' : '')) + v.toFixed(2) + '%'; }

  function toast(msg) { window.__toast = toast;
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function toggleWatchCode(code) {
    if (watch.indexOf(code) !== -1) {
      watch = watch.filter(function (c) { return c !== code; });
      toast('已從自選清單移除 ' + code);
    } else {
      watch.push(code);
      toast('✓ 已加入自選清單 ' + code);
    }
    saveWatch(); renderWatch(); renderDetail(); doSearch();
    window.dispatchEvent(new CustomEvent('watchlist-changed'));
  }
  function stockItem(st, mode) {
    var inWatch = watch.indexOf(st.code) !== -1;
    var row = document.createElement('div');
    row.className = 'stock-item';
    var main = document.createElement('button');
    main.className = 'stock-main';
    main.innerHTML = '<span><b>' + st.code + ' ' + st.name + '</b><small>' + st.industry + '</small></span>' +
      '<span class="' + pctClass(st.changePct) + '">' + st.price + '<small>' + pctText(st.changePct) + '</small></span>';
    main.addEventListener('click', function () {
      selectStock(st);
      var d = document.getElementById('stockDetail');
      if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    var act = document.createElement('button');
    act.className = 'watch-btn' + (inWatch ? ' on' : '');
    act.textContent = mode === 'watch' ? '移除' : (inWatch ? '✓ 已加入' : '＋ 加入自選');
    act.setAttribute('aria-label', act.textContent + ' ' + st.code + ' ' + st.name);
    act.addEventListener('click', function () { toggleWatchCode(st.code); });
    row.appendChild(main);
    row.appendChild(act);
    return row;
  }

  function renderResults(list) {
    var box = document.getElementById('stockResults');
    if (!box) return;
    box.innerHTML = '';
    if (!list.length) { box.innerHTML = '<div class="note">找不到符合的示意個股，請換股號或名稱。</div>'; return; }
    list.forEach(function (st) {
      box.appendChild(stockItem(st, 'search'));
    });
  }

  function renderWatch() {
    var box = document.getElementById('watchlist');
    if (!box) return;
    box.innerHTML = '';
    var list = stocks.filter(function (st) { return watch.indexOf(st.code) !== -1; });
    if (!list.length) { box.innerHTML = '<div class="note">尚未加入自選股。在個股資料按「加入自選」。</div>'; return; }
    list.forEach(function (st) { box.appendChild(stockItem(st, 'watch')); });
  }

  function scoreRow(label, v, color) {
    return '<div class="score-row"><span>' + label + '</span><div class="track"><div class="fill" style="width:' + v + '%;background:' + color + '"></div></div><b>' + v + '</b></div>';
  }

  function renderDetail() {
    var d = document.getElementById('stockDetail');
    var a = document.getElementById('stockAi');
    if (!d || !a || !selected) return;
    var st = selected;
    var inWatch = watch.indexOf(st.code) !== -1;
    d.innerHTML =
      '<div class="label">' + st.code + '・' + st.industry + '</div>' +
      '<div class="big">' + st.name + ' ' + st.price + ' <span class="' + pctClass(st.changePct) + '" style="font-size:20px">' + pctText(st.changePct) + '</span></div>' +
      '<div class="grid3">' +
      '<div><div class="label">成交量</div><div class="mid">' + st.volume + '</div></div>' +
      '<div><div class="label">外資／投信</div><div class="mid">' + st.foreign + '／' + st.trust + '</div></div>' +
      '<div><div class="label">融資融券</div><div class="mid">' + st.margin + '</div></div>' +
      '<div><div class="label">月營收年增</div><div class="mid">' + (st.revenueYoYText || st.revenueYoY) + '</div></div>' +
      '<div><div class="label">殖利率</div><div class="mid">' + st.eps + '</div></div>' +
      '<div><div class="label">本益比</div><div class="mid">' + (st.peText || st.pe) + '</div></div></div>' +
      '<div class="btns"><button class="watch-btn big' + (inWatch ? ' on' : '') + '" id="toggleWatch">' + (inWatch ? '✓ 已在自選清單（點按移除）' : '＋ 加入自選清單') + '</button></div>' +
      '<a class="link-btn" target="_blank" rel="noopener" href="https://goodinfo.tw/tw/StockDetail.asp?STOCK_ID=' + st.code + '">Goodinfo 個股頁（外部連結）</a>' +
      '<a class="link-btn" target="_blank" rel="noopener" href="https://www.wantgoo.com/">WantGoo 玩股網（外部連結）</a>';
    var btn = document.getElementById('toggleWatch');
    if (btn) btn.addEventListener('click', function () { toggleWatchCode(st.code); });
    a.innerHTML =
      '<div class="label">AI 評分（示意，0–100）</div>' +
      scoreRow('趨勢', st.scores.trend, 'var(--red)') +
      scoreRow('籌碼', st.scores.chip, '#6db3ff') +
      scoreRow('基本面', st.scores.fundamental, 'var(--gold)') +
      scoreRow('風險', st.scores.risk, 'var(--green)') +
      '<div class="note">' + st.ai + '</div>';
  }

  function selectStock(st) { selected = st; renderDetail(); }

  function doSearch() {
    var q = (document.getElementById('stockSearch').value || '').trim();
    if (!q) { var DEF=["00406A", "0050", "1303", "2382", "2723", "5347", "6703", "2308", "5904", "6274"]; renderResults(DEF.map(function(c){return stocks.filter(function(s){return s.code===c;})[0];}).filter(Boolean)); return; }
    renderResults(stocks.filter(function (st) {
      return st.code.indexOf(q) !== -1 || st.name.indexOf(q) !== -1;
    }).slice(0, 30));
  }
  var searchBtn = document.getElementById('stockSearchBtn');
  var searchInput = document.getElementById('stockSearch');
  if (searchBtn) searchBtn.addEventListener('click', doSearch);
  if (searchInput) searchInput.addEventListener('input', doSearch);
  renderResults(stocks);
  renderWatch();
  renderDetail();

  // ---- 官方真實資料（data/latest.json，由 scripts/fetch-official-data.mjs 產生）----
  function fmt(n, digits) {
    if (n === null || n === undefined || isNaN(n)) return '無資料';
    return Number(n).toLocaleString('zh-TW', { minimumFractionDigits: digits || 0, maximumFractionDigits: digits || 0 });
  }
  function yi(n) { return n === null || n === undefined ? '無資料' : fmt(n / 1e8, 1) + ' 億'; }
  function signedYi(n) { return n === null || n === undefined ? '無資料' : (n > 0 ? '+' : '') + fmt(n / 1e8, 1) + ' 億'; }
  function cls(n) { return n > 0 ? 'up' : (n < 0 ? 'down' : 'flat'); }
  function arrow(n) { return n > 0 ? '▲ +' : (n < 0 ? '▼ ' : ''); }
  function clamp(v) { return Math.max(0, Math.min(100, Math.round(v))); }

  function scoreStock(st) {
    var trend = clamp(50 + (st.changePct || 0) * 6);
    var chipNet = (st.foreignNetLots || 0) + (st.trustNetLots || 0) + (st.dealerNetLots || 0);
    var chip = (st.foreignNetLots === null || st.foreignNetLots === undefined) ? 50
      : clamp(50 + Math.sign(chipNet) * Math.min(35, Math.log10(Math.abs(chipNet) + 1) * 9));
    var fund = 50;
    if (st.revenueYoY !== null && st.revenueYoY !== undefined) fund += Math.max(-25, Math.min(25, st.revenueYoY / 4));
    if (st.pe && st.pe > 0) fund += st.pe < 15 ? 10 : (st.pe > 35 ? -10 : 0);
    if (st.yieldPct) fund += Math.min(10, st.yieldPct * 2);
    var risk = clamp(35 + Math.abs(st.changePct || 0) * 7 + (st.pe && st.pe > 35 ? 15 : 0));
    return { trend: trend, chip: chip, fundamental: clamp(fund), risk: risk };
  }

  function applyReal(d) {
    var m = d.market || {};
    var date = m.date || '';
    document.getElementById('tradeDateLabel').textContent = date + '（收盤）';
    document.getElementById('dataStatus').textContent = '官方收盤資料・更新 ' + (d.meta.generatedAt || '').slice(0, 16).replace('T', ' ') + ' UTC';
    document.getElementById('dataBanner').textContent = '資料來源：臺灣證券交易所、證券櫃檯買賣中心、公開資訊觀測站官方收盤資料（' + date + '），非即時行情、非投資建議。期貨與歷史績效仍為示意。';
    var t = m.taiex || {}, tp = m.tpexIndex || {};
    document.getElementById('marketCards').innerHTML =
      '<div class="card"><div class="label">加權指數</div><div class="big">' + fmt(t.close, 2) + '</div><div class="' + cls(t.change) + '">' + arrow(t.change) + fmt(t.change, 2) + '（' + (t.changePct > 0 ? '+' : '') + fmt(t.changePct, 2) + '%）</div></div>' +
      '<div class="card"><div class="label">櫃買指數</div><div class="big">' + fmt(tp.close, 2) + '</div><div class="' + cls(tp.change) + '">' + arrow(tp.change) + fmt(tp.change, 2) + '</div></div>' +
      '<div class="card"><div class="label">上市成交金額</div><div class="big">' + yi(m.listedAmount) + '</div><div class="note">' + date + ' 收盤</div></div>' +
      '<div class="card"><div class="label">上櫃成交金額</div><div class="big">' + yi(m.otcAmount) + '</div><div class="note">' + date + ' 收盤</div></div>';
    document.getElementById('statsGrid').innerHTML =
      '<div class="card"><div class="label">上漲家數</div><div class="mid up">' + fmt(m.advancers) + '</div></div>' +
      '<div class="card"><div class="label">下跌家數</div><div class="mid down">' + fmt(m.decliners) + '</div></div>' +
      '<div class="card"><div class="label">平盤家數</div><div class="mid flat">' + fmt(m.unchanged) + '</div></div>' +
      '<div class="card"><div class="label">漲停／跌停（近似）</div><div class="mid"><span class="up">' + fmt(m.limitUp) + '</span>／<span class="down">' + fmt(m.limitDown) + '</span></div></div>';
    // 法人
    var tw = (d.institutional && d.institutional.twse) || [];
    var find = function (kw) { return tw.find(function (r) { return r.label.indexOf(kw) !== -1; }) || {}; };
    var foreign = find('外資及陸資(不含'), trust = find('投信'), total = find('合計');
    var dealerNet = ((find('自營商(自行').net || 0) + (find('自營商(避險').net || 0));
    var instCard = function (label, net, note) {
      return '<div class="card"><div class="label">' + label + '</div><div class="mid ' + cls(net) + '">' + signedYi(net) + '</div><div class="note">' + (note || date + ' 上市') + '</div></div>';
    };
    document.getElementById('instHome').innerHTML =
      instCard('外資買賣超', foreign.net) + instCard('投信買賣超', trust.net) + instCard('自營商買賣超', dealerNet);
    var tpInst = (d.institutional && d.institutional.tpex) || [];
    var tpTotal = tpInst.find(function (r) { return r.label.indexOf('三大法人合計') !== -1; }) || {};
    document.getElementById('instPageCards').innerHTML =
      '<div class="card"><div class="label">外資（上市）</div><div class="big ' + cls(foreign.net) + '">' + signedYi(foreign.net) + '</div></div>' +
      '<div class="card"><div class="label">投信（上市）</div><div class="big ' + cls(trust.net) + '">' + signedYi(trust.net) + '</div></div>' +
      '<div class="card"><div class="label">自營商（上市）</div><div class="big ' + cls(dealerNet) + '">' + signedYi(dealerNet) + '</div></div>' +
      '<div class="card"><div class="label">三大法人合計（上市）</div><div class="big ' + cls(total.net) + '">' + signedYi(total.net) + '</div></div>' +
      '<div class="card"><div class="label">三大法人合計（上櫃）</div><div class="big ' + cls(tpTotal.net) + '">' + signedYi(tpTotal.net) + '</div></div>' +
      '<div class="card"><div class="label">資料日期</div><div class="big">' + date + '</div><div class="note">收盤後公布</div></div>';
    // 產業
    var ind = (d.industry || []).slice(0, 5);
    var maxAmt = ind.length ? ind[0].amount : 1;
    document.getElementById('industryHome').innerHTML = ind.map(function (g) {
      return '<div class="bar-row"><span>' + g.industry + '</span><div class="track"><div class="fill" style="width:' + Math.round(g.amount / maxAmt * 100) + '%;background:' + (g.changePct >= 0 ? 'var(--red)' : 'var(--green)') + '"></div></div><b class="' + cls(g.changePct) + '">' + (g.changePct > 0 ? '+' : '') + fmt(g.changePct, 2) + '%</b></div>';
    }).join('') + '<div class="note">成交金額前五產業，漲跌幅為金額加權（' + date + '）</div>';
    var sectors = (m.sectorIndices || []);
    var heat = sectors.slice(0, 4).concat(sectors.slice(-4));
    document.getElementById('industryHeat').innerHTML = heat.map(function (x) {
      var c = x.changePct >= 1 ? 'h-up2' : (x.changePct >= 0 ? 'h-up1' : (x.changePct <= -1 ? 'h-dn2' : 'h-dn1'));
      return '<div class="' + c + '">' + x.name + '<small>' + (x.changePct > 0 ? '+' : '') + fmt(x.changePct, 2) + '%</small></div>';
    }).join('');
    var table = document.getElementById('industryTable');
    if (table) {
      table.innerHTML = '<tr><th>產業</th><th>漲跌幅（加權）</th><th>成交金額</th><th>家數</th></tr>' +
        (d.industry || []).map(function (g) {
          return '<tr data-change="' + g.changePct + '" data-amount="' + Math.round(g.amount / 1e8) + '"><td>' + g.industry + '</td><td class="' + cls(g.changePct) + '">' + (g.changePct > 0 ? '+' : '') + fmt(g.changePct, 2) + '%</td><td>' + yi(g.amount) + '</td><td>' + g.count + '</td></tr>';
        }).join('');
    }
    // AI 市場研判（規則式，公開公式）
    var strength = clamp(50 + (t.changePct || 0) * 12 + ((foreign.net || 0) / 1e8) / 12 + ((m.advancers - m.decliners) / 60));
    var dir = strength >= 58 ? '偏多' : (strength <= 42 ? '偏空' : '盤整');
    var riskScore = clamp(30 + Math.abs(t.changePct || 0) * 25 + (m.limitDown > 20 ? 20 : 0));
    var riskLabel = riskScore >= 65 ? '高度風險' : (riskScore >= 45 ? '中度風險' : '相對穩定');
    document.getElementById('aiDirection').textContent = dir;
    if (t.close) document.getElementById('aiRange').textContent = fmt(t.close * 0.992) + '–' + fmt(t.close * 1.008);
    document.getElementById('aiStrengthNote').textContent = '偏空 ←→ 偏多；多空強度 ' + strength + '（依加權漲跌、外資買賣超、漲跌家數計算，' + date + '）';
    document.getElementById('aiFlow').textContent = (foreign.net >= 0 ? '外資買超 ' : '外資賣超 ') + yi(Math.abs(foreign.net || 0));
    document.getElementById('aiRotation').textContent = ind.slice(0, 2).map(function (g) { return g.industry; }).join('／');
    document.getElementById('aiRisk').textContent = riskLabel;
    var alertHtml = '<b class="gold">● ' + riskLabel + '（規則式研判）</b><div class="note">數據依據：加權指數 ' + (t.changePct > 0 ? '+' : '') + fmt(t.changePct, 2) + '%、外資' + signedYi(foreign.net) + '、上漲 ' + fmt(m.advancers) + '／下跌 ' + fmt(m.decliners) + ' 家<br>日期：' + date + '<br>說明：公開規則計算，非預測保證、非投資建議。</div>';
    document.getElementById('aiAlert').innerHTML = alertHtml;
    document.getElementById('homeAlert').innerHTML = alertHtml;
    // 個股真實資料
    var real = (d.stocks || []).map(function (st) {
      var o = Object.assign({}, st);
      o.price = st.close;
      o.industry = (st.industry || '未分類') + '・' + st.market;
      o.volume = st.volumeLots !== null && st.volumeLots !== undefined ? fmt(st.volumeLots) + ' 張' : '無資料';
      o.foreign = st.foreignNetLots !== null && st.foreignNetLots !== undefined ? fmt(st.foreignNetLots) + ' 張' : '無資料';
      o.trust = st.trustNetLots !== null && st.trustNetLots !== undefined ? fmt(st.trustNetLots) + ' 張' : '無資料';
      o.margin = st.marginBalance !== null && st.marginBalance !== undefined ? '融資 ' + fmt(st.marginBalance) + '／融券 ' + fmt(st.shortBalance) + ' 張' : '無資料';
      o.revenueYoYText = st.revenueYoY !== null && st.revenueYoY !== undefined ? (st.revenueYoY > 0 ? '+' : '') + fmt(st.revenueYoY, 1) + '%' : '無資料';
      o.eps = st.yieldPct !== null && st.yieldPct !== undefined ? '殖利率 ' + fmt(st.yieldPct, 2) + '%' : '無資料';
      o.peText = st.pe !== null && st.pe !== undefined ? fmt(st.pe, 2) : '無資料';
      o.scores = scoreStock(st);
      o.ai = '規則式評分依據（' + (st.date || date) + ' 收盤）：漲跌幅 ' + (st.changePct > 0 ? '+' : '') + fmt(st.changePct, 2) + '%、法人淨買賣 ' + fmt((st.foreignNetLots || 0) + (st.trustNetLots || 0) + (st.dealerNetLots || 0)) + ' 張、月營收年增 ' + o.revenueYoYText + '、本益比 ' + o.peText + '。';
      return o;
    });
    if (real.length) {
      stocks.length = 0;
      real.forEach(function (st) { stocks.push(st); });
      selected = stocks.find(function (st) { return st.code === '2382'; }) || stocks[0];
      document.getElementById('stockDateNote').textContent = '官方收盤資料 ' + date + '・共 ' + fmt(real.length) + ' 檔';
      doSearch(); renderWatch(); renderDetail();
    }
  }

  window.__stocks = stocks;
  var availableDates = [];
  function loadData(date, keepNote) {
    var url = date ? 'data/history/' + date + '.json' : 'data/latest.json';
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      applyReal(d);
      var dp = document.getElementById('datePick');
      var sel = document.getElementById('dateAvailable');
      if (dp && d.market && d.market.date) dp.value = d.market.date;
      if (sel && d.market && d.market.date) sel.value = d.market.date;
      var note = document.getElementById('dateNote');
      if (note && !keepNote) note.textContent = '';
    });
  }
  fetch('data/index.json').then(function (r) { return r.ok ? r.json() : { dates: [] }; })
    .then(function (idx) {
      availableDates = idx.dates || [];
      var sel = document.getElementById('dateAvailable');
      if (sel) {
        sel.innerHTML = availableDates.slice().reverse().map(function (d) {
          return '<option value="' + d + '">' + d + '</option>';
        }).join('');
        sel.addEventListener('change', function () { if (sel.value) loadData(sel.value); });
      }
      var dp = document.getElementById('datePick');
      if (dp) dp.addEventListener('change', function () {
        if (!dp.value) return;
        if (availableDates.indexOf(dp.value) !== -1) { loadData(dp.value); return; }
        var note = document.getElementById('dateNote');
        var nearest = availableDates.length ? availableDates[availableDates.length - 1] : '';
        if (note) note.textContent = '無 ' + dp.value + ' 資料（假日或尚未累積），目前顯示最近交易日 ' + nearest + '；可用日期見下拉清單。';
        if (nearest) { dp.value = nearest; loadData(nearest, true); }
      });
    }).catch(function () {})
    .then(function () { return loadData(null); })
    .catch(function () {
      document.getElementById('dataStatus').textContent = '官方資料載入失敗，顯示示意資料';
      document.getElementById('dataBanner').textContent = '⚠ 官方資料載入失敗，以下為示意資料，非即時行情、非投資建議。';
    });

})();
