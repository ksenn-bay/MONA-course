const { Pool } = require('pg');
const config = require('./config');
const pool = new Pool({ ...config.database, connectionTimeoutMillis: 5000, max: 10 });
pool.on('error', e => console.error('Соединение PostgreSQL потеряно:', e.code || e.message));
module.exports = pool;
