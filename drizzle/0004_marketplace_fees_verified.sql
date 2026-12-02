ALTER TABLE "marketplace_fees" ADD COLUMN "fixed_cap_pct" numeric(5, 2);--> statement-breakpoint
ALTER TABLE "marketplace_fees" ADD COLUMN "verified_at" timestamp with time zone;