# Finotero

Loan-syndication CRM: customers (companies and their deals), lender files (applications), leads, documents, reminders and a credit-report reader.

- `backend/` — Spring Boot 3 (Java 21) + PostgreSQL, schema managed by Flyway (`src/main/resources/db/migration`).
- `frontend/` — React + Vite + TanStack Query. All data comes from the backend API.
- `database/docker-compose.yml` — a local Postgres 16 matching the dev defaults.
- `docs/google-drive-setup.md` — connecting Google Drive so customers' documents are collected automatically.
- The Flyway migrations (`backend/src/main/resources/db/migration`) are the source of truth for the schema. The "Draft agreement" AI flow from the original prototype is still to be built.

## Running locally

```sh
docker compose -f database/docker-compose.yml up -d   # Postgres on :5432
cd backend && ./mvnw spring-boot:run                  # API on :8080
cd frontend && npm ci && npm run dev                  # UI on :5173, proxies /api to :8080
```

On first start an organisation and an admin (`admin@finotero.com` / `admin` in dev) are created; the admin must choose a new password on first sign-in.

### With demo data

Start the backend with the `demo` profile instead, on an empty database:

```sh
cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=demo     # Windows: mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=demo"
```

It adds 8 customers with deals and lender files at every stage (with tranches, documents and stage history), 6 lenders, 4 products, 6 leads, a few meetings, and two agents: `riya@finotero.com` and `arjun@finotero.com`, password `demo1234`. It only runs when the organisation has no customers yet, so restarting with `demo` again changes nothing. To start over: `docker compose -f database/docker-compose.yml down -v`, then up again.

Tests: `cd backend && ./mvnw test` (integration tests need the Postgres above), `cd frontend && npm run lint && npm test && npm run build`. CI runs the same (`.github/workflows/ci.yml`).

## Production

Run the backend with `SPRING_PROFILES_ACTIVE=prod`. The prod profile has no defaults for anything secret, so startup fails if one is missing:

| Variable | What it is |
|---|---|
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | Postgres connection |
| `JWT_SECRET` | Base64-encoded HMAC key, at least 32 bytes (`openssl rand -base64 48`). Anyone with it can sign in as anyone. |
| `CORS_ALLOWED_ORIGINS` | The exact address users open, e.g. `https://crm.example.com` (scheme + host, port if not 443, no path). Comma-separate several. A mismatch blocks every sign-in from the browser, so the backend refuses to start on a malformed value and logs any origin it blocks |
| `ADMIN_EMAIL` | Optional, first-run admin email (default `admin@finotero.com`). Only used when the database is empty; changing it later does nothing (add people from the Team page) |
| `ADMIN_INITIAL_PASSWORD` | Optional. If unset, a random password is generated and logged once on first start: copy it from that first log. Either way it must be changed at first sign-in |
| `APP_BUSINESS_ZONE` | Optional, time zone for login/outcome dates (default `Asia/Kolkata`) |
| `SHOW_SQL` | Optional, `true` to log SQL (off by default; logs bound values) |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD` | Optional SMTP server for sending email from the app (e.g. `smtp.gmail.com`, `587`, the mailbox, an app password). Unset: email opens in each user's own Gmail / mail app instead |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN` | Optional, Google Drive document collection. Set up as in [docs/google-drive-setup.md](docs/google-drive-setup.md). Unset: deals have no Drive folders and documents are marked by hand |
| `GOOGLE_DRIVE_PARENT_FOLDER_ID` | Optional, the Drive folder deal folders are created in (default: the account's My Drive) |
| `GOOGLE_DRIVE_POLL_MS` | Optional, how often Drive is checked for new files (default `300000`, 5 minutes) |
| `GOOGLE_DRIVE_SHARE` | Optional, `false` to stop sharing new folders with customers (use when testing on demo data) |
| `MAIL_FROM` | The address emails are sent from, e.g. `team@finotero.ai`. Needed with `MAIL_HOST`. Shown as "Name via Finotero"; replies go to the sender |

### Serving it

The frontend calls the API at the same address it is served from (`/api/...`), and its Content-Security-Policy only allows that. So serve `frontend/dist` and the backend from one domain, with a reverse proxy forwarding `/api/` (and `/actuator/health`) to the backend on port 8080, and every other path falling back to `index.html`. [deploy/nginx.conf.example](deploy/nginx.conf.example) does this. Hosting the frontend on a separate domain needs a code change.

- Excel uploads are capped at 10 MB. Allow at least that through the proxy (nginx's default is 1 MB; the example uses `client_max_body_size 12m` so the app, not nginx, explains oversized files).
- Run a single backend instance: sign-in lockout counters are kept in memory and the Drive poller runs on every instance.
- `GET /actuator/health` returns `{"status":"UP"}` for load-balancer health checks.
