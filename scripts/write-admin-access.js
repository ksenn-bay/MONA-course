require('../config');
const fs=require('node:fs');const path=require('node:path');
fs.writeFileSync(path.join(__dirname,'..','ADMIN-ACCESS.txt'),
 'MONA — вход администратора\r\n\r\n'+
 'Сайт: http://localhost:3001\r\n'+
 'Email: '+process.env.ADMIN_EMAIL+'\r\n'+
 'Пароль: '+process.env.ADMIN_PASSWORD+'\r\n\r\n'+
 'Войдите через «Личный кабинет», затем нажмите «Управление кофейней».\r\n'+
 'Меню: добавление, изменение цен, объёмов, изображений и доступности.\r\n'+
 'Заказы: перевод по статусам от принятого до выданного.\r\n');
console.log('Данные для входа записаны в ADMIN-ACCESS.txt.');
