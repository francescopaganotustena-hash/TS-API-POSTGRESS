import pg from "pg";
import type { LocalDataFile, LocalResourceSnapshot, SyncJob, SyncMeta, SyncResource } from "./_syncTypes";

type PgPool = pg.Pool;
type PgClient = pg.PoolClient;
type BulkCellValue = string | number | boolean | Date | Buffer | null;
type PgFilterDescriptor = { clause: string; value: unknown };

type ResourceConfig = {
  resource: SyncResource;
  tableName: string;
  ddlColumns: string[];
  indexStatements: string[];
  bulkColumns: Array<{
    name: string;
    nullable?: boolean;
    maxLength?: number;
  }>;
  normalizeRow: (row: Record<string, unknown>, syncTime: string) => Record<string, unknown>;
};

const PG_HOST = process.env.PG_HOST?.trim() ?? "";
const PG_PORT = Number(process.env.PG_PORT ?? "5432");
const PG_DATABASE = process.env.PG_DATABASE?.trim() ?? "";
const PG_USER = process.env.PG_USER?.trim() ?? "";
const PG_PASSWORD = process.env.PG_PASSWORD?.trim() ?? "";
const PG_SCHEMA = sanitizeIdentifier(process.env.PG_SCHEMA?.trim() ?? "app_cache") ?? "app_cache";
const PG_POOL_MAX = Number(process.env.PG_POOL_MAX ?? "10");
const PG_POOL_IDLE_TIMEOUT_MS = Number(process.env.PG_POOL_IDLE_TIMEOUT_MS ?? "30000");
const PG_STATEMENT_TIMEOUT_MS = Number(process.env.PG_STATEMENT_TIMEOUT_MS ?? "300000");
const RESOURCE_ORDER: SyncResource[] = ["clienti", "fornitori", "articoli", "ordini", "righeOrdine"];
const INSERT_BATCH_SIZE = 500;

