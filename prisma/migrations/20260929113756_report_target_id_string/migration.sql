-- Report.targetId was INTEGER, but not every reportable target has a numeric
-- id: User.id is a String cuid. This made it impossible to insert a Report row
-- for targetType = USER (needed to report a user from their profile). Every
-- other target type (Video/Post/Comment/Channel/MarketplaceListing) already
-- has an Int id, so this is a widening cast — existing rows keep their value,
-- just as text.
-- AlterTable
ALTER TABLE "Report" ALTER COLUMN "targetId" TYPE TEXT USING "targetId"::TEXT;
