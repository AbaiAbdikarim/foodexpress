import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { mkdir,writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import pg from 'pg';
import { createClient } from 'redis';
import { Server } from 'socket.io';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { z } from 'zod';
import { statuses,canAdvance,priceOrder,imageExtension } from './rules.js';

const projectDir=fileURLToPath(new URL('../../',import.meta.url));
dotenv.config({path:path.join(projectDir,'.env'),quiet:true});
const port=Number(process.env.PORT || 3000);
const host=process.env.HOST || '0.0.0.0';
const secret=process.env.JWT_SECRET;
if(!process.env.DATABASE_URL || !secret || Buffer.byteLength(secret)<32) {
 throw new Error('DATABASE_URL and JWT_SECRET (at least 32 bytes) must be configured in the project .env.');
}
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:4000});
pool.on('error',e=>console.error('PostgreSQL connection:',e.message));
const allowNoRedis=process.env.ALLOW_NO_REDIS==='1';
const rcon=createClient({url:process.env.REDIS_URL || 'redis://127.0.0.1:6379',socket:{connectTimeout:4000,reconnectStrategy:n=>n<3?250*n:false}});
rcon.on('error',e=>console.warn('Redis:',e.message));
try { await rcon.connect(); }
catch (e) { if(!allowNoRedis) throw e; console.warn('Redis unavailable: optional degraded mode enabled.'); }
await pool.query('SELECT 1');
const uploadDir=path.resolve(projectDir,process.env.UPLOAD_DIR || 'server/uploads');
await mkdir(uploadDir,{recursive:true});

class AppError extends Error {
 constructor(status,code,message) { super(message);this.status=status;this.code=code; }
}
const reject=(status,code,message)=>{throw new AppError(status,code,message)};
const app=express();
const http=createServer(app);
const io=new Server(http,{maxHttpBufferSize:16384});
app.disable('x-powered-by');
app.use(helmet({
 contentSecurityPolicy:{directives:{imgSrc:["'self'","data:","blob:","https:"],upgradeInsecureRequests:null}},
 crossOriginResourcePolicy:{policy:'same-origin'},
 referrerPolicy:{policy:'strict-origin-when-cross-origin'}
}));
app.use(express.json({limit:'96kb'}));
const safe=impl=>(req,res,next)=>Promise.resolve(impl(req,res)).catch(next);
const json=impl=>safe(async(req,res)=>res.json(await impl(req,res)));
const q=(sql,vals=[])=>pool.query(sql,vals);
const row=async(sql,vals=[],db=pool)=>(await db.query(sql,vals)).rows[0];
const rows=async(sql,vals=[],db=pool)=>(await db.query(sql,vals)).rows;
const transaction=async fn=>{
 const db=await pool.connect();
 try {await db.query('BEGIN');const result=await fn(db);await db.query('COMMIT');return result}
 catch(e){await db.query('ROLLBACK').catch(()=>{});throw e}
 finally{db.release()}
};
const tryRedis=async fn=>{
 try { if(rcon.isReady) return await fn(); } catch(e){console.warn('Redis operation:',e.message)}
};
const catalogKey='foodexpress:catalog:v1';
const clearCatalog=()=>tryRedis(()=>rcon.del(catalogKey));
const userCols='id,name,email,role,restaurant_id,phone';
const idSchema=z.coerce.number().int().min(1).max(2147483647);
const getId=req=>idSchema.parse(req.params.id);
const email=z.string().trim().max(254).email().transform(s=>s.toLowerCase());
const password=z.string().min(8).max(72).refine(s=>Buffer.byteLength(s,'utf8')<=72);
const phone=z.string().trim().min(7).max(24).regex(/^\+?[\d ()-]+$/);
const bodyAuth=z.object({email,password});
const authUser=async token=>{
 if(typeof token!=='string'||token.length>4096)reject(401,'UNAUTHORIZED','Войдите в аккаунт.');
 let decoded;
 try{decoded=jwt.verify(token,secret,{algorithms:['HS256'],issuer:'foodexpress-kz',audience:'foodexpress-app'})}
 catch{reject(401,'UNAUTHORIZED','Сессия истекла. Войдите снова.')}
 const user=await row('SELECT '+userCols+' FROM users WHERE id=$1',[idSchema.parse(decoded.sub)]);
 if(!user)reject(401,'UNAUTHORIZED','Войдите в аккаунт.');
 return user;
};
const auth=(req,res,next)=>authUser(req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1])
 .then(user=>{req.user=user;next()},next);