const RESOURCE_CONFIGS: Record<SyncResource, ResourceConfig> = {
  clienti: {
    resource: "clienti",
    tableName: "cache_clienti",
    ddlColumns: [
      'row_id BIGSERIAL PRIMARY KEY',
      'cli_for INTEGER NULL',
      'id_cli_for INTEGER NULL',
      'ragione_sociale VARCHAR(255) NULL',
      'piva VARCHAR(40) NULL',
      'citta VARCHAR(120) NULL',
      'flg_attivo BOOLEAN NULL',
      'updated_at TIMESTAMPTZ NULL',
      'raw_json TEXT NOT NULL',
    ],
    indexStatements: [
      'CREATE INDEX IF NOT EXISTS ix_cache_clienti_clifor ON {table}(cli_for);',
      'CREATE INDEX IF NOT EXISTS ix_cache_clienti_ragione_sociale ON {table}(ragione_sociale);',
      'CREATE INDEX IF NOT EXISTS ix_cache_clienti_piva ON {table}(piva);',
    ],
    bulkColumns: [
      { name: 'cli_for', nullable: true },
      { name: 'id_cli_for', nullable: true },
      { name: 'ragione_sociale', nullable: true, maxLength: 255 },
      { name: 'piva', nullable: true, maxLength: 40 },
      { name: 'citta', nullable: true, maxLength: 120 },
      { name: 'flg_attivo', nullable: true },
      { name: 'updated_at', nullable: true },
      { name: 'raw_json', nullable: false },
    ],
    normalizeRow: (row, syncTime) => ({
      cli_for: toNullableInt(getFirstPathValue(row, "cliFor", "cli_for", "idCliFor", "id_cli_for")),
      id_cli_for: toNullableInt(getFirstPathValue(row, "idCliFor", "id_cli_for", "cliFor", "cli_for")),
      ragione_sociale: toNullableString(
        getFirstPathValue(row, "anagrafica.ragioneSociale", "ragioneSociale", "anagrafica.nome", "ragione_sociale")
      ),
      piva: toNullableString(getFirstPathValue(row, "anagrafica.partiva", "partitaIva", "partiva", "piva")),
      citta: toNullableString(getFirstPathValue(row, "anagrafica.citta", "citta", "city", "cittaResidenza")),
      flg_attivo: toNullableBoolean(getFirstPathValue(row, "flgAttivo", "flg_attivo", "attivo", "isActive")),
      updated_at: toSqlDate(syncTime),
      raw_json: safeJsonStringify(row),
    }),
  },
  fornitori: {
    resource: "fornitori",
    tableName: "cache_fornitori",
    ddlColumns: [
      'row_id BIGSERIAL PRIMARY KEY',
      'cli_for INTEGER NULL',
      'id_cli_for INTEGER NULL',
      'ragione_sociale VARCHAR(255) NULL',
      'piva VARCHAR(40) NULL',
      'citta VARCHAR(120) NULL',
      'flg_attivo BOOLEAN NULL',
      'updated_at TIMESTAMPTZ NULL',
      'raw_json TEXT NOT NULL',
    ],
    indexStatements: [
      'CREATE INDEX IF NOT EXISTS ix_cache_fornitori_clifor ON {table}(cli_for);',
      'CREATE INDEX IF NOT EXISTS ix_cache_fornitori_ragione_sociale ON {table}(ragione_sociale);',
      'CREATE INDEX IF NOT EXISTS ix_cache_fornitori_piva ON {table}(piva);',
    ],
    bulkColumns: [
      { name: 'cli_for', nullable: true },
      { name: 'id_cli_for', nullable: true },
      { name: 'ragione_sociale', nullable: true, maxLength: 255 },
      { name: 'piva', nullable: true, maxLength: 40 },
      { name: 'citta', nullable: true, maxLength: 120 },
      { name: 'flg_attivo', nullable: true },
      { name: 'updated_at', nullable: true },
      { name: 'raw_json', nullable: false },
    ],
    normalizeRow: (row, syncTime) => ({
      cli_for: toNullableInt(getFirstPathValue(row, "cliFor", "cli_for", "idCliFor", "id_cli_for")),
      id_cli_for: toNullableInt(getFirstPathValue(row, "idCliFor", "id_cli_for", "cliFor", "cli_for")),
      ragione_sociale: toNullableString(
        getFirstPathValue(row, "anagrafica.ragioneSociale", "ragioneSociale", "anagrafica.nome", "ragione_sociale")
      ),
      piva: toNullableString(getFirstPathValue(row, "anagrafica.partiva", "partitaIva", "partiva", "piva")),
      citta: toNullableString(getFirstPathValue(row, "anagrafica.citta", "citta", "city", "cittaResidenza")),
      flg_attivo: toNullableBoolean(getFirstPathValue(row, "flgAttivo", "flg_attivo", "attivo", "isActive")),
      updated_at: toSqlDate(syncTime),
      raw_json: safeJsonStringify(row),
    }),
  },
  articoli: {
    resource: "articoli",
    tableName: "cache_articoli",
    ddlColumns: [
      'row_id BIGSERIAL PRIMARY KEY',
      'codice_articolo VARCHAR(80) NULL',
      'descrizione VARCHAR(400) NULL',
      'ditta INTEGER NULL',
      'flg_esaurito BOOLEAN NULL',
      'updated_at TIMESTAMPTZ NULL',
      'raw_json TEXT NOT NULL',
    ],
    indexStatements: [
      'CREATE INDEX IF NOT EXISTS ix_cache_articoli_codice ON {table}(codice_articolo);',
      'CREATE INDEX IF NOT EXISTS ix_cache_articoli_descrizione ON {table}(descrizione);',
      'CREATE INDEX IF NOT EXISTS ix_cache_articoli_ditta ON {table}(ditta);',
    ],
    bulkColumns: [
      { name: 'codice_articolo', nullable: true, maxLength: 80 },
      { name: 'descrizione', nullable: true, maxLength: 400 },
      { name: 'ditta', nullable: true },
      { name: 'flg_esaurito', nullable: true },
      { name: 'updated_at', nullable: true },
      { name: 'raw_json', nullable: false },
    ],
    normalizeRow: (row, syncTime) => ({
      codice_articolo: getArticleCodeValue(row),
      descrizione: toNullableString(
        getFirstPathValue(
          row,
          "descrizione",
          "currentDescription",
          "datoDescrizione.descart",
          "datoDescrizione.descartest",
          "description"
        )
      ),
      ditta: toNullableInt(getFirstPathValue(row, "ditta", "dittaCg18", "azienda")),
      flg_esaurito: toNullableBoolean(getFirstPathValue(row, "flgArtesaur", "flg_esaurito", "esaurito")),
      updated_at: toSqlDate(syncTime),
      raw_json: safeJsonStringify(row),
    }),
  },
  ordini: {
    resource: "ordini",
    tableName: "cache_ordini",
    ddlColumns: [
      'row_id BIGSERIAL PRIMARY KEY',
      'num_reg BIGINT NULL',
      'num_doc VARCHAR(60) NULL',
      'tipo_doc VARCHAR(40) NULL',
      'sez_doc VARCHAR(20) NULL',
      'cli_for_fatt INTEGER NULL',
      'cli_for_dest INTEGER NULL',
      'data_doc TIMESTAMPTZ NULL',
      'updated_at TIMESTAMPTZ NULL',
      'raw_json TEXT NOT NULL',
    ],
    indexStatements: [
      'CREATE INDEX IF NOT EXISTS ix_cache_ordini_numreg ON {table}(num_reg);',
      'CREATE INDEX IF NOT EXISTS ix_cache_ordini_tipodoc ON {table}(tipo_doc);',
      'CREATE INDEX IF NOT EXISTS ix_cache_ordini_cliforfatt ON {table}(cli_for_fatt);',
      'CREATE INDEX IF NOT EXISTS ix_cache_ordini_clifordest ON {table}(cli_for_dest);',
      'CREATE INDEX IF NOT EXISTS ix_cache_ordini_numdoc ON {table}(num_doc);',
    ],
    bulkColumns: [
      { name: 'num_reg', nullable: true },
      { name: 'num_doc', nullable: true, maxLength: 60 },
      { name: 'tipo_doc', nullable: true, maxLength: 40 },
      { name: 'sez_doc', nullable: true, maxLength: 20 },
      { name: 'cli_for_fatt', nullable: true },
      { name: 'cli_for_dest', nullable: true },
      { name: 'data_doc', nullable: true },
      { name: 'updated_at', nullable: true },
      { name: 'raw_json', nullable: false },
    ],
    normalizeRow: (row, syncTime) => ({
      num_reg: toNullableBigInt(getFirstPathValue(row, "numReg", "num_reg", "numeroRegistro", "numreg")),
      num_doc: toNullableString(getFirstPathValue(row, "numdoc", "numDoc", "num_doc", "numeroDocumento")),
      tipo_doc: toNullableString(getFirstPathValue(row, "tipodoc", "tipoDoc", "tipo_doc", "tipoDocumento")),
      sez_doc: toNullableString(getFirstPathValue(row, "sezdoc", "sezDoc", "sez_doc", "sezione")),
      cli_for_fatt: toNullableInt(
        getFirstPathValue(
          row,
          "cliforfatt",
          "cliForFatt",
          "cli_for_fatt",
          "clienteFornitoreMG.cliFor",
          "clienteFornitoreMG.cli_for",
          "clienteFornitoreMG.idCliFor",
          "clienteFornitoreMG.id",
          "clienteFornitore.cliFor",
          "clienteFornitore.cli_for",
          "clienteFornitore.id",
          "clifor",
          "cliFor"
        )
      ),
      cli_for_dest: toNullableInt(
        getFirstPathValue(
          row,
          "cliForDest",
          "cli_for_dest",
          "clifordest",
          "destinatari.cliFor",
          "destinatari.codice",
          "destinatari.cli_for",
          "destinatario.cliFor",
          "destinatario.codice",
          "clienteFornitoreMG.cliFor",
          "clienteFornitoreMG.cli_for",
          "clienteFornitoreMG.idCliFor",
          "clienteFornitoreMG.id"
        )
      ),
      data_doc: toSqlDate(getFirstPathValue(row, "datadoc", "dataDoc", "data_doc") ?? syncTime),
      updated_at: toSqlDate(syncTime),
      raw_json: safeJsonStringify(row),
    }),
  },
  righeOrdine: {
    resource: "righeOrdine",
    tableName: "cache_righe_ordine",
    ddlColumns: [
      'row_id BIGSERIAL PRIMARY KEY',
      'num_reg BIGINT NULL',
      'progr_riga INTEGER NULL',
      'cod_articolo VARCHAR(80) NULL',
      'descrizione VARCHAR(400) NULL',
      'quantita NUMERIC(18, 6) NULL',
      'updated_at TIMESTAMPTZ NULL',
      'raw_json TEXT NOT NULL',
    ],
    indexStatements: [
      'CREATE INDEX IF NOT EXISTS ix_cache_righe_numreg ON {table}(num_reg);',
      'CREATE INDEX IF NOT EXISTS ix_cache_righe_codart ON {table}(cod_articolo);',
      'CREATE INDEX IF NOT EXISTS ix_cache_righe_desc ON {table}(descrizione);',
    ],
    bulkColumns: [
      { name: 'num_reg', nullable: true },
      { name: 'progr_riga', nullable: true },
      { name: 'cod_articolo', nullable: true, maxLength: 80 },
      { name: 'descrizione', nullable: true, maxLength: 400 },
      { name: 'quantita', nullable: true },
      { name: 'updated_at', nullable: true },
      { name: 'raw_json', nullable: false },
    ],
    normalizeRow: (row, syncTime) => ({
      num_reg: toNullableBigInt(getFirstPathValue(row, "numReg", "num_reg", "numeroRegistro", "numreg")),
      progr_riga: toNullableInt(getFirstPathValue(row, "progrRiga", "progr_riga", "progressivoRiga")),
      cod_articolo: toNullableString(getFirstPathValue(row, "codartMg66", "cod_articolo", "codArticolo", "codiceArticoloMG")),
      descrizione: toNullableString(getFirstPathValue(row, "descart", "estdescart", "descrizione", "description")),
      quantita: toNullableNumber(getFirstPathValue(row, "qta1", "qta2", "quantita", "qty")),
      updated_at: toSqlDate(syncTime),
      raw_json: safeJsonStringify(row),
    }),
  },
};

