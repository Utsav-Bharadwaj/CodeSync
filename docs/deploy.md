# Deploying a CodeSync demo

The Render Blueprint requests a single Node web service and a fresh PostgreSQL database in Singapore, both on the free plan. Review the [free service limits](https://render.com/docs/free) before applying. The free database expires after 30 days. A sleeping service can take time to resume. Plan a durable database before sharing a long-term placement link.

1. Connect the GitHub repository in Render and select **New → Blueprint**. Choose the main branch and the root render.yaml file.
2. Review the resource plan. Stop if a paid plan is shown or an existing service would be replaced. Use a unique service name if needed.
3. Render supplies the internal database connection string and external service URL. Keep database credentials in the host's secret settings. Never upload local SQLite files, PGlite folders or environment files.
4. The server reads NODE_ENV=production, PORT and DATABASE_URL. It allows the HTTPS origin from APP_ORIGIN or RENDER_EXTERNAL_URL. For a custom domain set APP_ORIGIN to its exact HTTPS origin and use that domain consistently.
5. Open /api/health on the deployed service. Expect ok=true and database=PostgreSQL. Run the two-profile demo in the README over HTTPS, including reconnect, revocation and a reload after saving. Verify that the session cookie is Secure and HttpOnly.
6. For rollback, redeploy the prior working commit with the same PostgreSQL database. Back up the database before changing schema. The local SQLite importer is disabled in production.

## Before wider public use

Limit signups, verify email ownership, add password recovery and replace the shared login throttle with per-client limits. Review the code runner and dependency licensing, arrange backups and define retention for chat and code. Live sessions use WebSockets. A multi-instance deployment would require a shared Socket.IO adapter and coordination of document writes across replicas.
