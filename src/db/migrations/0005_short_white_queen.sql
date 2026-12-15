ALTER TABLE "quick_replies" ADD COLUMN "shortcut" text;--> statement-breakpoint
ALTER TABLE "quick_replies" ADD COLUMN "category" text;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_quick_replies_workspace_shortcut" ON "quick_replies" USING btree ("workspace_id","shortcut") WHERE "quick_replies"."shortcut" IS NOT NULL;