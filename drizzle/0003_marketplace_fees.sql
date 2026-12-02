CREATE TABLE "marketplace_fees" (
	"channel" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"tiers" jsonb NOT NULL,
	"min_fee" numeric(10, 2) DEFAULT 0 NOT NULL,
	"notes" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