const roles=(...roles)=>(req,res,next)=>roles.includes(req.user.role)?next():next(new AppError(403,'FORBIDDEN','Действие недоступно для вашей роли.'));
const session=user=>({token:jwt.sign({},secret,{algorithm:'HS256',issuer:'foodexpress-kz',audience:'foodexpress-app',subject:String(user.id),expiresIn:'12h'}),user});
const loginLimit=rateLimit({windowMs:15*60*1000,limit:40,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Слишком много попыток входа. Попробуйте позже.',code:'RATE_LIMIT'}});
app.post('/api/auth/register',loginLimit,json(async req=>{
 const data=bodyAuth.extend({name:z.string().trim().min(2).max(100),phone:phone.optional()}).parse(req.body);
 const hash=await bcrypt.hash(data.password,12);
 try{
  const user=await row('INSERT INTO users(name,email,password_hash,phone) VALUES($1,$2,$3,$4) RETURNING '+userCols,[data.name,data.email,hash,data.phone??null]);
  return session(user);
 }catch(e){if(e.code==='23505')reject(409,'EMAIL_EXISTS','Этот email уже зарегистрирован.');throw e}
}));
const dummyHash='$2b$12$duOfEQVxSQq/fFAamks1kuJzOTZB7aGjANpNTmnUGQjvZjLlLkHba';
app.post('/api/auth/login',loginLimit,json(async req=>{
 const data=bodyAuth.parse(req.body);
 const result=await row('SELECT '+userCols+',password_hash FROM users WHERE email=$1',[data.email]);
 const ok=await bcrypt.compare(data.password,result?.password_hash||dummyHash);
 if(!result || !ok)reject(401,'INVALID_CREDENTIALS','Неверный email или пароль.');
 const {password_hash,...user}=result;
 return session(user);
}));
app.get('/api/auth/me',auth,json(req=>req.user));
app.get('/api/health',safe(async(_req,res)=>{
 let postgres='down';
 try{await q('SELECT 1');postgres='ok'}catch{}
 const redis=await tryRedis(()=>rcon.ping())==='PONG'?'ok':(allowNoRedis?'optional':'down');
 res.status(postgres==='ok'&&redis!=='down'?200:503).json({status:postgres==='ok'&&redis==='ok'?'ok':'degraded',postgres,redis});
}));

const mapRestaurant=r=>({...r,rating:Number(r.rating)});
app.get('/api/restaurants',json(async()=>{
 const cached=await tryRedis(()=>rcon.get(catalogKey));
 if(cached){try{return JSON.parse(cached)}catch{}}
 const result=(await rows('SELECT * FROM restaurants ORDER BY id')).map(mapRestaurant);
 await tryRedis(()=>rcon.set(catalogKey,JSON.stringify(result),{EX:90}));
 return result;
}));
app.get('/api/restaurants/:id',json(async req=>{
 const id=getId(req);
 const restaurant=await row('SELECT * FROM restaurants WHERE id=$1',[id]);
 if(!restaurant)reject(404,'NOT_FOUND','Ресторан не найден.');
 const [menu,reviews]=await Promise.all([
  rows('SELECT id,restaurant_id,name,name_kk,description,description_kk,category,category_kk,price,image_url,available FROM menu_items WHERE restaurant_id=$1 AND available AND removed_at IS NULL ORDER BY id',[id]),
  rows('SELECT rv.rating,rv.comment,rv.created_at,u.name AS author_name FROM reviews rv JOIN users u ON u.id=rv.client_id WHERE rv.restaurant_id=$1 ORDER BY rv.created_at DESC LIMIT 100',[id])
 ]);
 return {...mapRestaurant(restaurant),menu,reviews};
}));

const menuFields=['name','name_kk','description','description_kk','category','category_kk','price','image_url','available'];
const textField=(n)=>z.string().trim().max(n);
const imageUrl=textField(1200).refine(s=>!s || /^\/(?:images|uploads|assets|food)\/[a-z0-9/_\-.]+$/i.test(s) || /^https:\/\/[^\s]+$/i.test(s));
const menuBody=z.object({
 name:z.string().trim().min(2).max(120),name_kk:textField(120).optional(),
 description:textField(2000).optional(),description_kk:textField(2000).optional(),
 category:z.string().trim().min(1).max(80),category_kk:textField(80).optional(),
 price:z.coerce.number().int().min(1).max(100000),image_url:imageUrl.optional(),available:z.boolean().optional()
});
app.get('/api/menu',auth,roles('admin'),json(req=>rows('SELECT * FROM menu_items WHERE restaurant_id=$1 AND removed_at IS NULL ORDER BY id',[req.user.restaurant_id])));
app.post('/api/menu',auth,roles('admin'),json(async req=>{
 const parsed=menuBody.parse(req.body);
 const cols=menuFields.filter(k=>parsed[k]!==undefined);
 return row('INSERT INTO menu_items(restaurant_id,'+cols.join(',')+') VALUES('+[req.user.restaurant_id,...cols.map(k=>parsed[k])].map((_,i)=>'$'+(i+1)).join(',')+') RETURNING *',[req.user.restaurant_id,...cols.map(k=>parsed[k])]);
}));
app.patch('/api/menu/:id',auth,roles('admin'),json(async req=>{
 const id=getId(req);
 const parsed=menuBody.partial().parse(req.body);
 const cols=menuFields.filter(k=>parsed[k]!==undefined);
 if(!cols.length)reject(400,'VALIDATION','Нет изменений.');
 const item=await row('UPDATE menu_items SET '+cols.map((k,i)=>k+'=$'+(i+3)).join(',')+' WHERE id=$1 AND restaurant_id=$2 AND removed_at IS NULL RETURNING *',[id,req.user.restaurant_id,...cols.map(k=>parsed[k])]);
 if(!item)reject(404,'NOT_FOUND','Блюдо не найдено.');
 return item;
}));
app.delete('/api/menu/:id',auth,roles('admin'),json(async req=>{
 if(!(await q('UPDATE menu_items SET removed_at=now(),available=false WHERE id=$1 AND restaurant_id=$2 AND removed_at IS NULL',[getId(req),req.user.restaurant_id])).rowCount)reject(404,'NOT_FOUND','Блюдо не найдено.');
 return {ok:true};
}));
const uploadLimit=rateLimit({windowMs:15*60*1000,limit:35,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Слишком много загрузок.',code:'RATE_LIMIT'}});
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:4*1024*1024,files:1,parts:2}});
app.post('/api/upload',auth,roles('admin'),uploadLimit,upload.single('photo'),json(async req=>{
 const ext=req.file?.buffer && imageExtension(req.file.buffer);
 if(!ext)reject(400,'INVALID_IMAGE','Загрузите изображение JPEG, PNG или WebP.');
 const name=randomUUID()+'.'+ext;
 await writeFile(path.join(uploadDir,name),req.file.buffer,{flag:'wx'});
 return {image_url:'/uploads/'+name};
}));
app.use('/uploads',express.static(uploadDir,{dotfiles:'deny',index:false,immutable:true,maxAge:'7d',fallthrough:false}));

const coordinates={lat:z.number().finite().min(-90).max(90),lng:z.number().finite().min(-180).max(180)};
const locationBody=z.object(coordinates);
const cartBody=z.object({
 restaurant_id:idSchema,
 items:z.array(z.object({menu_item_id:idSchema,quantity:z.number().int().min(1).max(30)})).min(1).max(40),
 promo_code:z.string().trim().toUpperCase().max(32).optional()
});
const orderBody=cartBody.extend({
 address:z.string().trim().min(5).max(250),phone,payment_method:z.enum(['cash','card','kaspi']),
 lat:coordinates.lat.nullish(),lng:coordinates.lng.nullish()
}).refine(d=>(d.lat==null)===(d.lng==null),{message:'Укажите обе координаты.'});
async function quoteCart(data,db=pool,lock=false){
 const restaurant=await row('SELECT delivery_fee FROM restaurants WHERE id=$1'+(lock?' FOR SHARE':''),[data.restaurant_id],db);
 if(!restaurant)reject(404,'NOT_FOUND','Ресторан не найден.');
 const unique=new Map();
 for(const item of data.items)unique.set(item.menu_item_id,(unique.get(item.menu_item_id)||0)+item.quantity);
 if([...unique.values()].some(x=>x>30))reject(400,'VALIDATION','Не больше 30 порций одного блюда.');
 const found=await rows('SELECT id,name,name_kk,price FROM menu_items WHERE restaurant_id=$1 AND id=ANY($2::int[]) AND available AND removed_at IS NULL ORDER BY id'+(lock?' FOR SHARE':''),[data.restaurant_id,[...unique.keys()]],db);
 if(found.length!==unique.size)reject(409,'MENU_CHANGED','Некоторые блюда недоступны. Обновите корзину.');
 const items=found.map(item=>({...item,quantity:unique.get(item.id)}));
 let promo;
 if(data.promo_code){
  promo=await row('SELECT code,percent,min_subtotal FROM promo_codes WHERE code=$1 AND active'+(lock?' FOR SHARE':''),[data.promo_code],db);
  if(!promo)reject(400,'PROMO_INVALID','Промокод не найден или не действует.');
  if(priceOrder(items,restaurant.delivery_fee).subtotal<promo.min_subtotal)
   reject(400,'PROMO_MINIMUM','Для промокода нужна сумма от '+promo.min_subtotal+' ₸.');
 }
 return {items,promo_code:promo?.code??null,amount:priceOrder(items,restaurant.delivery_fee,promo)};
}
app.post('/api/quote',json(async req=>(await quoteCart(cartBody.parse(req.body))).amount));
const orderSelect=`SELECT o.*,r.name AS restaurant_name,r.name_kk AS restaurant_name_kk,r.address AS restaurant_address,
 r.lat AS restaurant_lat,r.lng AS restaurant_lng,r.lat AS pickup_lat,r.lng AS pickup_lng,d.courier_id,
 d.status AS delivery_status, d.earnings AS courier_earnings
 FROM orders o JOIN restaurants r ON r.id=o.restaurant_id LEFT JOIN deliveries d ON d.order_id=o.id`;
function maySee(user,o){
 return !!o && ((user.role==='client'&&o.client_id===user.id)||(user.role==='admin'&&o.restaurant_id===user.restaurant_id)||(user.role==='courier'&&(o.courier_id===user.id || (!o.courier_id && o.status==='ready'))));
}
const orderVisibility={
 client:'o.client_id=$1',
 admin:'o.restaurant_id=$1',
 courier:"(d.courier_id=$1 OR (o.status='ready' AND d.order_id IS NULL))"
};
function redactOrder(user,o){
 if(user.role!=='courier'||o.courier_id===user.id) return o;
 const {client_id,phone,address,lat,lng,...visible}=o;
 return visible;
}
async function detail(user,id){
 const order=await row(orderSelect+' WHERE o.id=$1',[id]);
 if(!maySee(user,order))reject(404,'NOT_FOUND','Заказ не найден.');
 const items=await rows('SELECT menu_item_id,name,name_kk,quantity,price FROM order_items WHERE order_id=$1 ORDER BY menu_item_id',[id]);
 const delivery=order.courier_id ? await row('SELECT d.order_id,d.courier_id,d.lat,d.lng,d.status,d.earnings,u.name AS courier_name,d.updated_at FROM deliveries d JOIN users u ON u.id=d.courier_id WHERE d.order_id=$1',[id]) : null;
 const review=await row('SELECT rating,comment,created_at FROM reviews WHERE order_id=$1',[id]);
 return {...redactOrder(user,order),items,delivery:delivery??null,review:review??null};
}
function orderEvent(o,d=null,feed=false){
 let groups=io.to('user:'+o.client_id).to('restaurant:'+o.restaurant_id);
 if(d?.courier_id)groups=groups.to('user:'+d.courier_id);
 if(feed||o.status==='ready')groups=groups.to('courier:feed');
 groups.emit('order:update',{id:o.id,status:o.status});
}
app.get('/api/orders',auth,json(async req=>{
 const user=req.user;
 const param=user.role==='admin'?user.restaurant_id:user.id;
 const orders=await rows(orderSelect+' WHERE '+orderVisibility[user.role]+' ORDER BY o.created_at DESC,o.id DESC LIMIT 150',[param]);
 return orders.map(o=>redactOrder(user,o));
}));
app.get('/api/orders/:id',auth,json(req=>detail(req.user,getId(req))));
app.post('/api/orders',auth,roles('client'),safe(async(req,res)=>{
 const data=orderBody.parse(req.body);
 const order=await transaction(async db=>{
  const {items,amount,promo_code}=await quoteCart(data,db,true);
  const o=await row('INSERT INTO orders(client_id,restaurant_id,payment_method,subtotal,discount,delivery_fee,total,address,phone,lat,lng,promo_code) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *',
   [req.user.id,data.restaurant_id,data.payment_method,amount.subtotal,amount.discount,amount.delivery_fee,amount.total,data.address,data.phone,data.lat??null,data.lng??null,promo_code],db);
  for(const item of items)
   await db.query('INSERT INTO order_items(order_id,menu_item_id,name,name_kk,quantity,price) VALUES($1,$2,$3,$4,$5,$6)',[o.id,item.id,item.name,item.name_kk,item.quantity,item.price]);
  return o;
 });
 orderEvent(order);
 res.status(201).json(await detail(req.user,order.id));
}));
app.patch('/api/orders/:id/status',auth,json(async req=>{
 const id=getId(req);
 const {status}=z.object({status:z.enum(statuses)}).parse(req.body);
 const user=req.user;
 const {o,d,previous}=await transaction(async db=>{
  const current=await row('SELECT * FROM orders WHERE id=$1 FOR UPDATE',[id],db);
  if(!current)reject(404,'NOT_FOUND','Заказ не найден.');
  const d=await row('SELECT * FROM deliveries WHERE order_id=$1',[id],db);
  const own=user.role==='courier'?d?.courier_id===user.id:maySee(user,current);
  if(!own)reject(404,'NOT_FOUND','Заказ не найден.');
  if(!canAdvance(user.role,current.status,status))reject(409,'INVALID_STATUS','Такой переход статуса недоступен.');
  const o=await row('UPDATE orders SET status=$2,updated_at=now() WHERE id=$1 RETURNING *',[id,status],db);
  if(user.role==='courier')await db.query('UPDATE deliveries SET status=$2,updated_at=now() WHERE order_id=$1',[id,status]);
  return {o,d,previous:current.status};
 });
 if(status==='delivered')await tryRedis(()=>rcon.del('foodexpress:location:'+id));
 orderEvent(o,d,previous==='ready');
 return detail(user,id);
}));
app.post('/api/orders/:id/claim',auth,roles('courier'),json(async req=>{
 const id=getId(req);
 const user=req.user;
 const {o,d}=await transaction(async db=>{
  const o=await row('SELECT * FROM orders WHERE id=$1 FOR UPDATE',[id],db);
  if(!o)reject(404,'NOT_FOUND','Заказ не найден.');
  if(o.status!=='ready')reject(409,'NOT_READY','Заказ уже недоступен или ещё готовится.');
  const d=await row('INSERT INTO deliveries(order_id,courier_id,earnings) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING *',[id,user.id,o.delivery_fee],db);
  if(!d)reject(409,'ALREADY_CLAIMED','Другой курьер уже взял этот заказ.');
  return {o,d};
 });
 orderEvent(o,d,true);
 return detail(user,id);
}));
app.post('/api/orders/:id/review',auth,roles('client'),json(async req=>{
 const id=getId(req);
 const data=z.object({rating:z.number().int().min(1).max(5),comment:textField(1200).default('')}).parse(req.body);
 const {o,review}=await transaction(async db=>{
  const o=await row('SELECT * FROM orders WHERE id=$1 AND client_id=$2 FOR UPDATE',[id,req.user.id],db);
  if(!o)reject(404,'NOT_FOUND','Заказ не найден.');
  if(o.status!=='delivered')reject(409,'NOT_DELIVERED','Отзыв можно оставить после доставки.');
  await db.query('SELECT id FROM restaurants WHERE id=$1 FOR UPDATE',[o.restaurant_id]);
  const review=await row('INSERT INTO reviews(order_id,restaurant_id,client_id,rating,comment) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING rating,comment,created_at',[id,o.restaurant_id,req.user.id,data.rating,data.comment],db);
  if(!review)reject(409,'ALREADY_REVIEWED','Вы уже оставили отзыв об этом заказе.');
  await db.query('UPDATE restaurants SET rating=(SELECT round(avg(rating),1) FROM reviews WHERE restaurant_id=$1) WHERE id=$1',[o.restaurant_id]);
  return {o,review};
 });
 await clearCatalog();
 orderEvent(o);
 return review;
}));
async function updateLocation(user,id,loc){
 if(user.role!=='courier')reject(403,'FORBIDDEN','Действие доступно только курьеру.');
 const stored=await row(`UPDATE deliveries d SET lat=$3,lng=$4,updated_at=now()
 FROM orders o WHERE d.order_id=o.id AND d.order_id=$1 AND d.courier_id=$2
 AND d.status IN ('picked_up','delivering') AND o.status IN ('picked_up','delivering')
 RETURNING o.client_id,o.restaurant_id,d.lat,d.lng`,[id,user.id,loc.lat,loc.lng]);
 if(!stored)reject(409,'LOCATION_INACTIVE','Геолокация доступна только для активной доставки.');
 const result={order_id:id,lat:stored.lat,lng:stored.lng};
 await tryRedis(()=>rcon.set('foodexpress:location:'+id,JSON.stringify(result),{EX:120}));
 io.to('user:'+stored.client_id).to('restaurant:'+stored.restaurant_id).to('user:'+user.id).emit('delivery:location',result);
 return result;
}
app.post('/api/orders/:id/location',auth,roles('courier'),json(req=>updateLocation(req.user,getId(req),locationBody.parse(req.body))));

const favoritesBody=z.object({kind:z.enum(['restaurant','dish','menu_item']),id:idSchema,enabled:z.boolean()});
const favorites=async id=>{
 const [restaurantRows,menuRows]=await Promise.all([
  rows('SELECT restaurant_id FROM favorite_restaurants WHERE user_id=$1 ORDER BY restaurant_id',[id]),
  rows('SELECT f.menu_item_id FROM favorite_menu_items f JOIN menu_items m ON m.id=f.menu_item_id WHERE f.user_id=$1 AND m.removed_at IS NULL ORDER BY f.menu_item_id',[id])
 ]);
 const restaurants=restaurantRows.map(x=>x.restaurant_id),items=menuRows.map(x=>x.menu_item_id);
 return {restaurants,items,menu_items:items,dishes:items};
};
app.get('/api/favorites',auth,roles('client'),json(req=>favorites(req.user.id)));
app.put('/api/favorites',auth,roles('client'),json(async req=>{
 const data=favoritesBody.parse(req.body);
 const uid=req.user.id;
 const isRestaurant=data.kind==='restaurant';
 const table=isRestaurant?'favorite_restaurants':'favorite_menu_items';
 const col=isRestaurant?'restaurant_id':'menu_item_id';
 if(data.enabled){
  if(!(await row(isRestaurant?'SELECT id FROM restaurants WHERE id=$1':'SELECT id FROM menu_items WHERE id=$1 AND removed_at IS NULL',[data.id])))reject(404,'NOT_FOUND','Элемент не найден.');
  await q('INSERT INTO '+table+'(user_id,'+col+') VALUES($1,$2) ON CONFLICT DO NOTHING',[uid,data.id]);
 }else await q('DELETE FROM '+table+' WHERE user_id=$1 AND '+col+'=$2',[uid,data.id]);
 return favorites(uid);
}));
app.get('/api/dashboard',auth,roles('admin','courier'),json(async req=>{
 const isAdmin=req.user.role==='admin';
 const actor=isAdmin?req.user.restaurant_id:req.user.id;
 const filter=isAdmin?'o.restaurant_id=$1':'d.courier_id=$1';
 const sum=isAdmin?'o.total-o.delivery_fee':'d.earnings';
 const [stats,sales,reviews]=await Promise.all([
  row(`SELECT count(*)::int AS orders,
   count(*) FILTER (WHERE o.status='delivered')::int AS delivered,
   count(*) FILTER (WHERE o.status NOT IN ('delivered','cancelled'))::int AS active,
   coalesce(sum(${sum}) FILTER(WHERE o.status='delivered'),0)::int AS amount
   FROM orders o LEFT JOIN deliveries d ON d.order_id=o.id WHERE ${filter}`,[actor]),
  rows(`SELECT to_char(date_trunc('day',o.updated_at AT TIME ZONE 'Asia/Almaty'),'YYYY-MM-DD') AS date,sum(${sum})::int AS total
   FROM orders o LEFT JOIN deliveries d ON d.order_id=o.id
   WHERE ${filter} AND o.status='delivered' AND o.updated_at > now()-interval '14 days'
   GROUP BY 1 ORDER BY 1`,[actor]),
  isAdmin?rows('SELECT rv.rating,rv.comment,rv.created_at,rv.order_id,u.name AS author_name FROM reviews rv JOIN users u ON u.id=rv.client_id WHERE rv.restaurant_id=$1 ORDER BY rv.created_at DESC LIMIT 100',[actor]):[]
 ]);
 return {orders:stats.orders,delivered:stats.delivered,active:stats.active,revenue:isAdmin?stats.amount:0,earnings:isAdmin?0:stats.amount,sales,reviews};
}));

io.use(async(socket,next)=>{
 try{socket.data.user=await authUser(socket.handshake.auth?.token);next()}
 catch{next(new Error('Unauthorized'))}
});
io.on('connection',socket=>{
 const user=socket.data.user;
 socket.join('user:'+user.id);
 if(user.role==='admin')socket.join('restaurant:'+user.restaurant_id);
 if(user.role==='courier')socket.join('courier:feed');
 const disconnectTimer=setTimeout(()=>socket.disconnect(true),12*60*60*1000);
 disconnectTimer.unref();
 socket.once('disconnect',()=>clearTimeout(disconnectTimer));
 socket.on('order:join',async(data,ack)=>{
  try{
   const id=idSchema.parse(data?.id ?? data?.order_id);
   if(!maySee(user,await row(orderSelect+' WHERE o.id=$1',[id])))reject(404,'NOT_FOUND','Заказ не найден.');
   if(typeof ack==='function')ack({ok:true});
  }catch{if(typeof ack==='function')ack({ok:false})}
 });
 let lastLocation=0;
 socket.on('delivery:location',async(data,ack)=>{
  if(Date.now()-lastLocation<600){
   if(typeof ack==='function')ack({ok:false,code:'RATE_LIMIT'});
   return;
  }
  lastLocation=Date.now();
  try{
   const id=idSchema.parse(data?.order_id ?? data?.id);
   const loc=locationBody.parse(data);
   const result=await updateLocation(user,id,loc);
   if(typeof ack==='function')ack({ok:true,...result});
  }catch(e){if(typeof ack==='function')ack({ok:false,code:e instanceof AppError?e.code:'VALIDATION'})}
 });
});

app.use('/api',(_req,res)=>res.status(404).json({error:'Метод API не найден.',code:'NOT_FOUND'}));
const clientDist=path.join(projectDir,'client/dist');
if(existsSync(path.join(clientDist,'index.html'))){
 app.use(express.static(clientDist));
 app.get(/.*/,(_req,res)=>res.sendFile(path.join(clientDist,'index.html')));
}else app.get('/',(_req,res)=>res.type('text/plain').send('FoodExpress KZ API. For development use the Vite client, or build client/dist.'));
app.use((e,_req,res,_next)=>{
 if(e instanceof z.ZodError)return res.status(400).json({error:'Проверьте введённые данные.',code:'VALIDATION',details:e.issues.map(i=>({field:i.path.join('.'),message:i.message}))});
 if(e instanceof AppError)return res.status(e.status).json({error:e.message,code:e.code});
 if(e instanceof multer.MulterError)return res.status(400).json({error:'Требуется один файл JPEG, PNG или WebP до 4 МБ.',code:'INVALID_IMAGE'});
 if(e.type==='entity.parse.failed')return res.status(400).json({error:'Некорректный JSON.',code:'INVALID_JSON'});
 if(e.type==='entity.too.large')return res.status(413).json({error:'Слишком большой запрос.',code:'REQUEST_TOO_LARGE'});
 if(e.status===404||e.status===403)return res.status(e.status).json({error:'Ресурс недоступен.',code:'NOT_FOUND'});
 console.error(e);
 return res.status(500).json({error:'Ошибка сервера. Попробуйте ещё раз.',code:'SERVER_ERROR'});
});
http.listen(port,host,()=>console.log('FoodExpress KZ listening on '+host+':'+port));
let stopping=false;
async function stop(){
 if(stopping)return;
 stopping=true;
 io.disconnectSockets(true);
 await new Promise(resolve=>io.close(resolve));
 await pool.end();
 if(rcon.isOpen)await rcon.quit().catch(()=>{});
 process.exit(0);
}
process.on('SIGINT',stop);
process.on('SIGTERM',stop);