function EMPTY_META(): SyncMeta {
  return {
    lastSyncAt: null,
    lastSuccessAt: null,
    lastJobId: null,
    lastStatus: null,
    message: null,
    resources: createEmptyResourceMeta(),
  };
}

let pool: PgPool | null = null;
let poolPromise: Promise<PgPool> | null = null;
let ensureSchemaPromise: Promise<void> | null = null;
let jobCache = new Map<string, SyncJob>();

function sanitizeIdentifier(value: string): string | null {
  const normalized = value.trim();
  if (!normalized) return null;
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(normalized)) return null;
  return normalized;
}

function q(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function qualifiedName(schema: string, name: string): string {
  return `${q(schema)}.${q(name)}`;
}

function createEmptyResourceMeta(): SyncMeta["resources"] {
  return Object.fromEntries(RESOURCE_ORDER.map((resource) => [resource, { updatedAt: null, count: 0 }])) as SyncMeta["resources"];
}

function safeJsonStringify(value: unknown): string {
  try {
    const json = JSON.stringify(value);
    return json ?? "null";
  } catch {
    return "{}";
  }
}

function normalizeBulkCellValue(value: unknown): BulkCellValue {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value;
  if (Buffer.isBuffer(value)) return value;
  return JSON.stringify(value);
}

function toNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function truncateString(value: string, maxLength?: number): string {
  if (!maxLength || value.length <= maxLength) return value;
  return value.slice(0, maxLength);
}

function toNullableInt(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.trunc(parsed);
}

function toNullableBigInt(value: unknown): number | null {
  return toNullableInt(value);
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return null;
  return parsed;
}

function toNullableBoolean(value: unknown): boolean | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const text = String(value).trim().toLowerCase();
  if (["1", "true", "t", "yes", "y", "s", "si"].includes(text)) return true;
  if (["0", "false", "f", "no", "n", "x"].includes(text)) return false;
  return null;
}

function toSqlDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toNullableDateIso(value: unknown): string | null {
  const date = toSqlDate(value);
  return date ? date.toISOString() : null;
}

function canonicalKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function getFirstValue(row: Record<string, unknown>, ...keys: string[]): unknown {
  const lookup = new Map<string, unknown>();
  for (const [key, value] of Object.entries(row)) {
    lookup.set(canonicalKey(key), value);
  }
  for (const key of keys) {
    const found = lookup.get(canonicalKey(key));
    if (found !== undefined) return found;
  }
  return undefined;
}

function getValueByPath(source: unknown, path: string): unknown {
  const parts = path.split(".");

  const resolve = (current: unknown, remaining: string[]): unknown => {
    if (remaining.length === 0) return current;
    if (current === null || current === undefined) return undefined;

    if (Array.isArray(current)) {
      for (const item of current) {
        const found = resolve(item, remaining);
        if (found !== undefined && found !== null && found !== "") return found;
      }
      return undefined;
    }

    if (typeof current !== "object") return undefined;

    const [part, ...rest] = remaining;
    const asRecord = current as Record<string, unknown>;
    const directKey = Object.prototype.hasOwnProperty.call(asRecord, part) ? part : null;
    const matchedKey =
      directKey ??
      Object.keys(asRecord).find((key) => canonicalKey(key) === canonicalKey(part)) ??
      null;

    if (!matchedKey) return undefined;
    return resolve(asRecord[matchedKey], rest);
  };

  return resolve(source, parts);
}

function getFirstPathValue(row: Record<string, unknown>, ...paths: string[]): unknown {
  for (const path of paths) {
    const value = getValueByPath(row, path);
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}

function getArticleCodeValue(row: Record<string, unknown>): string | null {
  const candidatePaths = [
    "codiceArticoloMG",
    "codice_articolo",
    "codiceArticolo",
    "codice",
    "codiceArticoloMG.codice",
    "codiceArticoloMG.codiceArticolo",
    "articolo.codiceArticoloMG",
    "articolo.codiceArticolo",
    "articolo.codice",
    "datoDescrizione.codArtMg66",
    "datoDescrizione.codiceArticoloMG",
    "datoDescrizione.codiceArticolo",
    "datiDescrizione.codArtMg66",
    "datiDescrizione.codiceArticoloMG",
    "datiDescrizione.codiceArticolo",
  ];

  for (const path of candidatePaths) {
    const value = getFirstPathValue(row, path);
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    }
    if (typeof value === "number" || typeof value === "boolean") {
      const text = String(value).trim();
      if (text) return text;
    }
  }

  return null;
}

