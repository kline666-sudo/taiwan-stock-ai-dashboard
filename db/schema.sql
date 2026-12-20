-- 台灣股市 AI 智慧分析系統：資料庫結構草案（PostgreSQL / Supabase）
-- 整體市場與個股資料（2026-12-20 新增個股模組）。AI 預測 append-only，不得事後修改。

create table if not exists market_daily (
  trade_date date primary key,
  taiex numeric, taiex_change numeric, taiex_change_pct numeric,
  tpex numeric, tpex_change_pct numeric,
  listed_amount numeric, otc_amount numeric,
  advancers int, decliners int, unchanged int, limit_up int, limit_down int,
  source text not null, data_status text not null, -- realtime/delayed/close/after_hours
  updated_at timestamptz not null default now()
);

create table if not exists institutional_daily (
  trade_date date primary key,
  foreign_net numeric, trust_net numeric, dealer_net numeric, total_net numeric,
  source text not null, updated_at timestamptz not null default now()
);

create table if not exists futures_daily (
  trade_date date primary key,
  foreign_net_oi int, foreign_oi int, trust_net_oi int, dealer_net_oi int,
  basis numeric, put_call_ratio numeric,
  max_oi_call_strike numeric, max_oi_put_strike numeric,
  divergence boolean, divergence_reason text,
  source text not null, updated_at timestamptz not null default now()
);

create table if not exists industry_daily (
  trade_date date not null,
  industry text not null, -- 半導體/AI伺服器/PCB/記憶體/散熱/電子零組件/金融/傳統產業
  change_pct numeric, amount numeric, amount_change_pct numeric,
  change_5d_pct numeric, change_20d_pct numeric,
  source text not null, updated_at timestamptz not null default now(),
  primary key (trade_date, industry)
);

create table if not exists ai_predictions (
  id bigint generated always as identity primary key,
  predicted_for date not null,
  created_at timestamptz not null default now(),
  direction text not null, -- bullish/bearish/neutral
  range_low numeric, range_high numeric,
  strength int, risk_level text, -- red/orange/yellow/green
  rationale text, data_basis jsonb
  -- 禁止 update/delete：以資料庫權限或 trigger 強制 append-only
);

create table if not exists risk_alerts (
  id bigint generated always as identity primary key,
  alert_date date not null,
  level text not null, -- red/orange/yellow/green
  trigger_reason text not null,
  data_basis text not null,
  ai_explanation text not null,
  created_at timestamptz not null default now()
);

create table if not exists stock_daily (
  trade_date date not null,
  stock_code text not null,
  stock_name text, industry text,
  close numeric, change_pct numeric, volume_lots bigint,
  foreign_net bigint, trust_net bigint, dealer_net bigint,
  margin_balance bigint, short_balance bigint,
  source text not null, updated_at timestamptz not null default now(),
  primary key (trade_date, stock_code)
);

create table if not exists stock_ai_analysis (
  id bigint generated always as identity primary key,
  stock_code text not null,
  analysis_date date not null,
  trend_score int, chip_score int, fundamental_score int, risk_score int,
  summary text, data_basis jsonb,
  created_at timestamptz not null default now()
);
