// 導覽與互動：底部導覽切換六大模組、hash 路由、趨勢區間、日期標籤、產業排序、歷史篩選。
(function () {
  var pages = ['overview', 'institutional', 'futures', 'industry', 'ai', 'history'];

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
})();