function jsonPathExpr(path: string): string {
  const escapedPath = path.replace(/'/g, "''");
  return `jsonb_path_query_first(raw_json::jsonb, '${escapedPath}') #>> '{}'`;
}

function buildArticleCodeSqlExpression(columnName = "codice_articolo"): string {
  return [
    `NULLIF(TRIM(${columnName}), '')`,
    "raw_json::jsonb->>'codiceArticoloMG'",
    "raw_json::jsonb->>'codice_articolo'",
    "raw_json::jsonb->>'codiceArticolo'",
    "raw_json::jsonb->>'codice'",
    jsonPathExpr("$.codiceArticoloMG.codice"),
    jsonPathExpr("$.codiceArticoloMG.codiceArticolo"),
    jsonPathExpr("$.datoDescrizione[0].codArtMg66"),
    jsonPathExpr("$.datoDescrizione[0].codiceArticoloMG"),
    jsonPathExpr("$.datoDescrizione[0].codiceArticolo"),
  ].join(", ");
}

function getResourceConfig(resource: SyncResource): ResourceConfig {
  return RESOURCE_CONFIGS[resource];
}

function getTableName(resource: SyncResource): string {
  return getResourceConfig(resource).tableName;
}

function toSqlLikeValue(value: string): string {
  return `%${value.replace(/[%_\\]/g, "\\$&")}%`;
}

function buildResourceFilterDescriptors(resource: SyncResource, filters: Record<string, string>): PgFilterDescriptor[] {
  const descriptors: PgFilterDescriptor[] = [];

  const addLike = (column: string, rawValue: string) => {
    const param = descriptors.length + 1;
    descriptors.push({
      clause: `${column} ILIKE $${param} ESCAPE '\\'`,
      value: toSqlLikeValue(rawValue),
    });
  };

  const addEqInt = (column: string, rawValue: string) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    const param = descriptors.length + 1;
    descriptors.push({
      clause: `${column} = $${param}`,
      value: Math.trunc(parsed),
    });
  };

  for (const [key, raw] of Object.entries(filters)) {
    const value = raw.trim();
    if (!value) continue;
    const normalizedKey = key.toLowerCase();

    if (resource === "clienti" || resource === "fornitori") {
      if (normalizedKey === "clifor") {
        addEqInt("cli_for", value);
        continue;
      }
      if (normalizedKey === "nome") {
        addLike("ragione_sociale", value);
        continue;
      }
      if (normalizedKey === "partitaiva") {
        addLike("piva", value);
        continue;
      }
      if (normalizedKey === "citta") {
        addLike("citta", value);
        continue;
      }
    }

    if (resource === "articoli") {
      if (normalizedKey === "codicearticolomg" || normalizedKey === "codice_articolo") {
        addLike(`COALESCE(${buildArticleCodeSqlExpression("codice_articolo")})`, value);
        continue;
      }
      if (normalizedKey === "descrizione") {
        addLike("descrizione", value);
        continue;
      }
    }

    if (resource === "ordini") {
      if (normalizedKey === "numreg") {
        addEqInt("num_reg", value);
        continue;
      }
      if (normalizedKey === "numdoc") {
        addLike("num_doc", value);
        continue;
      }
      if (normalizedKey === "tipodoc") {
        addLike("tipo_doc", value);
        continue;
      }
      if (normalizedKey === "sezdoc") {
        addLike("sez_doc", value);
        continue;
      }
      if (normalizedKey === "cliforfatt") {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) {
          const param = descriptors.length + 1;
          descriptors.push({
            clause: `(cli_for_fatt = $${param} OR (
              cli_for_fatt IS NULL AND
              CASE
                WHEN NULLIF(TRIM(COALESCE(
                  raw_json::jsonb->>'cliforfatt',
                  raw_json::jsonb->>'cliForFatt',
                  raw_json::jsonb->>'cli_for_fatt',
                  raw_json::jsonb#>>'{clienteFornitoreMG,cliFor}'
                )), '') ~ '^[0-9]+$'
                THEN NULLIF(TRIM(COALESCE(
                  raw_json::jsonb->>'cliforfatt',
                  raw_json::jsonb->>'cliForFatt',
                  raw_json::jsonb->>'cli_for_fatt',
                  raw_json::jsonb#>>'{clienteFornitoreMG,cliFor}'
                )), '')::bigint
                ELSE NULL
              END = $${param}
            ))`,
            value: Math.trunc(parsed),
          });
        }
        continue;
      }
      if (normalizedKey === "clifordest") {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) {
          const param = descriptors.length + 1;
          descriptors.push({
            clause: `(cli_for_dest = $${param} OR (
              cli_for_dest IS NULL AND
              CASE
                WHEN NULLIF(TRIM(COALESCE(
                  raw_json::jsonb->>'cliForDest',
                  raw_json::jsonb->>'clifordest',
                  raw_json::jsonb->>'cli_for_dest',
                  raw_json::jsonb#>>'{clienteFornitoreMG,cliFor}'
                )), '') ~ '^[0-9]+$'
                THEN NULLIF(TRIM(COALESCE(
                  raw_json::jsonb->>'cliForDest',
                  raw_json::jsonb->>'clifordest',
                  raw_json::jsonb->>'cli_for_dest',
                  raw_json::jsonb#>>'{clienteFornitoreMG,cliFor}'
                )), '')::bigint
                ELSE NULL
              END = $${param}
            ))`,
            value: Math.trunc(parsed),
          });
        }
        continue;
      }
      if (normalizedKey === "nomeparty") {
        const param = descriptors.length + 1;
        descriptors.push({
          clause: `(
            raw_json::jsonb#>>'{clienteFornitoreMG,anagrafica,ragioneSociale}' ILIKE $${param} ESCAPE '\\' OR
            raw_json::jsonb#>>'{clienteFornitoreMG,ragioneSociale}' ILIKE $${param} ESCAPE '\\' OR
            raw_json::jsonb#>>'{anagrafica,ragioneSociale}' ILIKE $${param} ESCAPE '\\' OR
            raw_json::jsonb->>'ragioneSociale' ILIKE $${param} ESCAPE '\\'
          )`,
          value: toSqlLikeValue(value),
        });
        continue;
      }
    }

    if (resource === "righeOrdine") {
      if (normalizedKey === "numreg") {
        addEqInt("num_reg", value);
        continue;
      }
      if (normalizedKey === "codartmg66" || normalizedKey === "codarticolo" || normalizedKey === "codicearticolo") {
        addLike("cod_articolo", value);
        continue;
      }
      if (normalizedKey === "descart" || normalizedKey === "descrizione") {
        addLike("descrizione", value);
        continue;
      }
    }
  }

  return descriptors;
}

