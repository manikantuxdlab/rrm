-- ==============================================================================
-- RRM Toolbox Schedule & Foreman Preferred Day Migration
-- Adds per-foreman preferred day for "Today's Tasks" and unlocks Friday-only lock
-- ==============================================================================

-- 1. Allow foremen to store their preferred Toolbox Talk day (NULL = use default)
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS toolbox_preferred_day TEXT DEFAULT NULL;

-- 2. Update existing global-toolbox-schedule row (if present) to unlock any-day attendance
UPDATE public.jobsites
SET
    company_name = 'All Contractors',
    emergency_hospital = COALESCE(emergency_hospital, '{}'::jsonb)
        || jsonb_build_object(
            'enforceDayOfWeek', false,
            'allowForemanDayOverride', true
        ),
    updated_at = timezone('utc'::text, now())
WHERE id = 'global-toolbox-schedule';
