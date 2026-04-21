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

### Installazione Linux via SSH (Debian/Ubuntu)

Prerequisito: utente con accesso SSH al server Linux e chiave SSH configurata su GitHub.

1. Installa dipendenze di sistema + Docker Engine + Compose plugin:

```bash
ssh <utente>@<host> '
set -e
sudo apt update
sudo apt install -y ca-certificates curl gnupg git
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/debian/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian $(. /etc/os-release && echo $VERSION_CODENAME) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER
'
```

2. Apri una nuova sessione SSH (serve per gruppo `docker`) e deploya progetto:

```bash
ssh <utente>@<host> '
set -e
cd ~
if [ ! -d TS-API-POSTGRESS ]; then
  git clone git@github.com:francescopaganotustena-hash/TS-API-POSTGRESS.git
fi
cd TS-API-POSTGRESS
cp -n .env.docker.example .env
# modifica .env se necessario (GESTIONALE_API_URL, username, password, porte)
# nano .env
docker compose up -d --build
docker compose ps
'
```

3. (Opzionale) aggiorna progetto su server e riallinea stack:

```bash
ssh <utente>@<host> '
set -e
cd ~/TS-API-POSTGRESS
git pull --ff-only
docker compose up -d --build
'
```

Endpoint default su server:
- App diretta (docker-only): `http://<host>:3002`
- App (via Nginx Proxy Manager): `http://<host>:8080`
- Nginx Proxy Manager Admin: `http://<host>:8181`
- Portainer: `https://<host>:9443`

Setup deployabile Linux:

```bash
cp .env.docker.example .env
```

Comando unico deploy su nuovo Linux:

```bash
cp .env.docker.example .env && docker compose up -d --build
```

```bash
npm run docker:build
npm run docker:up
npm run docker:logs
npm run docker:down
```

Servizi:
- `app` (host docker-only): `http://localhost:3002`
- `nginx proxy manager`:
  - proxy HTTP: `http://localhost:8080`
  - proxy HTTPS: `https://localhost:8443`
  - pannello admin: `http://localhost:8181`
- `app` (interno compose): `http://app:3000`
- `postgres`: `localhost:5433` (container `5432`)
- `portainer`: `https://localhost:9443` (oppure `http://localhost:9000`)

Credenziali iniziali Nginx Proxy Manager:
- email: `admin@example.com`
- password: `changeme`

Primo accesso NPM:
1. apri `http://localhost:8181`
2. login con credenziali iniziali
3. cambia password obbligatoria
4. crea `Proxy Hosts` -> target `app` porta `3000`

Bootstrap rapido:

```bash
docker compose up -d
```

Pulizia tracce altri progetti Docker:

```bash
docker ps -a
docker rm -f <container-non-correlati>
docker image prune -f
docker volume prune -f
```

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

## Note

- Cache locale basata su PostgreSQL.
- In nuovo ambiente conviene eseguire una sincronizzazione completa iniziale.
