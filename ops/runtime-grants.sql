GRANT USAGE ON SCHEMA public TO gather_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO gather_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO gather_runtime;
REVOKE UPDATE, DELETE, TRUNCATE ON "ActivityLog", "WebhookReceipt", "Invoice" FROM gather_runtime;
GRANT SELECT, INSERT ON "ActivityLog", "WebhookReceipt", "Invoice" TO gather_runtime;
REVOKE ALL ON "_prisma_migrations" FROM gather_runtime;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
