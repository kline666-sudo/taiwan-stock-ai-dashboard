// 自選股深度體檢：讀 data/watchlist-audit.json ＋ localStorage 自選（LOCAL ONLY）
(function(){
  function localCodes(){try{return JSON.parse(localStorage.getItem('watchlist')||'[]')}catch(e){return[]}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  fetch('data/watchlist-audit.json').then(function(r){return r.json()}).then(function(d){
    var items=d.items||[];var known={};items.forEach(function(i){known[i.symbol]=1});
    localCodes().forEach(function(c){if(!known[c])items.push({symbol:c,name:'',sourceStatus:'missing',localOnly:true,dividend:{},growth:{},theme:{category:'待確認',evidenceLevel:'unverified'}})});
    var s=d.summary||{};
    document.getElementById('waSummary').innerHTML=
      [['高息 ≥5%',s.highYieldCount||0],['低息 <2%',s.lowYieldCount||0],['資料過期',s.staleCount||0],['缺資料',s.missingCount||0]]
      .map(function(x){return '<div class="card"><div class="label">'+x[0]+'</div><div class="big">'+x[1]+'</div></div>'}).join('');
    document.getElementById('waList').innerHTML=items.length?items.map(function(i){
      var y=i.dividend&&i.dividend.yieldPct;var cls=y==null?'':(y>=5?' wa-high':(y<2?' wa-low':''));
      var warn=y!=null&&y>=5?'<div class="note">高息：留意一次性處分或股價下跌</div>':(y!=null&&y<2?'<div class="note">低殖利率警示</div>':'');
      return '<div class="wa-card'+cls+'"><span class="wa-code">'+esc(i.symbol)+'</span> '+esc(i.name)+
      (i.localOnly?' <span class="chip">LOCAL ONLY</span>':'')+' <span class="chip">'+esc(i.sourceStatus||'missing')+'</span>'+
      '<div>殖利率：'+(y==null?'—':y+'%（'+esc(i.dividend.basis||'')+'）')+'</div>'+
      '<div>營收 YoY：'+(i.growth&&i.growth.revYoY!=null?i.growth.revYoY+'%':'—')+'　EPS YoY：'+(i.growth&&i.growth.epsYoY!=null?i.growth.epsYoY+'%':'—')+'</div>'+
      '<div>題材：'+esc(i.theme&&i.theme.category||'待確認')+'（'+esc(i.theme&&i.theme.evidenceLevel||'unverified')+'）</div>'+warn+'</div>';
    }).join(''):'<div class="note">尚無自選股。先在個股頁加入，或編輯 data/watchlist.json。</div>';
  }).catch(function(){document.getElementById('waList').innerHTML='<div class="note">體檢資料尚未產出（data/watchlist-audit.json）。</div>'});
})();
