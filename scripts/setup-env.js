const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const destination = path.join(__dirname, '..', '.env');
if (!fs.existsSync(destination)) {
  const text = fs.readFileSync(path.join(__dirname, '..', '.env.example'), 'utf8')
    .replace('POSTGRES_PASSWORD=generated-by-setup', 'POSTGRES_PASSWORD=' + crypto.randomBytes(24).toString('hex'))
    .replace('JWT_SECRET=generated-by-setup', 'JWT_SECRET=' + crypto.randomBytes(48).toString('hex'))
    .replace('ADMIN_PASSWORD=generated-by-setup', 'ADMIN_PASSWORD=' + crypto.randomBytes(12).toString('base64url'));
  fs.writeFileSync(destination, text, { flag: 'wx' });
  console.log('Создан .env с отдельными паролями базы и администратора.');
} else console.log('.env уже существует — настройки сохранены.');
