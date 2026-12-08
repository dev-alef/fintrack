ALTER TABLE "users" ADD COLUMN "salary_day" integer;
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_salary_day_check" CHECK (salary_day BETWEEN 1 AND 31);
