const {test}=require('node:test');
const assert=require('node:assert/strict');
const {priceLine,productInput}=require('../lib/domain');
const product={price:230,customizable:true,sizes:[{label:'250 мл',extra:0},{label:'350 мл',extra:50}]};
const options=[{id:'regular',kind:'milk',name:'Обычное',extra:0},{id:'oat',kind:'milk',name:'Овсяное',extra:50},{id:'none',kind:'syrup',name:'Без сиропа',extra:0},{id:'vanilla',kind:'syrup',name:'Ваниль',extra:30}];
test('Объём, молоко и сироп складываются в серверную цену',()=>assert.equal(priceLine(product,{size:'350 мл',milk:'oat',syrup:'vanilla'},options).unit_price,360));
test('Подменённые добавки и объёмы отклоняются',()=>{assert.throws(()=>priceLine(product,{size:'10 л',milk:'oat',syrup:'none'},options));assert.throws(()=>priceLine(product,{size:'250 мл',milk:'free',syrup:'none'},options))});
test('К десерту нельзя передать добавки напитка',()=>assert.throws(()=>priceLine({...product,customizable:false},{size:'250 мл',milk:'oat'},options)));
test('Редактор отклоняет отрицательную цену, опасную ссылку и повторяющиеся объёмы',()=>{
 const valid={name:'Кофе',category_id:'coffee',description:'',price:230,image_url:'/assets/raf.svg',sizes:[{label:'250 мл',extra:0}],customizable:true,seasonal:false,available:true};
 assert.equal(productInput(valid).price,230);
 assert.throws(()=>productInput({...valid,price:-1}));assert.throws(()=>productInput({...valid,image_url:'javascript:alert(1)'}));
 assert.throws(()=>productInput({...valid,sizes:[{label:'250 мл',extra:0},{label:'250 мл',extra:50}]}));
});
