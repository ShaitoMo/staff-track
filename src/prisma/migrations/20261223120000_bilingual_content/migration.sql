-- Arabic side of names and texts people type. Nullable: existing rows show the word library's translation or the original.
-- AlterTable
ALTER TABLE "roles" ADD COLUMN "name_ar" VARCHAR;

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN "title_ar" VARCHAR,
ADD COLUMN "description_ar" TEXT;

-- AlterTable
ALTER TABLE "section_types" ADD COLUMN "name_ar" VARCHAR(128);

-- AlterTable
ALTER TABLE "guide_folders" ADD COLUMN "name_ar" VARCHAR(200);

-- AlterTable
ALTER TABLE "guide_images" ADD COLUMN "title_ar" VARCHAR(200);
