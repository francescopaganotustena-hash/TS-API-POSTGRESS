-- TS-API local cache bootstrap for PostgreSQL

CREATE SCHEMA IF NOT EXISTS app_cache;

CREATE TABLE IF NOT EXISTS app_cache.sync_jobs (
  id VARCHAR(80) NOT NULL PRIMARY KEY,
  status VARCHAR(20) NOT NULL,
  phase VARCHAR(50) NOT NULL,
  progress_pct INTEGER NOT NULL DEFAULT 0,
  processed INTEGER NOT NULL DEFAULT 0,
  inserted INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  message VARCHAR(4000)
);

CREATE INDEX IF NOT EXISTS ix_sync_jobs_status_started
  ON app_cache.sync_jobs(status, started_at DESC);

CREATE TABLE IF NOT EXISTS app_cache.sync_meta (
  id INTEGER NOT NULL PRIMARY KEY CHECK (id = 1),
  last_sync_at TIMESTAMPTZ,
  last_success_at TIMESTAMPTZ,
  last_job_id VARCHAR(80),
  last_status VARCHAR(20),
  message VARCHAR(4000),
  updated_at TIMESTAMPTZ
);

INSERT INTO app_cache.sync_meta (id, updated_at)
VALUES (1, CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS app_cache.sync_resource_meta (
  resource VARCHAR(50) NOT NULL PRIMARY KEY,
  updated_at TIMESTAMPTZ,
  row_count INTEGER NOT NULL DEFAULT 0,
  updated_on TIMESTAMPTZ
);

INSERT INTO app_cache.sync_resource_meta (resource, updated_at, row_count, updated_on) VALUES
('clienti', NULL, 0, CURRENT_TIMESTAMP),
('fornitori', NULL, 0, CURRENT_TIMESTAMP),
('articoli', NULL, 0, CURRENT_TIMESTAMP),
('ordini', NULL, 0, CURRENT_TIMESTAMP),
('righeOrdine', NULL, 0, CURRENT_TIMESTAMP)
ON CONFLICT (resource) DO NOTHING;

CREATE TABLE IF NOT EXISTS app_cache.cache_clienti (
  row_id BIGSERIAL PRIMARY KEY,
  cli_for INTEGER,
  id_cli_for INTEGER,
  ragione_sociale VARCHAR(255),
  piva VARCHAR(40),
  citta VARCHAR(120),
  flg_attivo BOOLEAN,
  updated_at TIMESTAMPTZ,
  raw_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_cache_clienti_clifor ON app_cache.cache_clienti(cli_for);
CREATE INDEX IF NOT EXISTS ix_cache_clienti_ragione_sociale ON app_cache.cache_clienti(ragione_sociale);
CREATE INDEX IF NOT EXISTS ix_cache_clienti_piva ON app_cache.cache_clienti(piva);

CREATE TABLE IF NOT EXISTS app_cache.cache_fornitori (
  row_id BIGSERIAL PRIMARY KEY,
  cli_for INTEGER,
  id_cli_for INTEGER,
  ragione_sociale VARCHAR(255),
  piva VARCHAR(40),
  citta VARCHAR(120),
  flg_attivo BOOLEAN,
  updated_at TIMESTAMPTZ,
  raw_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_cache_fornitori_clifor ON app_cache.cache_fornitori(cli_for);
CREATE INDEX IF NOT EXISTS ix_cache_fornitori_ragione_sociale ON app_cache.cache_fornitori(ragione_sociale);
CREATE INDEX IF NOT EXISTS ix_cache_fornitori_piva ON app_cache.cache_fornitori(piva);

CREATE TABLE IF NOT EXISTS app_cache.cache_articoli (
  row_id BIGSERIAL PRIMARY KEY,
  codice_articolo VARCHAR(80),
  descrizione VARCHAR(400),
  ditta INTEGER,
  flg_esaurito BOOLEAN,
  updated_at TIMESTAMPTZ,
  raw_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_cache_articoli_codice ON app_cache.cache_articoli(codice_articolo);
CREATE INDEX IF NOT EXISTS ix_cache_articoli_descrizione ON app_cache.cache_articoli(descrizione);
CREATE INDEX IF NOT EXISTS ix_cache_articoli_ditta ON app_cache.cache_articoli(ditta);

CREATE TABLE IF NOT EXISTS app_cache.cache_ordini (
  row_id BIGSERIAL PRIMARY KEY,
  num_reg BIGINT,
  num_doc VARCHAR(60),
  tipo_doc VARCHAR(40),
  sez_doc VARCHAR(20),
  cli_for_fatt INTEGER,
  cli_for_dest INTEGER,
  data_doc TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  raw_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_cache_ordini_numreg ON app_cache.cache_ordini(num_reg);
CREATE INDEX IF NOT EXISTS ix_cache_ordini_tipodoc ON app_cache.cache_ordini(tipo_doc);
CREATE INDEX IF NOT EXISTS ix_cache_ordini_cliforfatt ON app_cache.cache_ordini(cli_for_fatt);
CREATE INDEX IF NOT EXISTS ix_cache_ordini_clifordest ON app_cache.cache_ordini(cli_for_dest);
CREATE INDEX IF NOT EXISTS ix_cache_ordini_numdoc ON app_cache.cache_ordini(num_doc);

CREATE TABLE IF NOT EXISTS app_cache.cache_righe_ordine (
  row_id BIGSERIAL PRIMARY KEY,
  num_reg BIGINT,
  progr_riga INTEGER,
  cod_articolo VARCHAR(80),
  descrizione VARCHAR(400),
  quantita NUMERIC(18, 6),
  updated_at TIMESTAMPTZ,
  raw_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_cache_righe_numreg ON app_cache.cache_righe_ordine(num_reg);
CREATE INDEX IF NOT EXISTS ix_cache_righe_codart ON app_cache.cache_righe_ordine(cod_articolo);
CREATE INDEX IF NOT EXISTS ix_cache_righe_desc ON app_cache.cache_righe_ordine(descrizione);
