-- The ActivityType enum (Activity model - the in-app notification center's
-- backing table) had no values for moderation notices, so a banned/suspended/
-- content-removal notification could never be written. Adds exactly the three
-- named in the integration checklist; ACCOUNT_BANNED is intentionally omitted
-- since a banned user is logged out and can't see an in-app notice anyway.
ALTER TYPE "ActivityType" ADD VALUE 'CONTENT_REMOVED';
ALTER TYPE "ActivityType" ADD VALUE 'ACCOUNT_SUSPENDED';
ALTER TYPE "ActivityType" ADD VALUE 'WARNING';