function buildResourceTableDefinition(resource: SyncResource, schema: string): string {
  const config = getResourceConfig(resource);
  const qualifiedTable = qualifiedName(schema, config.tableName);
  const columns = config.ddlColumns.map((line) => `  ${line}`).join(",\n");
  const indexes = config.indexStatements
    .map((statement) => statement.replace("{table}", qualifiedTable))
    .join("\n");

  return [
    `CREATE TABLE IF NOT EXISTS ${qualifiedTable} (`,
    columns,
    ');',
    indexes,
  ].join("\n");
}

function buildSyncSchemaSql(schema: string): string {
  const resourceSeeds = RESOURCE_ORDER.map(
    (resource) =>
      `INSERT INTO ${qualifiedName(schema, 'sync_resource_meta')} (resource, updated_at, row_count, updated_on)\nVALUES ('${resource}', NULL, 0, CURRENT_TIMESTAMP)\nON CONFLICT (resource) DO NOTHING;`
  );

  const resourceTables = RESOURCE_ORDER.map((resource) => buildResourceTableDefinition(resource, schema));

  return [
    `CREATE SCHEMA IF NOT EXISTS ${q(schema)};`,
    '',
    `CREATE TABLE IF NOT EXISTS ${qualifiedName(schema, 'sync_jobs')} (`,
    '  id VARCHAR(80) NOT NULL PRIMARY KEY,',
    '  status VARCHAR(20) NOT NULL,',
    '  phase VARCHAR(50) NOT NULL,',
    '  progress_pct INTEGER NOT NULL DEFAULT 0,',
    '  processed INTEGER NOT NULL DEFAULT 0,',
    '  inserted INTEGER NOT NULL DEFAULT 0,',
    '  updated INTEGER NOT NULL DEFAULT 0,',
    '  errors INTEGER NOT NULL DEFAULT 0,',
    '  started_at TIMESTAMPTZ NOT NULL,',
    '  updated_at TIMESTAMPTZ NULL,',
    '  ended_at TIMESTAMPTZ NULL,',
    '  message VARCHAR(4000) NULL',
    ');',
    `CREATE INDEX IF NOT EXISTS ix_sync_jobs_status_started ON ${qualifiedName(schema, 'sync_jobs')}(status, started_at DESC);`,
    '',
    `CREATE TABLE IF NOT EXISTS ${qualifiedName(schema, 'sync_meta')} (`,
    '  id INTEGER NOT NULL PRIMARY KEY CHECK (id = 1),',
    '  last_sync_at TIMESTAMPTZ NULL,',
    '  last_success_at TIMESTAMPTZ NULL,',
    '  last_job_id VARCHAR(80) NULL,',
    '  last_status VARCHAR(20) NULL,',
    '  message VARCHAR(4000) NULL,',
    '  updated_at TIMESTAMPTZ NULL',
    ');',
    `INSERT INTO ${qualifiedName(schema, 'sync_meta')} (id, updated_at) VALUES (1, CURRENT_TIMESTAMP) ON CONFLICT (id) DO NOTHING;`,
    '',
    `CREATE TABLE IF NOT EXISTS ${qualifiedName(schema, 'sync_resource_meta')} (`,
    '  resource VARCHAR(50) NOT NULL PRIMARY KEY,',
    '  updated_at TIMESTAMPTZ NULL,',
    '  row_count INTEGER NOT NULL DEFAULT 0,',
    '  updated_on TIMESTAMPTZ NULL',
    ');',
    ...resourceSeeds,
    '',
    ...resourceTables,
  ].join('\n');
}

function assertPgEnv(): void {
  const missing: string[] = [];
  if (!PG_HOST) missing.push('PG_HOST');
  if (!PG_DATABASE) missing.push('PG_DATABASE');
  if (!PG_USER) missing.push('PG_USER');
  if (!PG_PASSWORD) missing.push('PG_PASSWORD');
  if (!PG_SCHEMA) missing.push('PG_SCHEMA');
  if (!Number.isFinite(PG_PORT) || PG_PORT <= 0) missing.push('PG_PORT');
  if (missing.length > 0) {
    throw new Error(`Configurazione PostgreSQL mancante/non valida: ${missing.join(', ')}`);
  }
}

async function getPool(): Promise<PgPool> {
  assertPgEnv();
  if (pool) return pool;
  if (poolPromise) return poolPromise;

  poolPromise = (async () => {
    const nextPool = new pg.Pool({
      host: PG_HOST,
      port: PG_PORT,
      database: PG_DATABASE,
      user: PG_USER,
      password: PG_PASSWORD,
      max: Number.isFinite(PG_POOL_MAX) ? Math.max(1, Math.floor(PG_POOL_MAX)) : 10,
      idleTimeoutMillis: Number.isFinite(PG_POOL_IDLE_TIMEOUT_MS) ? Math.max(1000, Math.floor(PG_POOL_IDLE_TIMEOUT_MS)) : 30000,
      statement_timeout: Number.isFinite(PG_STATEMENT_TIMEOUT_MS) ? Math.max(1000, Math.floor(PG_STATEMENT_TIMEOUT_MS)) : 300000,
    });
    await nextPool.query('SELECT 1');
    pool = nextPool;
    return nextPool;
  })().catch((error) => {
    pool = null;
    poolPromise = null;
    throw error;
  });

  return poolPromise;
}

async function ensureSchema(): Promise<void> {
  if (ensureSchemaPromise) return ensureSchemaPromise;

  ensureSchemaPromise = (async () => {
    const connection = await getPool();
    await connection.query(buildSyncSchemaSql(PG_SCHEMA));
  })().catch((error) => {
    ensureSchemaPromise = null;
    throw error;
  });

  return ensureSchemaPromise;
}

