# TS-API-POSTGRESS

Portale Next.js per consultazione dati gestionale con cache locale PostgreSQL e motore di sincronizzazione.

## Stack

- Next.js 15
- React 19
- TypeScript 5
- PostgreSQL (`pg`)
- Tailwind CSS

## Architettura

- `app/api/_syncEngine.ts`: orchestrazione sync
- `app/api/_syncStorePostgres.ts`: storage PostgreSQL
- `app/api/_syncStore.ts`: facade storage (PostgreSQL-only)
- `sql/postgres/001_init.sql`: bootstrap schema

## Setup locale

```bash
npm install
cp .env.example .env.local
```

Configura `.env.local`:

```env
GESTIONALE_API_URL=http://your-host:9080/api/v1
GESTIONALE_USERNAME=your-user
GESTIONALE_PASSWORD=your-password
GESTIONALE_AUTH_SCOPE=1

PG_HOST=localhost
PG_PORT=5432
PG_DATABASE=tsapi_localcache
PG_USER=tsapi_app
PG_PASSWORD=change-me
PG_SCHEMA=app_cache
PG_POOL_MAX=10
PG_POOL_IDLE_TIMEOUT_MS=30000
PG_STATEMENT_TIMEOUT_MS=300000

SYNC_INCREMENTAL_ENABLED=false
SYNC_ON_DEMAND_ENABLED=false
```

## Avvio

```bash
npm run dev
# oppure
npm run dev:clean -- -p 3000
```

Build produzione:

```bash
npm run build
npm run start
```

## Docker

```bash
npm run docker:build
npm run docker:up
npm run docker:logs
npm run docker:down
```

Servizi:
- `app`: `http://localhost:3000`
- `postgres`: `localhost:5432`

## Script utili

- `node scripts/verify-postgres-db.js`
- `node scripts/cancel-stuck-job.js <jobId>`
- `node scripts/verify-fattura.js`

## API principali

- `GET /api/config`
- `POST /api/sync/start`
- `GET /api/sync/status/{jobId}`
- `GET /api/sync/history?limit=20`
- `POST /api/sync/cancel`
- `GET /api/local/clienti|fornitori|articoli|ordini|righeOrdine`
- `GET /api/local/meta`

## Note migrazione

- Storage provider SQL Server rimosso dal path operativo.
- Cache esistente va rigenerata con sync completa nel nuovo ambiente.
- Piano migrazione dettagliato: `docs/migration-plan-sqlserver-to-postgres.md`.
