-- ==============================================================================
-- RRM Toolbox Talks Migration & Row Level Security (RLS) Setup
-- Table: public.toolbox_topics
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.toolbox_topics (
    id TEXT PRIMARY KEY,
    number INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',
    language TEXT NOT NULL DEFAULT 'en',
    title_en TEXT NOT NULL,
    title_es TEXT DEFAULT '',
    trade TEXT NOT NULL DEFAULT 'General Contractor',
    osha_standard TEXT DEFAULT '',
    duration_minutes INTEGER NOT NULL DEFAULT 15,
    key_hazards JSONB NOT NULL DEFAULT '[]'::jsonb,
    discussion_points JSONB NOT NULL DEFAULT '[]'::jsonb,
    recommended_action_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    sections JSONB NOT NULL DEFAULT '[]'::jsonb,
    assigned_companies JSONB NOT NULL DEFAULT '[]'::jsonb,
    last_covered TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Safe additive columns if table already exists in Supabase
ALTER TABLE public.toolbox_topics
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
    ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'en',
    ADD COLUMN IF NOT EXISTS trade TEXT NOT NULL DEFAULT 'General Contractor',
    ADD COLUMN IF NOT EXISTS osha_standard TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 15,
    ADD COLUMN IF NOT EXISTS key_hazards JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS discussion_points JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS recommended_action_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS sections JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS assigned_companies JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS last_covered TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());

-- Performance indexes for 525+ multi-trade topics & company assignment filtering
CREATE INDEX IF NOT EXISTS idx_toolbox_topics_trade ON public.toolbox_topics(trade);
CREATE INDEX IF NOT EXISTS idx_toolbox_topics_status ON public.toolbox_topics(status);
CREATE INDEX IF NOT EXISTS idx_toolbox_topics_number ON public.toolbox_topics(number);
CREATE INDEX IF NOT EXISTS idx_toolbox_topics_assigned_companies
    ON public.toolbox_topics USING GIN (assigned_companies);

-- Enable RLS
ALTER TABLE public.toolbox_topics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read toolbox_topics" ON public.toolbox_topics;
DROP POLICY IF EXISTS "Allow public insert toolbox_topics" ON public.toolbox_topics;
DROP POLICY IF EXISTS "Allow public update toolbox_topics" ON public.toolbox_topics;
DROP POLICY IF EXISTS "Allow public delete toolbox_topics" ON public.toolbox_topics;

CREATE POLICY "Allow public read toolbox_topics"
ON public.toolbox_topics FOR SELECT
TO anon, authenticated
USING (true);

CREATE POLICY "Allow public insert toolbox_topics"
ON public.toolbox_topics FOR INSERT
TO anon, authenticated
WITH CHECK (true);

CREATE POLICY "Allow public update toolbox_topics"
ON public.toolbox_topics FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

CREATE POLICY "Allow public delete toolbox_topics"
ON public.toolbox_topics FOR DELETE
TO anon, authenticated
USING (true);
