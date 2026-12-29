DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM migration_flags WHERE name='membership_catalog_v1') THEN
    INSERT INTO plans(id,name,duration_days,months,price_paise,archived)
    VALUES
      (gen_random_uuid(),'1 Month',30,1,100000,false),
      (gen_random_uuid(),'3 Months',90,3,250000,false),
      (gen_random_uuid(),'6 Months',180,6,400000,false),
      (gen_random_uuid(),'12 Months',365,12,600000,false)
    ON CONFLICT (lower(name)) DO UPDATE SET months=excluded.months,
      duration_days=excluded.duration_days,price_paise=excluded.price_paise,archived=false;
    INSERT INTO migration_flags VALUES ('membership_catalog_v1');
  END IF;
END $$;
