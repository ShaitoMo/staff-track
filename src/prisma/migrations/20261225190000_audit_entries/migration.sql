-- CreateTable
CREATE TABLE "audit_entries" (
    "audit_id" SERIAL NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" INTEGER,
    "user_name" VARCHAR,
    "action" VARCHAR NOT NULL,
    "entity_id" INTEGER,
    "branch_id" INTEGER,
    "branch_name" VARCHAR,
    "branch_name_ar" VARCHAR,
    "details" JSONB NOT NULL,
    "ip" VARCHAR,

    CONSTRAINT "audit_entries_pkey" PRIMARY KEY ("audit_id")
);

-- CreateIndex
CREATE INDEX "audit_entries_created_at_idx" ON "audit_entries"("created_at");

-- CreateIndex
CREATE INDEX "audit_entries_user_id_created_at_idx" ON "audit_entries"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_entries_branch_id_created_at_idx" ON "audit_entries"("branch_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_entries_action_created_at_idx" ON "audit_entries"("action", "created_at");
