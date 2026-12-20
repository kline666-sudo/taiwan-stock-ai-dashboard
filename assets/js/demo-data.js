// 第一階段示意資料。正式串接後改由後端 API 提供，欄位需含資料日期、更新時間與資料狀態（即時/延遲/收盤/盤後）。
window.DEMO_DATA = {
  isDemo: true,
  notice: '示意資料，尚未串接真實行情',
  trends: {
    day: { points: '0,170 80,150 160,158 240,120 320,128 400,92 480,98 560,62 640,48', note: '當日示意走勢' },
    d5: { points: '0,185 100,160 200,170 300,130 400,118 500,88 640,58', note: '近5日示意走勢' },
    d20: { points: '0,195 80,178 160,185 240,150 320,158 400,118 480,125 560,82 640,55', note: '近20日示意走勢' }
  },
  // 個股示意資料（非真實行情）：正式版改由官方來源 API 提供
  stocks: [
    { code:'2382', name:'廣達', industry:'電腦及週邊設備業', price:281, changePct:2.18, volume:'43,812 張',
      foreign:'示意', trust:'示意', margin:'示意', revenueYoY:'示意', eps:'示意', pe:'示意',
      scores:{ trend:72, chip:64, fundamental:78, risk:42 },
      ai:'示意分析：趨勢與基本面評分偏高，籌碼中性，風險中低；正式版將列出數據依據與日期。' },
    { code:'2330', name:'台積電', industry:'半導體業', price:1088, changePct:1.28, volume:'28,888 張',
      foreign:'示意', trust:'示意', margin:'示意', revenueYoY:'示意', eps:'示意', pe:'示意',
      scores:{ trend:80, chip:70, fundamental:88, risk:35 },
      ai:'示意分析：基本面評分高，趨勢偏強；正式版將列出數據依據與日期。' },
    { code:'2317', name:'鴻海', industry:'其他電子業', price:188, changePct:-0.53, volume:'38,888 張',
      foreign:'示意', trust:'示意', margin:'示意', revenueYoY:'示意', eps:'示意', pe:'示意',
      scores:{ trend:55, chip:52, fundamental:66, risk:48 },
      ai:'示意分析：趨勢中性，等待量能確認；正式版將列出數據依據與日期。' },
    { code:'2454', name:'聯發科', industry:'半導體業', price:1388, changePct:0.88, volume:'8,888 張',
      foreign:'示意', trust:'示意', margin:'示意', revenueYoY:'示意', eps:'示意', pe:'示意',
      scores:{ trend:68, chip:61, fundamental:82, risk:40 },
      ai:'示意分析：基本面穩健，籌碼略偏多；正式版將列出數據依據與日期。' },
    { code:'2603', name:'長榮', industry:'航運業', price:188, changePct:-1.58, volume:'18,888 張',
      foreign:'示意', trust:'示意', margin:'示意', revenueYoY:'示意', eps:'示意', pe:'示意',
      scores:{ trend:44, chip:46, fundamental:58, risk:62 },
      ai:'示意分析：波動與風險評分偏高，趨勢偏弱；正式版將列出數據依據與日期。' }
  ]
};