async function withReadyDb<T>(callback: (pool: PgPool) => Promise<T>): Promise<T> {
  await ensureSchema();
  const connection = await getPool();
  return callback(connection);
}

async function runQuery<T extends pg.QueryResultRow = Record<string, unknown>>(query: string, params?: unknown[]): Promise<T[]> {
  return withReadyDb(async (connection) => {
    const result = await connection.query<T>(query, params ?? []);
    return result.rows ?? [];
  });
}

function serializeJob(job: SyncJob): Record<string, unknown> {
  return {
    id: job.id,
    status: job.status,
    phase: job.phase,
    progress_pct: job.progressPct,
    processed: job.processed,
    inserted: job.inserted,
    updated: job.updated,
    errors: job.errors,
    started_at: toSqlDate(job.startedAt) ?? new Date(job.startedAt),
    updated_at: toSqlDate(job.updatedAt ?? null),
    ended_at: toSqlDate(job.endedAt ?? null),
    message: job.message ?? null,
  };
}

function deserializeJob(row: Record<string, unknown>): SyncJob {
  return {
    id: String(row.id),
    status: (toNullableString(row.status) as SyncJob['status']) ?? 'queued',
    phase: (toNullableString(row.phase) as SyncJob['phase']) ?? 'idle',
    progressPct: toNullableInt(row.progress_pct) ?? 0,
    processed: toNullableInt(row.processed) ?? 0,
    inserted: toNullableInt(row.inserted) ?? 0,
    updated: toNullableInt(row.updated) ?? 0,
    errors: toNullableInt(row.errors) ?? 0,
    startedAt: toNullableDateIso(row.started_at) ?? new Date().toISOString(),
    updatedAt: toNullableDateIso(row.updated_at) ?? undefined,
    endedAt: toNullableDateIso(row.ended_at) ?? undefined,
    message: toNullableString(row.message) ?? undefined,
  };
}

async function getSyncMetaRow(): Promise<SyncMeta> {
  const metaRows = await runQuery<Record<string, unknown>>(
    `SELECT id, last_sync_at, last_success_at, last_job_id, last_status, message
     FROM ${qualifiedName(PG_SCHEMA, 'sync_meta')}
     WHERE id = 1
     LIMIT 1`
  );

  const resourceRows = await runQuery<Record<string, unknown>>(
    `SELECT resource, updated_at, row_count
     FROM ${qualifiedName(PG_SCHEMA, 'sync_resource_meta')}
     ORDER BY resource ASC`
  );

  const row = metaRows[0] ?? null;
  const resources = createEmptyResourceMeta();
  for (const resourceRow of resourceRows) {
    const resource = String(resourceRow.resource) as SyncResource;
    if (!Object.prototype.hasOwnProperty.call(resources, resource)) continue;
    resources[resource] = {
      updatedAt: toNullableDateIso(resourceRow.updated_at),
      count: toNullableInt(resourceRow.row_count) ?? 0,
    };
  }

  return {
    lastSyncAt: toNullableDateIso(row?.last_sync_at),
    lastSuccessAt: toNullableDateIso(row?.last_success_at),
    lastJobId: toNullableString(row?.last_job_id),
    lastStatus: (toNullableString(row?.last_status) as SyncMeta['lastStatus']) ?? null,
    message: toNullableString(row?.message),
    resources,
  };
}

async function upsertSyncMeta(meta: SyncMeta): Promise<void> {
  await withReadyDb(async (connection) => {
    await connection.query(
      `INSERT INTO ${qualifiedName(PG_SCHEMA, 'sync_meta')}
       (id, last_sync_at, last_success_at, last_job_id, last_status, message, updated_at)
       VALUES (1, $1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
       ON CONFLICT (id) DO UPDATE SET
         last_sync_at = EXCLUDED.last_sync_at,
         last_success_at = EXCLUDED.last_success_at,
         last_job_id = EXCLUDED.last_job_id,
         last_status = EXCLUDED.last_status,
         message = EXCLUDED.message,
         updated_at = CURRENT_TIMESTAMP`,
      [
        toSqlDate(meta.lastSyncAt),
        toSqlDate(meta.lastSuccessAt),
        toNullableString(meta.lastJobId),
        toNullableString(meta.lastStatus),
        toNullableString(meta.message),
      ]
    );
  });
}

async function upsertResourceMeta(resource: SyncResource, updatedAt: string | null, count: number): Promise<void> {
  await withReadyDb(async (connection) => {
    await connection.query(
      `INSERT INTO ${qualifiedName(PG_SCHEMA, 'sync_resource_meta')}
       (resource, updated_at, row_count, updated_on)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
       ON CONFLICT (resource) DO UPDATE SET
         updated_at = EXCLUDED.updated_at,
         row_count = EXCLUDED.row_count,
         updated_on = CURRENT_TIMESTAMP`,
      [resource, toSqlDate(updatedAt), count]
    );
  });
}

async function readResourceRows(resource: SyncResource): Promise<Record<string, unknown>[]> {
  const tableName = getTableName(resource);
  const rows = await runQuery<Record<string, unknown>>(
    `SELECT row_id, updated_at, raw_json
     FROM ${qualifiedName(PG_SCHEMA, tableName)}
     ORDER BY row_id ASC`
  );

  return rows.map((row) => {
    const rawJson = toNullableString(row.raw_json);
    if (rawJson) {
      try {
        const parsed = JSON.parse(rawJson) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
      }
    }

    const fallback = { ...row };
    delete (fallback as Record<string, unknown>).row_id;
    delete (fallback as Record<string, unknown>).raw_json;
    return fallback as Record<string, unknown>;
  });
}

