-- Permission rules for the app's database role (bundled database only).
-- Applied after every migration run, so new tables are covered automatically.
-- Rule: nothing is physically deleted. The app may read, insert and update,
-- but has no DELETE on collection data. Only expiring auth data can be deleted.

GRANT USAGE ON SCHEMA public TO :app_role;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM :app_role;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO :app_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO :app_role;

-- Sessions and one time codes expire and are removed by Better Auth; old sign in
-- limit counters are tidied by the app.
GRANT DELETE ON TABLE "session", "verification", "sign_in_limit" TO :app_role;

-- The audit log and the stocktake scan log are append only.
REVOKE UPDATE ON TABLE "audit_log" FROM :app_role;
REVOKE UPDATE ON TABLE "stocktake_event" FROM :app_role;

-- Migration bookkeeping is not the app's business.
REVOKE ALL ON ALL TABLES IN SCHEMA drizzle FROM :app_role;

-- Background jobs (pg-boss) keep their own tables in the pgboss schema, owned
-- by the app so it can create and tidy them. No collection data lives there.
CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION :app_role;
ALTER SCHEMA pgboss OWNER TO :app_role;
