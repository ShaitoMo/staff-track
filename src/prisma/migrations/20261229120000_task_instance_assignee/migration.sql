-- AlterTable
ALTER TABLE "task_instances" ADD COLUMN "assigned_to" INTEGER;

-- Backfill. Only a named task's assignee can complete it, so finished work says who it was for even
-- if the task has moved since. Unfinished work gets the current assignee: earlier ones weren't kept.
UPDATE "task_instances" AS i
SET "assigned_to" = COALESCE(i."completed_by", t."assigned_to")
FROM "tasks" AS t
WHERE t."task_id" = i."task_id" AND t."assigned_to" IS NOT NULL;

-- CreateIndex
CREATE INDEX "task_instances_assigned_to_due_date_idx" ON "task_instances"("assigned_to", "due_date");

-- AddForeignKey
ALTER TABLE "task_instances" ADD CONSTRAINT "task_instances_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;
