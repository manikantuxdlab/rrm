-- ==============================================================================
-- RRM V4 Jobsite Safety Checklists Migration & RLS Setup
-- Supports:
--   1. Trade-organized One-Time Setup & Daily Jobsite Checks (20 V4 Trades)
--   2. Per-jobsite multi-trade assignment & Active Today / Operations toggles
--   3. Persistent One-Time Setup completion, Condition-Change Revisits, & Renewals
-- ==============================================================================

-- 1. Master Trade Checklist Templates & Optional Jobsite Overrides
CREATE TABLE IF NOT EXISTS public.checklist_templates (
    id TEXT PRIMARY KEY,
    trade TEXT NOT NULL,
    checklist_phase TEXT NOT NULL DEFAULT 'daily_check',
    section_title TEXT NOT NULL DEFAULT '',
    trigger_type TEXT NOT NULL DEFAULT 'daily_active',
    trigger_key TEXT DEFAULT '',
    renewal_interval_days INTEGER,
    renewal_rule_note TEXT DEFAULT '',
    revisit_on_change BOOLEAN NOT NULL DEFAULT true,
    category TEXT NOT NULL DEFAULT 'housekeeping',
    label_en TEXT NOT NULL,
    label_es TEXT NOT NULL DEFAULT '',
    osha_ref TEXT DEFAULT '1926 Standard',
    jobsite_id TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_checklist_templates_trade
    ON public.checklist_templates(trade);
CREATE INDEX IF NOT EXISTS idx_checklist_templates_phase
    ON public.checklist_templates(checklist_phase);
CREATE INDEX IF NOT EXISTS idx_checklist_templates_jobsite
    ON public.checklist_templates(jobsite_id);

-- 2. Per-Jobsite Multi-Trade Assignments & Daily Active Status
CREATE TABLE IF NOT EXISTS public.jobsite_trades (
    id TEXT PRIMARY KEY,
    jobsite_id TEXT NOT NULL,
    trade TEXT NOT NULL,
    work_status TEXT NOT NULL DEFAULT 'pending_setup',
    is_active_today BOOLEAN NOT NULL DEFAULT false,
    active_operations JSONB NOT NULL DEFAULT '[]'::jsonb,
    started_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_jobsite_trades_site_trade UNIQUE (jobsite_id, trade)
);

CREATE INDEX IF NOT EXISTS idx_jobsite_trades_jobsite
    ON public.jobsite_trades(jobsite_id);
CREATE INDEX IF NOT EXISTS idx_jobsite_trades_active_today
    ON public.jobsite_trades(jobsite_id, is_active_today);

-- 3. Persistent One-Time Setup Completion, Revisit & Renewal States
CREATE TABLE IF NOT EXISTS public.jobsite_setup_item_states (
    id TEXT PRIMARY KEY,
    jobsite_id TEXT NOT NULL,
    trade TEXT NOT NULL,
    template_item_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    completed_at TIMESTAMPTZ,
    completed_by TEXT,
    next_due_at TIMESTAMPTZ,
    reopen_reason TEXT,
    reopen_notes TEXT,
    reopened_at TIMESTAMPTZ,
    reopened_by TEXT,
    history JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_jobsite_setup_state_site_item UNIQUE (jobsite_id, template_item_id)
);

CREATE INDEX IF NOT EXISTS idx_jobsite_setup_states_jobsite
    ON public.jobsite_setup_item_states(jobsite_id);
CREATE INDEX IF NOT EXISTS idx_jobsite_setup_states_status
    ON public.jobsite_setup_item_states(jobsite_id, status);

-- 4. Additive multi-trade array on jobsites (keeps legacy trade TEXT intact)
ALTER TABLE public.jobsites
    ADD COLUMN IF NOT EXISTS assigned_trades JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Enable Row Level Security (matching existing RRM tables)
ALTER TABLE public.checklist_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobsite_trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobsite_setup_item_states ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read checklist_templates" ON public.checklist_templates;
DROP POLICY IF EXISTS "Allow public write checklist_templates" ON public.checklist_templates;
CREATE POLICY "Allow public read checklist_templates"
    ON public.checklist_templates FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow public write checklist_templates"
    ON public.checklist_templates FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read jobsite_trades" ON public.jobsite_trades;
DROP POLICY IF EXISTS "Allow public write jobsite_trades" ON public.jobsite_trades;
CREATE POLICY "Allow public read jobsite_trades"
    ON public.jobsite_trades FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow public write jobsite_trades"
    ON public.jobsite_trades FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read jobsite_setup_item_states" ON public.jobsite_setup_item_states;
DROP POLICY IF EXISTS "Allow public write jobsite_setup_item_states" ON public.jobsite_setup_item_states;
CREATE POLICY "Allow public read jobsite_setup_item_states"
    ON public.jobsite_setup_item_states FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow public write jobsite_setup_item_states"
    ON public.jobsite_setup_item_states FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
