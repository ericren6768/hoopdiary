ALTER TABLE public.shots
ADD COLUMN IF NOT EXISTS recorded_at TIMESTAMPTZ;

UPDATE public.shots
SET recorded_at = to_timestamp(ts / 1000.0)
WHERE recorded_at IS NULL
  AND ts IS NOT NULL
  AND ts BETWEEN 946684800000 AND 4102444800000;

CREATE INDEX IF NOT EXISTS idx_shots_recorded_at
ON public.shots(user_id, recorded_at);
