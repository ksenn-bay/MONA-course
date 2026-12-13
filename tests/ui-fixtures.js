const pool=require('../db');
(async()=>{
 const email='ui-check-20261125@mona.local';
 const user=(await pool.query('SELECT id,name FROM users WHERE email=$1',[email])).rows[0];
 if(!user||user.name!=='Проверка интерфейса')throw new Error('Тестовый пользователь не найден');
 if(process.argv[2]==='admin'){
  await pool.query("UPDATE users SET role='admin' WHERE id=$1",[user.id]);console.log('Тестовый аккаунт подготовлен для проверки админки');
 }else if(process.argv[2]==='cleanup'){
  await pool.query('DELETE FROM orders WHERE user_id=$1',[user.id]);
  await pool.query('DELETE FROM users WHERE id=$1',[user.id]);
  await pool.query("DELETE FROM products WHERE name='QA MONA 20261125' AND description='Временная проверка интерфейса'");
  console.log('Удалены только записи, созданные проверкой интерфейса');
 }else throw new Error('Укажите admin или cleanup');
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>pool.end());