async function insertBatch(client: PgClient, resource: SyncResource, rows: Record<string, unknown>[], syncTime: string): Promise<void> {
  if (rows.length === 0) return;
  const config = getResourceConfig(resource);
  const columnNames = config.bulkColumns.map((column) => column.name);
  const columnsSql = columnNames.map((name) => q(name)).join(', ');

  for (let start = 0; start < rows.length; start += INSERT_BATCH_SIZE) {
    const batch = rows.slice(start, start + INSERT_BATCH_SIZE);
    const values: unknown[] = [];

    const tupleSql = batch
      .map((row, rowIndex) => {
        const normalized = config.normalizeRow(row, syncTime);
        const placeholders = config.bulkColumns.map((column, colIndex) => {
          const raw = normalized[column.name];
          let value = raw;
          if (typeof value === 'string' && column.maxLength) {
            value = truncateString(value, column.maxLength);
          }
          values.push(normalizeBulkCellValue(value));
          return `$${rowIndex * config.bulkColumns.length + colIndex + 1}`;
        });
        return `(${placeholders.join(', ')})`;
      })
      .join(', ');

    await client.query(
      `INSERT INTO ${qualifiedName(PG_SCHEMA, config.tableName)} (${columnsSql})
       VALUES ${tupleSql}`,
      values
    );
  }
}

