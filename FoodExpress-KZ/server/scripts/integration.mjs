import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
const base=process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const pw=process.env.TEST_DEMO_PASSWORD || 'FoodDemo2026!';
const id=Number(process.env.TEST_RESTAURANT_ID || 1);
const clients=[];

async function call(path,{method='GET',body,token,expect=200}={}){
 const headers={};
 if(token)headers.Authorization='Bearer '+token;
 if(body!==undefined && !(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body)}
 const res=await fetch(base+'/api'+path,{method,headers,body,signal:AbortSignal.timeout(8000)});
 const data=await res.json();
 assert.equal(res.status,expect,`${method} ${path}: ${JSON.stringify(data)}`);
 return data;
}
const login=async role=>(await call('/auth/login',{method:'POST',body:{email:role+'@foodexpress.test',password:pw}})).token;
function event(socket, name, condition=()=>true){
 return new Promise((resolve,reject)=>{
  const listener=arg=>{
   if(!condition(arg))return;
   clearTimeout(timer);socket.off(name,listener);resolve(arg);
  };
  const timer=setTimeout(()=>{socket.off(name,listener);reject(Error(name+' event timed out'))},6000);
  socket.on(name,listener);
 });
}
async function socket(token){
 const client=io(base,{auth:{token},transports:['websocket'],autoConnect:false,reconnection:false});
 clients.push(client);
 const connected=event(client,'connect');
 client.connect();
 await connected;
 return client;
}

try {
 const health=await call('/health');
 assert.equal(health.postgres,'ok');
 assert(['ok','optional'].includes(health.redis));
 await call('/orders',{expect:401});
 const [client,admin,courier]=await Promise.all(['client','admin','courier'].map(login));
 const [cSock,aSock,kSock]=await Promise.all([client,admin,courier].map(socket));
 const catalog=await call('/restaurants');
 assert(catalog.length>=8);
 const menus=await Promise.all(catalog.map(r=>call('/restaurants/'+r.id)));
 assert(menus.flatMap(r=>r.menu).length>=40);
 const rest=menus.find(r=>r.id===id);
 const m=rest.menu[0];
 assert(m.image_url);
 const menuBody={name:'Тестовое блюдо',category:'Тест',price:1590,available:true,image_url:m.image_url};
 const created=await call('/menu',{method:'POST',body:menuBody,token:admin});
 assert(created.id);
 const edit=await call('/menu/'+created.id,{method:'PATCH',body:{price:1690,available:false},token:admin});
 assert.equal(edit.price,1690);
 assert.equal(edit.available,false);
 await call('/menu/'+created.id,{method:'DELETE',token:admin});
 const upload=new FormData();
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXSsAAAAASUVORK5CYII=','base64');
 upload.append('photo',new Blob([png],{type:'image/png'}),'test.png');
 const {image_url}=await call('/upload',{method:'POST',body:upload,token:admin});
 const photo=await fetch(base+image_url);
 assert.equal(photo.status,200);
 assert.equal(photo.headers.get('content-type'),'image/png');
 const items=[{menu_item_id:m.id,quantity:Math.max(1,Math.ceil(2500/m.price))}];
 const qbody={restaurant_id:id,items,promo_code:'start10'};
 const quote=await call('/quote',{method:'POST',body:qbody});
 assert.equal(quote.subtotal,m.price*items[0].quantity);
 assert.equal(quote.discount,Math.floor(quote.subtotal/10));
 const err=await call('/quote',{method:'POST',body:{...qbody,promo_code:'INVALID'},expect:400});
 assert.equal(err.code,'PROMO_INVALID');
 const orderReceived=event(aSock,'order:update',o=>o.status==='pending');
 const order=await call('/orders',{method:'POST',token:client,expect:201,body:{...qbody,address:'Алматы, тестовый адрес 1',phone:'+77010000000',payment_method:'kaspi',lat:43.234,lng:76.885}});
 assert.equal(order.total,quote.total);
 assert.equal(order.items[0].quantity,items[0].quantity);
 assert.equal((await orderReceived).id,order.id);
 const orderPath='/orders/'+order.id;
 await call(orderPath,{token:courier,expect:404});
 const status=async(value,token=admin,expect=200)=>call(orderPath+'/status',{method:'PATCH',body:{status:value},token,expect});
 await status('delivered',courier,404);
 await status('preparing',admin,409);
 await status('accepted');
 await status('preparing');
 const ready=event(kSock,'order:update',o=>o.id===order.id&&o.status==='ready');
 await status('ready');
 await ready;
 const available=(await call('/orders',{token:courier})).find(o=>o.id===order.id);
 assert(available&&!('phone' in available)&&!('address' in available));
 const got=await call(orderPath+'/claim',{method:'POST',token:courier});
 assert.equal(got.address,'Алматы, тестовый адрес 1');
 await call(orderPath+'/claim',{method:'POST',token:courier,expect:409});
 await status('picked_up',courier);
 await status('delivering',courier);
 const position=event(cSock,'delivery:location',p=>p.order_id===order.id);
 const lat=43.235,lng=76.886;
 const reply=await kSock.timeout(4000).emitWithAck('delivery:location',{order_id:order.id,lat,lng});
 assert(reply.ok);
 const location=await position;
 assert.deepEqual(location,{order_id:order.id,lat,lng});
 assert.equal((await call(orderPath,{token:client})).delivery.lat,lat);
 await status('delivered',courier);
 await call(orderPath+'/location',{method:'POST',token:courier,body:{lat,lng},expect:409});
 const review=await call(orderPath+'/review',{method:'POST',token:client,body:{rating:5,comment:'Интеграционный тест'}});
 assert.equal(review.rating,5);
 const dashboard=await call('/dashboard',{token:admin});
 assert(dashboard.delivered>=1);
 assert(dashboard.reviews.some(r=>r.order_id===order.id));
 const account=await call('/dashboard',{token:courier});
 assert(account.delivered>=1);
 const favorite=await call('/favorites',{method:'PUT',token:client,body:{kind:'restaurant',id,enabled:true}});
 assert(favorite.restaurants.includes(id));
 const removed=await call('/favorites',{method:'PUT',token:client,body:{kind:'restaurant',id,enabled:false}});
 assert(!removed.restaurants.includes(id));
 console.log('PASS: three-role lifecycle, uploads, catalog, calculations, access controls, sockets, ratings and dashboards.');
} finally {
 for(const socket of clients)socket.close();
}
