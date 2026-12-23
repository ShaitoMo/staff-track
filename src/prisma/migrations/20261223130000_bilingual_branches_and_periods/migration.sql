-- Arabic side of branch and shift period names. Nullable: existing rows show the word library's translation or the original.
-- AlterTable
ALTER TABLE "branches" ADD COLUMN "name_ar" VARCHAR;

-- AlterTable
ALTER TABLE "shift_periods" ADD COLUMN "name_ar" VARCHAR;
