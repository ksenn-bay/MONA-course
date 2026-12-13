class HttpError extends Error {constructor(status,message){super(message);this.status=status}}
const fail=(message,status=400)=>{throw new HttpError(status,message)};
const text=(value,label,max=100)=>{
 if(typeof value!=='string'||!value.trim()||value.trim().length>max)fail('Проверьте поле «'+label+'»');
 return value.trim();
};
const integer=(value,min,max,label)=>{
 if(typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max)fail('Проверьте '+label);
 return value;
};
function productInput(b){
 const name=text(b.name,'Название'),description=typeof b.description==='string'?b.description.trim():'';
 if(description.length>600)fail('Описание — до 600 символов');
 if(!['coffee','desserts','noncoffee'].includes(b.category_id))fail('Выберите категорию');
 const price=integer(b.price,1,100000,'цену');
 const image_url=text(b.image_url,'Изображение',600);
 if(!/^\/assets\/[a-zA-Z0-9._/-]+\.(svg|png|jpe?g|webp)$/.test(image_url)&&!/^https:\/\/[^\s<>"']+$/i.test(image_url))fail('Укажите путь /assets/… или HTTPS-ссылку на изображение');
 if(!Array.isArray(b.sizes)||b.sizes.length<1||b.sizes.length>6)fail('Добавьте от 1 до 6 вариантов объёма или веса');
 const sizes=b.sizes.map(s=>({label:text(s.label,'Объём или вес',30),extra:integer(s.extra,0,10000,'доплату за объём')}));
 if(sizes[0].extra!==0)fail('У первого объёма доплата должна быть 0');
 if(new Set(sizes.map(s=>s.label)).size!==sizes.length)fail('Объёмы не должны повторяться');
 for(const k of ['customizable','seasonal','available'])if(typeof b[k]!=='boolean')fail('Проверьте настройки позиции');
 return {name,description,price,image_url,sizes,category_id:b.category_id,customizable:b.customizable,seasonal:b.seasonal,available:b.available};
}
function priceLine(product,item,options){
 const size=product.sizes.find(s=>s.label===item.size);
 if(!size)fail('Выбранный объём больше недоступен. Откройте карточку заново.',409);
 let milk=null,syrup=null;
 if(product.customizable){
  milk=options.find(o=>o.kind==='milk'&&o.id===item.milk);
  syrup=options.find(o=>o.kind==='syrup'&&o.id===item.syrup);
  if(!milk||!syrup)fail('Выберите молоко и сироп');
 }else if(item.milk||item.syrup)fail('Для этой позиции добавки недоступны');
 return {unit_price:product.price+size.extra+(milk?.extra||0)+(syrup?.extra||0),size_label:size.label,milk_id:milk?.id||null,milk_name:milk?.name||null,syrup_id:syrup?.id||null,syrup_name:syrup?.name||null};
}
module.exports={HttpError,fail,text,integer,productInput,priceLine};
