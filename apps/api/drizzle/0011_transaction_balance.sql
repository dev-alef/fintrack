ALTER TABLE "transactions" ADD COLUMN "balance_config_id" uuid REFERENCES "monthly_config"("id") ON DELETE SET NULL;
