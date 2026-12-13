const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const drinks = [{label:'250 мл',extra:0},{label:'350 мл',extra:50},{label:'450 мл',extra:90}];
const seed = [
 ['coffee','Раф «Лотос»','Эспрессо, сливки и тонкий цветочный аромат. Мягкий кофе для маленькой паузы.',290,'raf',true,true],
 ['coffee','Клубничный латте','Эспрессо, молоко и клубничная основа. Лето, которое можно взять с собой.',310,'strawberry',true,true],
 ['coffee','Капучино','Эспрессо и молочная пена в знакомом балансе. Классика на каждый день.',230,'cappuccino',true,false],
 ['coffee','Флэт уайт','Двойной эспрессо и шелковистое молоко. Чуть крепче, чуть насыщеннее.',250,'flatwhite',true,false],
 ['noncoffee','Матча латте','Японская матча и нежное молоко. Неспешный зелёный ритуал.',320,'matcha',true,false],
 ['noncoffee','Пряный какао','Насыщенное какао с молоком, корицей и уютным пряным ароматом.',280,'cocoa',true,true],
 ['desserts','Чизкейк','Сливочный чизкейк на хрустящей основе с ягодным соусом.',260,'cheesecake',false,false],
 ['desserts','Круассан','Слоистый, золотистый и сливочный. Хорош сам по себе и рядом с кофе.',190,'croissant',false,false],
 ['desserts','Шоколадный брауни','Плотный шоколадный десерт с нежной серединой.',240,'brownie',false,true]
];
(async()=>{
 const client=await pool.connect();
 try {
  await client.query('BEGIN');
  await client.query(fs.readFileSync(path.join(__dirname,'..','schema.sql'),'utf8'));
  const count=await client.query('SELECT COUNT(*)::int AS n FROM products');
  if (!count.rows[0].n) for(const [cat,name,description,price,image,customizable,seasonal] of seed) {
   const sizes=customizable?drinks:[{label:cat==='desserts'&&image==='croissant'?'80 г':'150 г',extra:0}];
   await client.query('INSERT INTO products(category_id,name,description,price,image_url,customizable,sizes,seasonal) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[cat,name,description,price,'/assets/'+image+'.svg',customizable,JSON.stringify(sizes),seasonal]);
  }
  if(!process.env.ADMIN_PASSWORD)throw new Error('Сначала выполните npm run setup:env');
  const hash=await bcrypt.hash(process.env.ADMIN_PASSWORD,12);
  await client.query("INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'admin') ON CONFLICT(email) DO NOTHING",['Администратор MONA',process.env.ADMIN_EMAIL||'admin@mona.local',hash]);
  await client.query('COMMIT'); console.log('База готова. Меню и администратор созданы. Существующие данные сохранены.');
 } catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
})().catch(e=>{console.error('Не удалось подготовить базу:',e.code||e.message);process.exitCode=1}).finally(()=>pool.end());
