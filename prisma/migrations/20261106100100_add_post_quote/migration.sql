-- Quotes: standalone posts that embed another post (see Post.isQuote in schema.prisma).
ALTER TABLE "Post" ADD COLUMN "isQuote" BOOLEAN NOT NULL DEFAULT false,
                   ADD COLUMN "quoteOfId" INTEGER;

ALTER TABLE "Post" ADD CONSTRAINT "Post_quoteOfId_fkey"
  FOREIGN KEY ("quoteOfId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: existing reposts that carry a caption or media are quotes, not plain reposts.
-- The Activity update must run BEFORE the Post update, because the Post update clears
-- "repostOfId", which is what identifies these rows.
UPDATE "Activity" a SET "type" = 'POST_QUOTE'
WHERE a."type" = 'POST_REPOST'
  AND a."sourceId" IN (
    SELECT p."id" FROM "Post" p
    WHERE p."repostOfId" IS NOT NULL
      AND ((p."content" IS NOT NULL AND btrim(p."content") <> '')
           OR EXISTS (SELECT 1 FROM "VisualMedia" vm WHERE vm."postId" = p."id"))
  );

UPDATE "Post" p SET "isQuote" = true, "quoteOfId" = p."repostOfId", "repostOfId" = NULL
WHERE p."repostOfId" IS NOT NULL
  AND ((p."content" IS NOT NULL AND btrim(p."content") <> '')
       OR EXISTS (SELECT 1 FROM "VisualMedia" vm WHERE vm."postId" = p."id"));
