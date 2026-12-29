DROP INDEX "board_versions_board_id_idx";--> statement-breakpoint
ALTER TABLE "board_versions" ADD COLUMN "drawing" "bytea" NOT NULL;--> statement-breakpoint
ALTER TABLE "board_versions" ADD COLUMN "content_hash" text NOT NULL;--> statement-breakpoint
ALTER TABLE "board_versions" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "board_versions_board_id_created_at_idx" ON "board_versions" USING btree ("board_id","created_at");--> statement-breakpoint
ALTER TABLE "board_versions" DROP COLUMN "snapshot_url";