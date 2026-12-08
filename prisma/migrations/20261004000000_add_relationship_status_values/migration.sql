-- The profile form offers Divorced, Father and Mother, but the enum had no
-- values for them, so those choices were silently saved as NULL.

-- AlterEnum
ALTER TYPE "RelationshipStatus" ADD VALUE 'DIVORCED';
ALTER TYPE "RelationshipStatus" ADD VALUE 'FATHER';
ALTER TYPE "RelationshipStatus" ADD VALUE 'MOTHER';
