ALTER TABLE "boards" ADD COLUMN "deleted_by" uuid;--> statement-breakpoint
ALTER TABLE "boards" ADD COLUMN "purge_after" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "boards" ADD CONSTRAINT "boards_deleted_by_users_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "boards_purge_after_idx" ON "boards" USING btree ("purge_after") WHERE "boards"."purge_after" is not null;--> statement-breakpoint
-- Boards deleted before Recently deleted existed get its full 30 days from
-- today, so nobody's old deletion is erased on the first night. Not the boards
-- an account deletion still waiting to finish has hidden: that deletion either
-- erases them or brings them back by this exact timestamp, so they stay as
-- they are.
UPDATE "boards" SET "purge_after" = now() + interval '30 days'
WHERE "deleted_at" IS NOT NULL
  AND "purge_after" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "account_deletions"
    WHERE "account_deletions"."user_id" = "boards"."owner_id"
      AND "account_deletions"."status" = 'scheduled'
      AND "account_deletions"."requested_at" = "boards"."deleted_at"
  );
