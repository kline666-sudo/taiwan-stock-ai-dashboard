// 導覽與互動：底部導覽切換六大模組、hash 路由、趨勢區間、日期標籤、產業排序、歷史篩選。
(function () {
  var pages = ['overview', 'institutional', 'futures', 'industry', 'ai', 'history', 'stock'];

  function showPage(name, pushHash) {
    if (pages.indexOf(name) === -1) name = 'overview';
    document.querySelectorAll('nav button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.page === name);
    });
    document.querySelectorAll('.page').forEach(function (p) {
      p.classList.toggle('active', p.id === 'page-' + name);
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

  var datePick = document.getElementById('datePick');
  var dateLabel = document.getElementById('tradeDateLabel');
  if (datePick && dateLabel) {
    datePick.addEventListener('change', function () {
      dateLabel.textContent = datePick.value ? datePick.value + '（示意，未串接該日資料）' : '示意日期';
    });
  }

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

  function stockItem(st, actionLabel, onAction) {
    var b = document.createElement('button');
    b.className = 'stock-item';
    b.innerHTML = '<span><b>' + st.code + ' ' + st.name + '</b><small>' + st.industry + '・示意</small></span>' +
      '<span class="' + pctClass(st.changePct) + '">' + st.price + '<small>' + pctText(st.changePct) + '</small></span>' +
      '<span class="gold">' + actionLabel + '</span>';
    b.addEventListener('click', function (ev) { onAction(st, ev); });
    return b;
  }

  function renderResults(list) {
    var box = document.getElementById('stockResults');
    if (!box) return;
    box.innerHTML = '';
    if (!list.length) { box.innerHTML = '<div class="note">找不到符合的示意個股，請換股號或名稱。</div>'; return; }
    list.forEach(function (st) {
      box.appendChild(stockItem(st, '查看', function () { selectStock(st); }));
    });
  }

  function renderWatch() {
    var box = document.getElementById('watchlist');
    if (!box) return;
    box.innerHTML = '';
    var list = stocks.filter(function (st) { return watch.indexOf(st.code) !== -1; });
    if (!list.length) { box.innerHTML = '<div class="note">尚未加入自選股。在個股資料按「加入自選」。</div>'; return; }
    list.forEach(function (st) {
      box.appendChild(stockItem(st, '移除', function (s2, ev) {
        // 點整列查看；長按概念改以移除鈕文字區分：點擊右側文字區移除
        if (ev.target && ev.target.textContent === '移除') {
          watch = watch.filter(function (c) { return c !== s2.code; });
          saveWatch(); renderWatch(); renderDetail();
        } else { selectStock(s2); }
      }));
    });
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
      '<div class="label">' + st.code + '・' + st.industry + '（示意）</div>' +
      '<div class="big">' + st.name + ' ' + st.price + ' <span class="' + pctClass(st.changePct) + '" style="font-size:20px">' + pctText(st.changePct) + '</span></div>' +
      '<div class="grid3">' +
      '<div><div class="label">成交量</div><div class="mid">' + st.volume + '</div></div>' +
      '<div><div class="label">外資／投信</div><div class="mid">' + st.foreign + '／' + st.trust + '</div></div>' +
      '<div><div class="label">融資融券</div><div class="mid">' + st.margin + '</div></div>' +
      '<div><div class="label">月營收年增</div><div class="mid">' + st.revenueYoY + '</div></div>' +
      '<div><div class="label">EPS</div><div class="mid">' + st.eps + '</div></div>' +
      '<div><div class="label">本益比</div><div class="mid">' + st.pe + '</div></div></div>' +
      '<div class="btns"><button class="seg' + (inWatch ? ' on' : '') + '" id="toggleWatch">' + (inWatch ? '已在自選（點按移除）' : '加入自選') + '</button></div>' +
      '<a class="link-btn" target="_blank" rel="noopener" href="https://goodinfo.tw/tw/StockDetail.asp?STOCK_ID=' + st.code + '">Goodinfo 個股頁（外部連結）</a>' +
      '<a class="link-btn" target="_blank" rel="noopener" href="https://www.wantgoo.com/">WantGoo 玩股網（外部連結）</a>';
    var btn = document.getElementById('toggleWatch');
    if (btn) btn.addEventListener('click', function () {
      if (watch.indexOf(st.code) !== -1) watch = watch.filter(function (c) { return c !== st.code; });
      else watch.push(st.code);
      saveWatch(); renderWatch(); renderDetail();
    });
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
    if (!q) { renderResults(stocks); return; }
    renderResults(stocks.filter(function (st) {
      return st.code.indexOf(q) !== -1 || st.name.indexOf(q) !== -1;
    }));
  }
  var searchBtn = document.getElementById('stockSearchBtn');
  var searchInput = document.getElementById('stockSearch');
  if (searchBtn) searchBtn.addEventListener('click', doSearch);
  if (searchInput) searchInput.addEventListener('input', doSearch);
  renderResults(stocks);
  renderWatch();
  renderDetail();

})();
