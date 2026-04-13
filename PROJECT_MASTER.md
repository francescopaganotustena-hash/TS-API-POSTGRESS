# TS-API-POSTGRESS - Project Master

## Stato progetto

Migrazione completata da SQL Server a PostgreSQL per il layer cache locale.
Nuova codebase separata con nuova history git.

## Quickstart

```bash
npm install
cp .env.example .env.local
npm run dev
```

## Variabili ambiente richieste

```env
GESTIONALE_API_URL=
GESTIONALE_USERNAME=
GESTIONALE_PASSWORD=
GESTIONALE_AUTH_SCOPE=1

PG_HOST=localhost
PG_PORT=5432
PG_DATABASE=tsapi_localcache
PG_USER=tsapi_app
PG_PASSWORD=
PG_SCHEMA=app_cache
PG_POOL_MAX=10
PG_POOL_IDLE_TIMEOUT_MS=30000
PG_STATEMENT_TIMEOUT_MS=300000

SYNC_INCREMENTAL_ENABLED=false
SYNC_ON_DEMAND_ENABLED=false
```

## Componenti chiave

- `app/api/_syncStorePostgres.ts`: persistenza PostgreSQL (query, filtri, upsert, transazioni)
- `app/api/_syncStore.ts`: facade storage
- `app/api/_syncEngine.ts`: orchestrazione sync e job
- `sql/postgres/001_init.sql`: schema bootstrap
- `docker-compose.yml`: stack app + postgres
- `Dockerfile`: build/run produzione Next standalone

## Operazioni DB

Verifica database:

```bash
node scripts/verify-postgres-db.js
```

Annulla job bloccato:

```bash
node scripts/cancel-stuck-job.js <jobId>
```

## Endpoint principali

- `POST /api/sync/start`
- `GET /api/sync/status/{jobId}`
- `GET /api/sync/history`
- `POST /api/sync/cancel`
- `GET /api/local/*`
- `POST /api/config/clear`

## Docker

```bash
npm run docker:build
npm run docker:up
npm run docker:logs
npm run docker:down
```
