// 圖表呈現層：目前繪製示意趨勢；後續可替換為 ECharts / TradingView Lightweight Charts，資料介面保持不變。
window.StockCharts = {
  setTrend: function (key) {
    var data = window.DEMO_DATA.trends[key];
    if (!data) return;
    var line = document.getElementById('trendLine');
    var area = document.getElementById('trendArea');
    var note = document.getElementById('trendNote');
    if (!line || !area || !note) return;
    line.setAttribute('points', data.points);
    area.setAttribute('points', data.points + ' 640,220 0,220');
    note.textContent = data.note;
  }
};
