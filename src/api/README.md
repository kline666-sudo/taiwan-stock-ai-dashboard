# 資料來源 Adapter（後續階段）

每個來源一個 adapter（證交所、櫃買中心、期交所、國際指數），統一輸出：
`{ tradeDate, updatedAt, dataStatus: realtime|delayed|close|after_hours, source, values }`

規則：優先官方 API／合法授權；不繞過登入或付費牆；缺漏回傳 null 並標示，不編造；金鑰讀後端環境變數（見 `.env.example`），不寫入前端或公開 repo。