async function replaceResourceRows(resource: SyncResource, rows: Record<string, unknown>[], syncTime: string): Promise<void> {
  await withReadyDb(async (connection) => {
    const client = await connection.connect();
    try {
      await client.query('BEGIN');
      await client.query(`DELETE FROM ${qualifiedName(PG_SCHEMA, getResourceConfig(resource).tableName)}`);
      await insertBatch(client, resource, rows, syncTime);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  });
}

async function truncateResourceTable(resource: SyncResource): Promise<void> {
  await withReadyDb(async (connection) => {
    await connection.query(`DELETE FROM ${qualifiedName(PG_SCHEMA, getResourceConfig(resource).tableName)}`);
  });
}

async function appendResourceRows(resource: SyncResource, rows: Record<string, unknown>[], syncTime: string): Promise<void> {
  if (rows.length === 0) return;

  await withReadyDb(async (connection) => {
    const client = await connection.connect();
    try {
      await client.query('BEGIN');
      await insertBatch(client, resource, rows, syncTime);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  });
}

async function readResourceMeta(resource: SyncResource): Promise<{ updatedAt: string | null; count: number }> {
  const rows = await runQuery<Record<string, unknown>>(
    `SELECT updated_at, row_count
     FROM ${qualifiedName(PG_SCHEMA, 'sync_resource_meta')}
     WHERE resource = $1`,
    [resource]
  );
  const row = rows[0];
  return {
    updatedAt: row ? toNullableDateIso(row.updated_at) : null,
    count: row ? toNullableInt(row.row_count) ?? 0 : 0,
  };
}

export async function readLocalData(resource: SyncResource): Promise<LocalResourceSnapshot> {
  const rows = await readResourceRows(resource);
  const meta = await readResourceMeta(resource);
  return {
    resource,
    updatedAt: meta.updatedAt ?? extractLatestUpdatedAt(rows),
    count: meta.count || rows.length,
    rows,
  };
}

export async function queryLocalResource(
  resource: SyncResource,
  filters: Record<string, string>,
  pageNumber: number,
  pageSize: number
): Promise<{ resource: SyncResource; count: number; updatedAt: string | null; data: Record<string, unknown>[] }> {
  const safePageNumber = Math.max(0, Math.floor(pageNumber));
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const offset = safePageNumber * safePageSize;
  const tableName = qualifiedName(PG_SCHEMA, getTableName(resource));
  const descriptors = buildResourceFilterDescriptors(resource, filters);
  const whereClause = descriptors.length > 0 ? `WHERE ${descriptors.map((d) => d.clause).join(' AND ')}` : '';
  const whereParams = descriptors.map((d) => d.value);

  return withReadyDb(async (connection) => {
    const dataSql =
      resource === 'ordini'
        ? `SELECT row_id, updated_at, raw_json, cli_for_fatt, cli_for_dest
           FROM ${tableName}
           ${whereClause}
           ORDER BY row_id
           LIMIT $${whereParams.length + 1} OFFSET $${whereParams.length + 2}`
        : `SELECT row_id, updated_at, raw_json
           FROM ${tableName}
           ${whereClause}
           ORDER BY row_id
           LIMIT $${whereParams.length + 1} OFFSET $${whereParams.length + 2}`;

    const [countResult, dataResult, meta] = await Promise.all([
      connection.query<{ total_count: string | number }>(
        `SELECT COUNT(1) AS total_count FROM ${tableName} ${whereClause}`,
        whereParams
      ),
      connection.query<Record<string, unknown>>(dataSql, [...whereParams, safePageSize, offset]),
      readResourceMeta(resource),
    ]);

    const total = Number(countResult.rows?.[0]?.total_count ?? 0);

    const rows = (dataResult.rows ?? []).map((rec) => {
      const rawJson = toNullableString(rec.raw_json);
      if (rawJson) {
        try {
          const parsed = JSON.parse(rawJson) as unknown;
          if (parsed && typeof parsed === 'object') {
            const parsedRecord = parsed as Record<string, unknown>;
            if (resource === 'ordini') {
              if (rec.cli_for_fatt != null) parsedRecord._cliForFatt = Number(rec.cli_for_fatt);
              if (rec.cli_for_dest != null) parsedRecord._cliForDest = Number(rec.cli_for_dest);
            }
            return parsedRecord;
          }
        } catch {
        }
      }
      return rec;
    });

    return {
      resource,
      count: total,
      updatedAt: meta.updatedAt,
      data: rows,
    };
  });
}

export async function readAllLocalData(): Promise<LocalDataFile> {
  const snapshots = await Promise.all(RESOURCE_ORDER.map(async (resource) => [resource, await readLocalData(resource)] as const));
  const resources = Object.fromEntries(snapshots) as LocalDataFile['resources'];
  const updatedAt = snapshots.reduce<string | null>((latest, [, snapshot]) => {
    if (!snapshot.updatedAt) return latest;
    if (!latest || snapshot.updatedAt > latest) return snapshot.updatedAt;
    return latest;
  }, null);

  return { updatedAt, resources };
}

export async function writeLocalResource(resource: SyncResource, rows: Record<string, unknown>[], syncTime = new Date().toISOString()): Promise<LocalResourceSnapshot> {
  await replaceResourceRows(resource, rows, syncTime);
  await upsertResourceMeta(resource, syncTime, rows.length);

  const currentMeta = await getLastSyncInfo();
  await upsertSyncMeta({ ...currentMeta, lastSyncAt: syncTime });

  return { resource, updatedAt: syncTime, count: rows.length, rows };
}

export async function writeLocalResourceChunked(
  resource: SyncResource,
  rowBatch: Record<string, unknown>[],
  syncTime: string,
  mode: 'truncate' | 'append' | 'finalize'
): Promise<void> {
  if (mode === 'truncate') {
    await truncateResourceTable(resource);
  } else if (mode === 'append') {
    await appendResourceRows(resource, rowBatch, syncTime);
  } else if (mode === 'finalize') {
    await upsertResourceMeta(resource, syncTime, rowBatch.length > 0 ? rowBatch.length : 0);
    const currentMeta = await getLastSyncInfo();
    await upsertSyncMeta({ ...currentMeta, lastSyncAt: syncTime });
  }
}

export async function getLastSyncInfo(): Promise<SyncMeta> {
  try {
    return await withReadyDb(async () => getSyncMetaRow());
  } catch {
    return EMPTY_META();
  }
}

export async function updateSyncMeta(partial: Partial<SyncMeta>): Promise<SyncMeta> {
  const current = await getLastSyncInfo();
  const next: SyncMeta = {
    ...current,
    ...partial,
    resources: {
      ...current.resources,
      ...(partial.resources ?? {}),
    },
  };

  await upsertSyncMeta(next);

  if (partial.resources) {
    for (const [resource, value] of Object.entries(partial.resources) as Array<[SyncResource, { updatedAt: string | null; count: number }]>) {
      await upsertResourceMeta(resource, value.updatedAt, value.count);
    }
  }

  return next;
}

export async function getSyncJob(jobId: string): Promise<SyncJob | null> {
  const rows = await runQuery<Record<string, unknown>>(
    `SELECT id, status, phase, progress_pct, processed, inserted, updated, errors, started_at, updated_at, ended_at, message
     FROM ${qualifiedName(PG_SCHEMA, 'sync_jobs')}
     WHERE id = $1`,
    [jobId]
  );

  const job = rows[0] ? deserializeJob(rows[0]) : null;
  if (job) {
    jobCache.set(jobId, job);
  } else {
    jobCache.delete(jobId);
  }
  return job;
}

export async function listSyncJobs(limit = 20): Promise<SyncJob[]> {
  const safeLimit = Math.max(1, Math.floor(limit));
  const rows = await runQuery<Record<string, unknown>>(
    `SELECT id, status, phase, progress_pct, processed, inserted, updated, errors, started_at, updated_at, ended_at, message
     FROM ${qualifiedName(PG_SCHEMA, 'sync_jobs')}
     ORDER BY started_at DESC, updated_at DESC, id DESC
     LIMIT $1`,
    [safeLimit]
  );
  return rows.map((row) => deserializeJob(row));
}

export async function saveSyncJob(job: SyncJob): Promise<SyncJob> {
  const normalizedJob: SyncJob = { ...job, updatedAt: new Date().toISOString() };

  const values = serializeJob(normalizedJob);
  await withReadyDb(async (connection) => {
    await connection.query(
      `INSERT INTO ${qualifiedName(PG_SCHEMA, 'sync_jobs')}
       (id, status, phase, progress_pct, processed, inserted, updated, errors, started_at, updated_at, ended_at, message)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (id) DO UPDATE SET
         status = EXCLUDED.status,
         phase = EXCLUDED.phase,
         progress_pct = EXCLUDED.progress_pct,
         processed = EXCLUDED.processed,
         inserted = EXCLUDED.inserted,
         updated = EXCLUDED.updated,
         errors = EXCLUDED.errors,
         started_at = EXCLUDED.started_at,
         updated_at = EXCLUDED.updated_at,
         ended_at = EXCLUDED.ended_at,
         message = EXCLUDED.message`,
      [
        values.id,
        values.status,
        values.phase,
        values.progress_pct,
        values.processed,
        values.inserted,
        values.updated,
        values.errors,
        values.started_at,
        values.updated_at,
        values.ended_at,
        values.message,
      ]
    );
  });

  jobCache.set(normalizedJob.id, normalizedJob);
  return normalizedJob;
}

export async function patchSyncJob(jobId: string, patch: Partial<SyncJob>): Promise<SyncJob | null> {
  const current = await getSyncJob(jobId);
  if (!current) return null;
  return saveSyncJob({ ...current, ...patch });
}

export function clearJobCache(): void {
  jobCache = new Map<string, SyncJob>();
}

function extractLatestUpdatedAt(rows: Record<string, unknown>[]): string | null {
  let latest: string | null = null;
  for (const row of rows) {
    const value = toNullableDateIso(getFirstValue(row, 'updated_at', 'updatedAt'));
    if (!value) continue;
    if (!latest || value > latest) latest = value;
  }
  return latest;
}

export async function clearAllSyncData(): Promise<{ deletedJobs: number; deletedRows: number; tablesCleared: string[] }> {
  await ensureSchema();
  const connection = await getPool();

  const tablesToClear = ['sync_jobs', ...RESOURCE_ORDER.map((r) => getResourceConfig(r).tableName)];

  let deletedJobs = 0;
  let deletedRows = 0;

  const client = await connection.connect();
  try {
    await client.query('BEGIN');

    for (const table of tablesToClear) {
      const qualifiedTable = qualifiedName(PG_SCHEMA, table);
      const result = await client.query(`DELETE FROM ${qualifiedTable}`);
      const count = result.rowCount ?? 0;
      if (table === 'sync_jobs') {
        deletedJobs = count;
      } else {
        deletedRows += count;
      }
    }

    await client.query(
      `UPDATE ${qualifiedName(PG_SCHEMA, 'sync_meta')}
       SET last_sync_at = NULL,
           last_success_at = NULL,
           last_job_id = NULL,
           last_status = NULL,
           message = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 1`
    );

    await client.query(
      `UPDATE ${qualifiedName(PG_SCHEMA, 'sync_resource_meta')}
       SET updated_at = NULL,
           row_count = 0,
           updated_on = CURRENT_TIMESTAMP`
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  clearJobCache();

  return {
    deletedJobs,
    deletedRows,
    tablesCleared: tablesToClear,
  };
}
