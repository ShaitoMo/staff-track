-- AlterTable: nullable first, so existing rows can be filled in
ALTER TABLE "shifts" ADD COLUMN "role_id" INTEGER;

-- Every existing shift was worked as the worker's role at the time, the only role there was
UPDATE "shifts" SET "role_id" = "users"."role_id" FROM "users" WHERE "users"."user_id" = "shifts"."user_id";

ALTER TABLE "shifts" ALTER COLUMN "role_id" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("role_id") ON DELETE RESTRICT ON UPDATE CASCADE;
