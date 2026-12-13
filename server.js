const path=require('node:path');
const express=require('express');
const bcrypt=require('bcryptjs');
const jwt=require('jsonwebtoken');
const crypto=require('node:crypto');
const pool=require('./db');
const config=require('./config');
const {HttpError,fail,text,integer,productInput,priceLine}=require('./lib/domain');
if(!config.secret||config.secret.length<32)throw new Error('Выполните npm run setup:env — нужен JWT_SECRET длиной от 32 символов.');
const app=express();
app.disable('x-powered-by');
app.use((req,res,next)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
 if(req.path.startsWith('/api/'))res.setHeader('Cache-Control','no-store');
 next();
});
app.use('/api',(req,res,next)=>{
 if(['POST','PUT','PATCH','DELETE'].includes(req.method)){
  const origin=req.get('origin');
  if(origin){try{if(new URL(origin).host!==req.get('host'))return res.status(403).json({error:'Запрос с другого сайта запрещён'});}catch{return res.status(403).json({error:'Некорректный источник запроса'})}}
  if(!req.is('application/json'))return res.status(415).json({error:'Ожидается JSON'});
 }
 next();
});
app.use(express.json({limit:'64kb'}));
app.use('/api',(req,res,next)=>{
 if(['POST','PUT','PATCH','DELETE'].includes(req.method)&&(!req.body||typeof req.body!=='object'||Array.isArray(req.body)))return res.status(400).json({error:'Ожидается JSON-объект'});
 next();
});
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const publicUser=u=>({id:u.id,name:u.name,email:u.email,role:u.role});
function cookieToken(req){const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('mona_session='));return raw?raw.slice(13):''}
const authenticate=wrap(async(req,res,next)=>{
 let payload;try{payload=jwt.verify(cookieToken(req),config.secret,{algorithms:['HS256'],issuer:'mona'})}catch{fail('Войдите в аккаунт',401)}
 const {rows}=await pool.query('SELECT id,name,email,role FROM users WHERE id=$1',[payload.sub]);
 if(!rows[0])fail('Войдите в аккаунт',401);req.user=rows[0];next();
});
const admin=(req,res,next)=>req.user.role==='admin'?next():res.status(403).json({error:'Доступ только администратору'});
function session(req,res,user){
 const token=jwt.sign({},config.secret,{subject:String(user.id),expiresIn:'7d',issuer:'mona',algorithm:'HS256'});
 res.cookie('mona_session',token,{httpOnly:true,sameSite:'lax',secure:req.secure||process.env.COOKIE_SECURE==='true',maxAge:7*86400000,path:'/'});
}
const attempts=new Map();
const authLimit=(req,res,next)=>{
 const now=Date.now(),key=req.ip,entry=attempts.get(key);
 if(entry&&entry.until>now){if(entry.n>=30)return res.status(429).json({error:'Слишком много попыток. Попробуйте через 15 минут.'});entry.n++}
 else attempts.set(key,{n:1,until:now+900000});next();
};
const cleanup=setInterval(()=>{const now=Date.now();for(const[k,v]of attempts)if(v.until<now)attempts.delete(k)},900000);cleanup.unref();
function credentials(b,register=false){
 const email=text(b.email,'Email',150).toLowerCase();if(!/^\S+@\S+\.\S+$/.test(email))fail('Введите корректный email');
 if(typeof b.password!=='string'||b.password.length<8||Buffer.byteLength(b.password)>72)fail('Пароль — от 8 символов и до 72 байт');
 return {email,password:b.password,...register?{name:text(b.name,'Имя')}:{} };
}
app.get('/api/health',wrap(async(req,res)=>{await pool.query('SELECT 1');res.json({ok:true,database:'connected'})}));
app.post('/api/auth/register',authLimit,wrap(async(req,res)=>{
 const c=credentials(req.body,true),hash=await bcrypt.hash(c.password,12);
 const {rows}=await pool.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email,role',[c.name,c.email,hash]);
 session(req,res,rows[0]);res.status(201).json(publicUser(rows[0]));
}));
app.post('/api/auth/login',authLimit,wrap(async(req,res)=>{
 const c=credentials(req.body),{rows}=await pool.query('SELECT * FROM users WHERE email=$1',[c.email]);
 const user=rows[0];if(!user||!await bcrypt.compare(c.password,user.password_hash))fail('Неверный email или пароль',401);
 session(req,res,user);res.json(publicUser(user));
}));
app.get('/api/auth/me',authenticate,(req,res)=>res.json(publicUser(req.user)));
app.post('/api/auth/logout',(req,res)=>{res.clearCookie('mona_session',{path:'/',httpOnly:true,sameSite:'lax'});res.status(204).end()});
app.get('/api/menu',wrap(async(req,res)=>{
 const [categories,products,options]=await Promise.all([
  pool.query('SELECT * FROM categories ORDER BY position'),
  pool.query('SELECT * FROM products WHERE archived=false AND available=true ORDER BY id'),
  pool.query('SELECT * FROM options ORDER BY kind,position')]);
 res.json({categories:categories.rows,products:products.rows,options:options.rows});
}));
app.get('/api/favorites',authenticate,wrap(async(req,res)=>{const {rows}=await pool.query('SELECT product_id FROM favorites WHERE user_id=$1',[req.user.id]);res.json(rows.map(r=>r.product_id))}));
app.put('/api/favorites/:id',authenticate,wrap(async(req,res)=>{
 const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<1)fail('Некорректный товар');
 const exists=await pool.query('SELECT id FROM products WHERE id=$1 AND archived=false',[id]);if(!exists.rowCount)fail('Позиция не найдена',404);
 await pool.query('INSERT INTO favorites VALUES($1,$2) ON CONFLICT DO NOTHING',[req.user.id,id]);res.status(204).end();
}));
app.delete('/api/favorites/:id',authenticate,wrap(async(req,res)=>{await pool.query('DELETE FROM favorites WHERE user_id=$1 AND product_id=$2',[req.user.id,req.params.id]);res.status(204).end()}));
app.post('/api/orders',authenticate,wrap(async(req,res)=>{
 const pickup_name=text(req.body.pickup_name,'Имя для заказа');
 const comment=typeof req.body.comment==='string'?req.body.comment.trim():'';if(comment.length>500)fail('Комментарий — до 500 символов');
 const items=req.body.items;if(!Array.isArray(items)||!items.length||items.length>30)fail('В корзине должно быть от 1 до 30 позиций');
 const normalized=items.map(i=>{
  if(!i||typeof i!=='object')fail('Некорректная позиция в корзине');
  return {product_id:integer(i.product_id,1,2147483647,'товар'),quantity:integer(i.quantity,1,20,'количество'),size:text(i.size,'Объём',30),milk:i.milk||null,syrup:i.syrup||null,expected_price:integer(i.expected_price,1,200000,'цену')};
 });
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  const {rows}=await client.query('SELECT * FROM products WHERE id=ANY($1::int[]) FOR SHARE',[normalized.map(i=>i.product_id)]);
  const options=(await client.query('SELECT * FROM options FOR SHARE')).rows;
  const lines=normalized.map(item=>{
   const product=rows.find(p=>p.id===item.product_id);if(!product||product.archived||!product.available)fail('Одна из позиций закончилась. Обновите меню и корзину.',409);
   const result=priceLine(product,item,options);
   if(result.unit_price!==item.expected_price)fail('Цена изменилась. Обновите корзину перед оформлением.',409);
   return {...result,quantity:item.quantity,product_id:product.id,product_name:product.name,image_url:product.image_url};
  });
  const total=lines.reduce((sum,i)=>sum+i.unit_price*i.quantity,0);
  const order=(await client.query('INSERT INTO orders(user_id,total,pickup_name,comment) VALUES($1,$2,$3,$4) RETURNING *',[req.user.id,total,pickup_name,comment])).rows[0];
  for(const i of lines)await client.query('INSERT INTO order_items(order_id,product_id,product_name,image_url,size_label,milk_id,milk_name,syrup_id,syrup_name,unit_price,quantity) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[order.id,i.product_id,i.product_name,i.image_url,i.size_label,i.milk_id,i.milk_name,i.syrup_id,i.syrup_name,i.unit_price,i.quantity]);
  await client.query('COMMIT');res.status(201).json({...order,items:lines});
 }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
}));
const orderSQL=`SELECT o.*,u.name AS customer_name,COALESCE(json_agg(json_build_object('product_id',i.product_id,'product_name',i.product_name,'image_url',i.image_url,'size_label',i.size_label,'milk_id',i.milk_id,'milk_name',i.milk_name,'syrup_id',i.syrup_id,'syrup_name',i.syrup_name,'unit_price',i.unit_price,'quantity',i.quantity) ORDER BY i.id) FILTER(WHERE i.id IS NOT NULL),'[]') AS items FROM orders o JOIN users u ON u.id=o.user_id LEFT JOIN order_items i ON i.order_id=o.id`;
app.get('/api/orders',authenticate,wrap(async(req,res)=>res.json((await pool.query(orderSQL+' WHERE o.user_id=$1 GROUP BY o.id,u.name ORDER BY o.created_at DESC LIMIT 100',[req.user.id])).rows)));
app.get('/api/admin/orders',authenticate,admin,wrap(async(req,res)=>res.json((await pool.query(orderSQL+' GROUP BY o.id,u.name ORDER BY o.created_at DESC LIMIT 200')).rows)));
app.patch('/api/admin/orders/:id/status',authenticate,admin,wrap(async(req,res)=>{
 const nextStatus={new:['preparing','cancelled'],preparing:['ready','cancelled'],ready:['done','cancelled'],done:[],cancelled:[]};
 if(!Object.hasOwn(nextStatus,req.body.status))fail('Неизвестный статус');
 const {rows}=await pool.query('UPDATE orders SET status=$1 WHERE id=$2 AND status=ANY($3::text[]) RETURNING *',[req.body.status,req.params.id,Object.keys(nextStatus).filter(s=>nextStatus[s].includes(req.body.status))]);
 if(!rows[0])fail('Статус уже изменён или переход недоступен. Обновите заказы.',409);res.json(rows[0]);
}));
app.get('/api/admin/products',authenticate,admin,wrap(async(req,res)=>res.json((await pool.query('SELECT * FROM products WHERE archived=false ORDER BY id')).rows)));
app.post('/api/admin/products',authenticate,admin,wrap(async(req,res)=>{
 const b=productInput(req.body);
 const {rows}=await pool.query('INSERT INTO products(category_id,name,description,price,image_url,customizable,sizes,seasonal,available) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',[b.category_id,b.name,b.description,b.price,b.image_url,b.customizable,JSON.stringify(b.sizes),b.seasonal,b.available]);res.status(201).json(rows[0]);
}));
app.put('/api/admin/products/:id',authenticate,admin,wrap(async(req,res)=>{
 const b=productInput(req.body),revision=integer(req.body.revision,1,2147483647,'версию товара');
 const {rows}=await pool.query('UPDATE products SET category_id=$1,name=$2,description=$3,price=$4,image_url=$5,customizable=$6,sizes=$7,seasonal=$8,available=$9,revision=revision+1 WHERE id=$10 AND revision=$11 AND archived=false RETURNING *',[b.category_id,b.name,b.description,b.price,b.image_url,b.customizable,JSON.stringify(b.sizes),b.seasonal,b.available,req.params.id,revision]);
 if(!rows[0])fail('Позиция уже изменена. Обновите меню и попробуйте ещё раз.',409);res.json(rows[0]);
}));
app.delete('/api/admin/products/:id',authenticate,admin,wrap(async(req,res)=>{
 const {rowCount}=await pool.query('UPDATE products SET archived=true,available=false,revision=revision+1 WHERE id=$1 AND archived=false',[req.params.id]);if(!rowCount)fail('Позиция не найдена',404);res.status(204).end();
}));
app.use('/api',(req,res)=>res.status(404).json({error:'Маршрут API не найден'}));
app.use(express.static(path.join(__dirname,'public'),{maxAge:0}));
app.use((err,req,res,next)=>{
 if(err instanceof HttpError)return res.status(err.status).json({error:err.message});
 if(err.code==='23505')return res.status(409).json({error:'Такой email уже зарегистрирован'});
 if(err.type==='entity.parse.failed')return res.status(400).json({error:'Некорректный JSON'});
 if(err.type==='entity.too.large')return res.status(413).json({error:'Слишком большой запрос'});
 if(err.code==='22P02')return res.status(400).json({error:'Некорректное значение'});
 const dbDown=['ECONNREFUSED','28P01','3D000','42P01','ETIMEDOUT'].includes(err.code)||err instanceof AggregateError;
 console.error('Ошибка запроса:',err.code||err.message);
 res.status(dbDown?503:500).json({error:dbDown?'База пока недоступна. Запустите Docker и выполните подготовку базы.':'Не удалось выполнить запрос. Попробуйте ещё раз.'});
});
if(require.main===module){
 const server=app.listen(config.port,'0.0.0.0',()=>console.log('MONA: http://localhost:'+config.port));
 server.on('error',async error=>{
  if(error.code==='EADDRINUSE'){
   console.error('\nПорт '+config.port+' уже занят. Возможно, MONA уже запущена.');
   console.error('Откройте http://localhost:'+config.port+' или остановите предыдущий запуск через Ctrl+C в его терминале.');
   console.error('Заново устанавливать зависимости и пересоздавать базу не нужно.\n');
  }else console.error('Не удалось запустить HTTP-сервер:',error.code||error.message);
  await pool.end();process.exitCode=1;
 });
 const stop=()=>server.close(()=>pool.end().then(()=>process.exit(0)));
 process.on('SIGINT',stop);process.on('SIGTERM',stop);
}
module.exports={app,pool};
