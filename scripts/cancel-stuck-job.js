const { Pool } = require('pg');

const host = process.env.PG_HOST || 'localhost';
const port = Number(process.env.PG_PORT || '5432');
const database = process.env.PG_DATABASE || 'tsapi_localcache';
const user = process.env.PG_USER || 'tsapi_app';
const password = process.env.PG_PASSWORD || 'TsApiLocal2026!';
const schema = process.env.PG_SCHEMA || 'app_cache';

const jobId = process.argv[2] || 'sync_1774886027587';

async function cancelStuckJob() {
  const pool = new Pool({ host, port, database, user, password });
  const client = await pool.connect();

  try {
    const statusResult = await client.query(
      `SELECT status, phase, progress_pct, started_at, message
       FROM ${schema}.sync_jobs
       WHERE id = $1`,
      [jobId]
    );

    if (statusResult.rows.length === 0) {
      console.log(`Job ${jobId} not found`);
      return;
    }

    console.log('Current job:', statusResult.rows[0]);

    await client.query(
      `UPDATE ${schema}.sync_jobs
       SET status = 'cancelled',
           phase = 'idle',
           progress_pct = 100,
           ended_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP,
           message = 'Sincronizzazione annullata per riavvio'
       WHERE id = $1`,
      [jobId]
    );

    const verifyResult = await client.query(
      `SELECT status, phase, ended_at
       FROM ${schema}.sync_jobs
       WHERE id = $1`,
      [jobId]
    );

    console.log('Updated job:', verifyResult.rows[0]);
  } finally {
    client.release();
    await pool.end();
  }
}

cancelStuckJob().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
