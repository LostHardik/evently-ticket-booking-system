ALTER TABLE "Event" ADD COLUMN "coverImage" TEXT;

-- Preserve the assigned photos on existing demo samples only.
UPDATE "Event" AS event
SET "coverImage" = '/events/' || sample.photo || '.webp'
FROM (VALUES
  ('NEON', 'Neon Nights Music Festival', 'concert'),
  ('TECH', 'India Tech Summit', 'conference'),
  ('LAUGH', 'Stand-Up Saturday', 'comedy'),
  ('CUP', 'City Cricket Championship', 'cricket'),
  ('PLAY', 'The Midnight Play', 'theatre'),
  ('LENS', 'Creative Photography Workshop', 'workshop'),
  ('WAVE', 'Electronic Music Carnival', 'festival'),
  ('TASTE', 'Hyderabad Food Festival', 'food'),
  ('JAZZ', 'Riverside Jazz', 'jazz')
) AS sample(code, name, photo)
WHERE current_schema() = 'evently_demo'
  AND event."eventCode" = sample.code AND event.name = sample.name;
