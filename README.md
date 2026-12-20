# 台灣股市 AI 智慧分析系統

整體台灣股票市場分析儀表板：大盤行情、三大法人、台指期與選擇權籌碼、產業資金輪動、AI 市場預測與風險警示、歷史紀錄與預測績效。
含個股查詢、自選清單與 AI 個股分析（2026-12-20 規格變更）；不提供買賣訊號或交易建議。

## 第一階段（目前狀態）
- 深藍色金融儀表板，iPhone 手機優先，支援平板與桌機（RWD）
- 首頁（大盤總覽）＋七大功能模組頁面（含個股查詢），底部固定導覽可實際切換（hash 路由）
- 互動：趨勢當日／近5日／近20日切換、日期選擇標籤、產業依漲跌幅／成交金額排序、歷史紀錄命中篩選
- 個股查詢、自選清單、AI 個股分析（示意資料，WantGoo／Goodinfo 外部連結）
- 全部使用清楚標示的**示意資料，尚未串接真實行情**，非投資建議
- 保留 API（`src/api/`）、AI（`src/ai/`）、資料庫（`db/schema.sql`）擴充架構

## 本機執行
```bash
npm start          # http://localhost:8080
npm run fetch-data   # 抓取官方收盤資料至 data/latest.json
npm test           # 煙霧測試
npm run build:preview  # 產生單檔預覽 dist/preview.html
```

## 文件
- 需求規格：`docs/spec.md`
- 開發流程：`docs/plan.md`
- 資料串接計畫：`docs/data-plan.md`

## 線上預覽
https://kline666-sudo.github.io/taiwan-stock-ai-dashboard/（GitHub Pages，main 分支）

## 尚未完成
真實資料串接、後端排程、資料庫上線、AI 分析實作（見 `docs/data-plan.md`）。
API 金鑰只放後端環境變數（`.env.example`），不寫入公開程式碼。
