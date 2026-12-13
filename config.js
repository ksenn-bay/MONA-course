const fs = require('node:fs');
const path = require('node:path');
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) process.loadEnvFile(envPath);
module.exports = {
  port: Number(process.env.PORT || 3001),
  secret: process.env.JWT_SECRET,
  database: process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {
    host: '127.0.0.1', port: Number(process.env.DB_PORT || 5440),
    user: process.env.POSTGRES_USER || 'mona', password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB || 'mona'
  }
};
