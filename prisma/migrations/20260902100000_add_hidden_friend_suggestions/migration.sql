CREATE TABLE "HiddenFriendSuggestion" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "hiddenUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HiddenFriendSuggestion_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "HiddenFriendSuggestion_not_self" CHECK ("userId" <> "hiddenUserId")
);

CREATE UNIQUE INDEX "HiddenFriendSuggestion_userId_hiddenUserId_key" ON "HiddenFriendSuggestion"("userId", "hiddenUserId");
CREATE INDEX "HiddenFriendSuggestion_userId_idx" ON "HiddenFriendSuggestion"("userId");

ALTER TABLE "HiddenFriendSuggestion"
ADD CONSTRAINT "HiddenFriendSuggestion_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "HiddenFriendSuggestion"
ADD CONSTRAINT "HiddenFriendSuggestion_hiddenUserId_fkey"
FOREIGN KEY ("hiddenUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
