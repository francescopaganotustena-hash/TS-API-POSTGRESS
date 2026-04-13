const { Pool } = require('pg');

const host = process.env.PG_HOST || 'localhost';
const port = Number(process.env.PG_PORT || '5432');
const database = process.env.PG_DATABASE || 'tsapi_localcache';
const user = process.env.PG_USER || 'tsapi_app';
const password = process.env.PG_PASSWORD || 'TsApiLocal2026!';
const schema = process.env.PG_SCHEMA || 'app_cache';

const pool = new Pool({ host, port, database, user, password });

async function verifyDatabase() {
  const client = await pool.connect();
  try {
    console.log('Connecting to PostgreSQL...');

    const tables = await client.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = $1
       ORDER BY table_name`,
      [schema]
    );

    console.log('\nTables:');
    for (const row of tables.rows) {
      console.log(`- ${row.table_name}`);
    }

    const counts = await client.query(
      `SELECT 'cache_clienti' AS table_name, COUNT(*)::bigint AS row_count FROM ${schema}.cache_clienti
       UNION ALL
       SELECT 'cache_fornitori', COUNT(*)::bigint FROM ${schema}.cache_fornitori
       UNION ALL
       SELECT 'cache_articoli', COUNT(*)::bigint FROM ${schema}.cache_articoli
       UNION ALL
       SELECT 'cache_ordini', COUNT(*)::bigint FROM ${schema}.cache_ordini
       UNION ALL
       SELECT 'cache_righe_ordine', COUNT(*)::bigint FROM ${schema}.cache_righe_ordine`
    );

    console.log('\nRow counts:');
    for (const row of counts.rows) {
      console.log(`- ${row.table_name}: ${row.row_count}`);
    }

    const meta = await client.query(
      `SELECT last_sync_at, last_success_at, last_job_id, last_status
       FROM ${schema}.sync_meta
       WHERE id = 1`
    );

    console.log('\nSync meta:');
    console.log(meta.rows[0] || 'not found');

    const indexes = await client.query(
      `SELECT indexname
       FROM pg_indexes
       WHERE schemaname = $1
       ORDER BY indexname`,
      [schema]
    );

    console.log('\nIndexes:');
    for (const row of indexes.rows) {
      console.log(`- ${row.indexname}`);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

verifyDatabase().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
