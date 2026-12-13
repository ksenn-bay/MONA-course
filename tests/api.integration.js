const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {app,pool}=require('../server');
test('HTTP + PostgreSQL: аккаунт, права, добавки, заказ, редактор и история цен',async()=>{
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 let userId,productId,orderId;let userCookie='',adminCookie='';
 async function req(url,{method='GET',body,cookie='',origin}={}){const r=await fetch(base+'/api'+url,{method,headers:{...(method==='GET'?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{}),...(origin?{Origin:origin}:{})},body:body===undefined?undefined:JSON.stringify(body)});const data=r.status===204?null:await r.json();return {status:r.status,data,cookie:r.headers.get('set-cookie')?.split(';')[0]}}
 try{
  assert.equal((await req('/health')).status,200);
  assert.equal((await req('/orders')).status,401);
  assert.equal((await req('/auth/login',{method:'POST',origin:'https://different.example',body:{}})).status,403);
  const suffix=crypto.randomBytes(6).toString('hex');
  const registered=await req('/auth/register',{method:'POST',body:{name:'API test '+suffix,email:'test-'+suffix+'@mona.local',password:'Test-password-42',role:'admin'}});
  assert.equal(registered.status,201);userId=registered.data.id;userCookie=registered.cookie;assert.equal(registered.data.role,'client');
  assert.equal((await req('/auth/me',{cookie:userCookie})).data.id,userId);
  assert.equal((await req('/admin/products',{cookie:userCookie})).status,403);
  const logged=await req('/auth/login',{method:'POST',body:{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD}});assert.equal(logged.status,200);adminCookie=logged.cookie;
  const body={name:'Тестовая позиция '+suffix,description:'Временная проверка',category_id:'coffee',price:230,image_url:'/assets/raf.svg',customizable:true,sizes:[{label:'250 мл',extra:0},{label:'350 мл',extra:50}],seasonal:true,available:true};
  const created=await req('/admin/products',{method:'POST',cookie:adminCookie,body});assert.equal(created.status,201);productId=created.data.id;
  assert.equal((await req('/favorites/'+productId,{method:'PUT',cookie:userCookie,body:{}})).status,204);
  assert.ok((await req('/favorites',{cookie:userCookie})).data.includes(productId));
  const item={product_id:productId,quantity:2,size:'350 мл',milk:'oat',syrup:'vanilla',expected_price:360};
  const invalid=await req('/orders',{method:'POST',cookie:userCookie,body:{pickup_name:'Тест',items:[{...item,expected_price:1}]}});assert.equal(invalid.status,409);
  const placed=await req('/orders',{method:'POST',cookie:userCookie,body:{pickup_name:'Тест',items:[item],comment:'API test'}});assert.equal(placed.status,201);orderId=placed.data.id;assert.equal(placed.data.total,720);
  const change=await req('/admin/products/'+productId,{method:'PUT',cookie:adminCookie,body:{...body,price:330,revision:1}});assert.equal(change.status,200);
  assert.equal((await req('/admin/products/'+productId,{method:'PUT',cookie:adminCookie,body:{...body,revision:1}})).status,409);
  let history=(await req('/orders',{cookie:userCookie})).data.find(o=>o.id===orderId);assert.equal(history.total,720);assert.equal(history.items[0].unit_price,360);
  assert.equal((await req('/admin/orders/'+orderId+'/status',{method:'PATCH',cookie:adminCookie,body:{status:'done'}})).status,409);
  for(const status of ['preparing','ready','done'])assert.equal((await req('/admin/orders/'+orderId+'/status',{method:'PATCH',cookie:adminCookie,body:{status}})).status,200);
  assert.equal((await req('/admin/products/'+productId,{method:'PUT',cookie:adminCookie,body:{...body,price:330,available:false,revision:2}})).status,200);
  assert.ok(!(await req('/menu')).data.products.some(p=>p.id===productId));
  assert.equal((await req('/orders',{method:'POST',cookie:userCookie,body:{pickup_name:'Тест',items:[{...item,expected_price:460}]}})).status,409);
  assert.equal((await req('/admin/products/'+productId,{method:'DELETE',cookie:adminCookie,body:{}})).status,204);
  history=(await req('/orders',{cookie:userCookie})).data.find(o=>o.id===orderId);assert.equal(history.items[0].product_name,body.name);assert.equal(history.status,'done');
  assert.equal((await req('/auth/logout',{method:'POST',cookie:userCookie,body:{}})).status,204);
 }finally{
  if(orderId)await pool.query('DELETE FROM orders WHERE id=$1 AND user_id=$2',[orderId,userId]);
  if(userId)await pool.query('DELETE FROM users WHERE id=$1',[userId]);
  if(productId)await pool.query('DELETE FROM products WHERE id=$1',[productId]);
  await new Promise(r=>server.close(r));await pool.end();
 }
});
