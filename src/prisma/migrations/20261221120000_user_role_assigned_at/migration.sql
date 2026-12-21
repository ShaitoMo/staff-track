-- AlterTable
ALTER TABLE "user_roles" ADD COLUMN "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Roles held before this column existed count from the account's creation, so their history stays theirs
UPDATE "user_roles" SET "assigned_at" = "users"."created_at" FROM "users" WHERE "users"."user_id" = "user_roles"."user_id";
