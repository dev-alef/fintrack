ALTER TABLE "goals" ADD COLUMN "wealth_location" text DEFAULT 'separate' NOT NULL;
--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_wealth_location_check" CHECK (wealth_location IN ('separate', 'balance', 'investments'));
--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "wealth_location" text DEFAULT 'separate' NOT NULL;
--> statement-breakpoint
ALTER TABLE "investments" ADD CONSTRAINT "investments_wealth_location_check" CHECK (wealth_location IN ('separate', 'balance', 'goals'));
