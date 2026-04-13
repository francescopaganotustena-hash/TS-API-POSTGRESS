const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.PG_HOST || 'localhost',
  port: Number(process.env.PG_PORT || '5432'),
  database: process.env.PG_DATABASE || 'tsapi_localcache',
  user: process.env.PG_USER || 'tsapi_app',
  password: process.env.PG_PASSWORD || 'TsApiLocal2026!',
});

const schema = process.env.PG_SCHEMA || 'app_cache';

async function main() {
  const client = await pool.connect();
  try {
    const clientiResult = await client.query(
      `SELECT cli_for, id_cli_for, ragione_sociale FROM ${schema}.cache_clienti WHERE ragione_sociale ILIKE '%MARINCO%'`
    );
    console.log('=== CLIENTI MARINCO ===');
    console.log(JSON.stringify(clientiResult.rows, null, 2));

    const fatturaResult = await client.query(
      `SELECT num_reg, num_doc, tipo_doc, cli_for_fatt, cli_for_dest, raw_json
       FROM ${schema}.cache_ordini
       WHERE num_reg = 202000000031`
    );
    console.log('\n=== FATTURA 2/MA (RAW JSON) ===');
    if (fatturaResult.rows.length > 0) {
      const row = fatturaResult.rows[0];
      console.log('num_reg:', row.num_reg);
      console.log('num_doc:', row.num_doc);
      console.log('tipo_doc:', row.tipo_doc);
      console.log('cli_for_fatt:', row.cli_for_fatt);
      console.log('cli_for_dest:', row.cli_for_dest);
      try {
        const parsed = JSON.parse(row.raw_json);
        console.log('\n--- PARSED JSON ---');
        console.log('clienteFornitoreMG:', JSON.stringify(parsed.clienteFornitoreMG, null, 2));
      } catch (e) {
        console.log('Error parsing JSON:', e.message);
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Error:', error.message);
  process.exit(1);
});
