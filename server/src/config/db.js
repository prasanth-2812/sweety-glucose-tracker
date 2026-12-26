const { Pool, types } = require('pg');
const env = require('./env');

// Return PostgreSQL DATE values (OID 1082) as raw YYYY-MM-DD strings
// to avoid accidental timezone shifts during Date object conversion.
const PG_DATE_OID = 1082;
types.setTypeParser(PG_DATE_OID, (value) => value);

const DEFAULT_POOL_CONFIG = {
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
};

let pool = null;

function createPool(connectionString) {
  if (!connectionString) {
    throw new Error('Database connection string is not configured');
  }

  const nextPool = new Pool({
    connectionString,
    ...DEFAULT_POOL_CONFIG,
  });

  nextPool.on('error', (error) => {
    // Log only error code/type to avoid exposing connection strings or credentials.
    console.error('Unexpected idle PostgreSQL client error:', error.code || error.name);
  });

  return nextPool;
}

function getPool() {
  if (!pool) {
    pool = createPool(env.databaseUrl);
  }
  return pool;
}

async function query(text, params) {
  return getPool().query(text, params);
}

async function getClient() {
  return getPool().connect();
}

async function checkConnection(targetPool) {
  const activePool = targetPool || getPool();
  await activePool.query('SELECT 1');
}

async function closePool() {
  if (pool) {
    const activePool = pool;
    pool = null;
    await activePool.end();
  }
}

module.exports = {
  createPool,
  getPool,
  query,
  getClient,
  checkConnection,
  closePool,
};
