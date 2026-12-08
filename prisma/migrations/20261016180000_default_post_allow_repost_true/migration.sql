-- New posts allow reposts by default. Existing rows keep their current value.
ALTER TABLE "Post" ALTER COLUMN "allowRepost" SET DEFAULT true;
