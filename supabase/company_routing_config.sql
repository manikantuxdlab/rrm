-- Persist per-workflow notification routing recipients on public.companies
ALTER TABLE public.companies
    ADD COLUMN IF NOT EXISTS routing_config jsonb DEFAULT '{}'::jsonb;
