-- Izinkan role runtime petcare_app mengubah/menghapus log ICU & ventilator
-- untuk koreksi human error pengetikan dengan pencatatan snapshot di audit_logs.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app') THEN
    GRANT UPDATE, DELETE ON TABLE "icu_ventilator_logs" TO petcare_app;
  END IF;
END
$$;
