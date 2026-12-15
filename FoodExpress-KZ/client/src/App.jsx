import React,{useEffect,useState,useCallback,useMemo} from 'react';
import {NavLink,Link,Route,Routes,useNavigate,useParams,useLocation} from 'react-router-dom';
import {io} from 'socket.io-client';
import {ArrowDown,ArrowLeft,ArrowRight,Check,Clock3,Flame,Heart,MapPin,Minus,Moon,Plus,Search,ShoppingBag,Star,Sun,UserRound,X,Truck,LogOut,Utensils,SlidersHorizontal,ChevronRight,PackageCheck,LocateFixed} from 'lucide-react';
import {api} from './api';
import Operations from './Operations';
import TrackingMap from './TrackingMap';

const colors=['#f6d4b1','#d3dfbb','#efd7b5','#ead0c4','#e9d5bd','#cedeca','#ebd7ca','#f0d6b6'];
const stat={pending:['Ожидает подтверждения','Растау күтілуде'],accepted:['Принят','Қабылданды'],preparing:['Готовится','Дайындалуда'],ready:['Готов к выдаче','Алып кетуге дайын'],picked_up:['Курьер забрал заказ','Курьер тапсырысты алды'],delivering:['Доставляется','Жолда'],delivered:['Доставлен','Жеткізілді'],cancelled:['Отменён','Бас тартылды']};
const steps=Object.keys(stat).filter(x=>x!=='cancelled');
const tt=(lang)=>(ru,kk)=>lang==='kk'?kk:ru;
const money=(n)=>new Intl.NumberFormat('ru-KZ').format(Number(n)||0)+' ₸';
const field=(x,k,lang)=>lang==='kk'?(x?.[k+'_kk']||x?.[k]):x?.[k];
const arr=(x,k)=>Array.isArray(x)?x:(Array.isArray(x?.[k])?x[k]:[]);
const uid=(x)=>String(x);
function read(key,def){try{return JSON.parse(localStorage.getItem('foodexpress:'+key))??def}catch{return def}}
function useSaved(key,def){const [value,set]=useState(()=>read(key,def));useEffect(()=>{localStorage.setItem('foodexpress:'+key,JSON.stringify(value))},[key,value]);return [value,set]}
function useQuery(load,deps){
 const [tick,setTick]=useState(0);const refresh=useCallback(()=>setTick(n=>n+1),[]);
 const [state,set]=useState({data:null,error:'',loading:true});
 useEffect(()=>{const ac=new AbortController();let live=true;set(s=>({...s,error:'',loading:true}));load(ac.signal).then(data=>{if(live)set({data,error:'',loading:false})}).catch(e=>{if(live)set(s=>({...s,error:e.message,loading:false}))});return()=>{live=false;ac.abort()}},[...deps,tick]);
 return {...state,refresh};
}
function Notice({children,kind='info'}){return children?<div className={'notice '+kind} role={kind==='error'?'alert':'status'}>{children}</div>:null}
function Photo({src,alt,index=0,...props}){
 return <div className={'photo '+(props.className||'')} style={{background:colors[index%colors.length]}}><Utensils className="photo-fallback"/>{src&&<img key={src} src={src} alt={alt||''} loading={props.eager?'eager':'lazy'} onError={e=>{e.currentTarget.style.display='none'}}/>}</div>
}
function Brand(){return <Link to="/" className="brand"><span className="brand-icon"><Flame size={24} strokeWidth={2.8}/></span><span>FoodExpress<small>KZ</small></span></Link>}
function Section({eyebrow,title,aside,children}){return <section className="section"><div className="section-head"><div>{eyebrow&&<div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1></div>{aside}</div>{children}</section>}
function Empty({icon:Icon=ShoppingBag,title,detail,to,action}){return <div className="empty"><span><Icon size={32}/></span><h3>{title}</h3>{detail&&<p>{detail}</p>}{to&&<Link className="button primary" to={to}>{action}<ArrowRight size={17}/></Link>}</div>}
function Like({active,action,t}){return <button className={'icon-button like'+(active?' liked':'')} type="button" aria-label={active?t('Убрать из избранного','Таңдаулыдан алып тастау'):t('В избранное','Таңдаулыға қосу')} aria-pressed={active} onClick={action}><Heart size={19} fill={active?'currentColor':'none'}/></button>}
function RestaurantCard({r,index,lang,isLiked,onLike}){
 const t=tt(lang);return <article className="restaurant-card"><div className="card-art"><Link to={'/restaurants/'+r.id} aria-label={field(r,'name',lang)}><Photo src={r.image_url||'/food/cover-'+(index+1)+'.webp'} alt={field(r,'name',lang)} index={index}/></Link><Like t={t} active={isLiked('restaurant',r.id)} action={()=>onLike('restaurant',r.id)}/></div><Link className="restaurant-body" to={'/restaurants/'+r.id}><div className="card-title"><h3>{field(r,'name',lang)}</h3><span className="rating"><Star size={14} fill="currentColor"/> {Number(r.rating||0).toFixed(1)}</span></div><p>{field(r,'cuisine',lang)}</p><div className="card-foot"><span><Clock3 size={15}/>{r.eta} {t('мин','мин')}</span><span><Truck size={16}/>{money(r.delivery_fee)}</span><ChevronRight size={18} className="card-chevron"/></div></Link></article>
}
function MenuCard({item,lang,isLiked,onLike,onAdd,index}){
 const t=tt(lang);return <article className="menu-card"><div className="card-art"><Photo src={item.image_url} alt={field(item,'name',lang)} index={index}/><Like active={isLiked('menu',item.id)} action={()=>onLike('menu',item.id)} t={t}/></div><div className="restaurant-body"><h3>{field(item,'name',lang)}</h3><p>{field(item,'description',lang)}</p><div className="card-foot"><strong>{money(item.price)}</strong><button className="add-button" disabled={item.available===false} onClick={()=>onAdd(item)} aria-label={t('Добавить в корзину','Себетке қосу')+': '+field(item,'name',lang)}><Plus size={21}/></button></div></div></article>
}
function Hero({lang}){
 const t=tt(lang);
 return <div className="hero"><div className="hero-copy"><div className="hero-tag"><Flame size={17}/>{t('ГОРОДСКАЯ ДОСТАВКА','ҚАЛАЛЫҚ ЖЕТКІЗУ')}</div><h1>{t('Вкусный город.','Дәмді қала.')}<br/><em>{t('У твоей двери.','Есігіңнің алдында.')}</em></h1><p>{t('От любимого бургера до семейного ужина. Выбирай ресторан, а доставку оставь нам.','Сүйікті бургерден отбасылық кешкі асқа дейін. Мейрамхананы таңда, жеткізуді бізге қалдыр.')}</p><Link className="button primary" to="/restaurants">{t('Смотреть рестораны','Мейрамханаларды көру')} <ArrowRight size={19}/></Link></div><Photo src="/food/hero.webp" eager alt={t('Горячая еда с доставкой','Жеткізілетін ыстық тағам')} className="hero-image"/><div className="hero-caption"><span className="hero-dot"/>{t('АЛМАТЫ, КАЗАХСТАН','АЛМАТЫ, ҚАЗАҚСТАН')}</div></div>
}
function Catalog({lang,home,restaurantQuery,onAdd,...likes}){
 const t=tt(lang), rs=arr(restaurantQuery.data,'restaurants');
 const [search,setSearch]=useState(''),[category,setCat]=useState(''),[order,setOrder]=useState('recommended'),[mode,setMode]=useState('restaurants'),[dishCategory,setDishCategory]=useState(''),[maxPrice,setMaxPrice]=useState(''),[minRating,setMinRating]=useState('');
 const dishQuery=useQuery(async signal=>mode==='dishes'? (await Promise.all(rs.map(r=>api('/restaurants/'+r.id,{signal}).then(d=>arr(d.menu,'menu').map(item=>({r,item})))))).flat():[],[mode,restaurantQuery.data]);
 const dishes=arr(dishQuery.data), term=search.trim().toLowerCase();
 const filteredDishes=dishes.filter(({r,item})=>(!dishCategory||field(item,'category',lang)===dishCategory)&&(!maxPrice||item.price<=Number(maxPrice))&&(!minRating||r.rating>=Number(minRating))&&[field(item,'name',lang),field(item,'description',lang),field(r,'name',lang)].some(v=>String(v||'').toLowerCase().includes(term))).sort((a,b)=>order==='rating'?b.r.rating-a.r.rating:order==='fee'?a.item.price-b.item.price:0);
 const filter=rs.filter(r=>(!category||field(r,'cuisine',lang)===category)&&[field(r,'name',lang),field(r,'cuisine',lang),field(r,'description',lang)].some(v=>String(v||'').toLowerCase().includes(search.trim().toLowerCase()))).sort((a,b)=>order==='rating'?b.rating-a.rating:order==='fee'?a.delivery_fee-b.delivery_fee:0);
 return <>{home&&<Hero lang={lang}/>}<Section eyebrow={t('МЕСТНЫЕ ВКУСЫ','ЖЕРГІЛІКТІ ДӘМДЕР')} title={home?t('Популярные рестораны','Танымал мейрамханалар'):t('Все рестораны','Барлық мейрамханалар')} aside={home?<Link className="link-arrow" to="/restaurants">{t('Весь каталог','Толық каталог')}<ArrowRight size={18}/></Link>:null}>
 {!home&&<div className="chips catalog-tabs"><button className={mode==='restaurants'?'selected':''} onClick={()=>{setMode('restaurants');setOrder('recommended')}}>{t('Рестораны','Мейрамханалар')}</button><button className={mode==='dishes'?'selected':''} onClick={()=>{setMode('dishes');setOrder('recommended')}}>{t('Блюда','Тағамдар')}</button></div>}
 <div className="filter-row"><label className="search"><Search size={20}/><input aria-label={mode==='dishes'?t('Искать блюдо','Тағам іздеу'):t('Искать ресторан','Мейрамхананы іздеу')} placeholder={mode==='dishes'?t('Поиск блюда или ресторана','Тағам немесе мейрамхана іздеу'):t('Поиск по названию или кухне','Атауы не ас түрі бойынша іздеу')} value={search} onChange={e=>setSearch(e.target.value)}/></label><label className="select-label"><SlidersHorizontal size={17}/><select aria-label={t('Сортировка','Сұрыптау')} value={order} onChange={e=>setOrder(e.target.value)}><option value="recommended">{t('Рекомендуемые','Ұсынылғандар')}</option><option value="rating">{t('По рейтингу','Рейтинг бойынша')}</option><option value="fee">{mode==='dishes'?t('По цене блюда','Тағам бағасы бойынша'):t('По цене доставки','Жеткізу бағасы бойынша')}</option></select></label></div>
 {mode==='dishes'?<><div className="filter-row dish-filters"><label>{t('Цена до, ₸','Бағасы, ₸ дейін')}<input type="number" min="0" value={maxPrice} onChange={e=>setMaxPrice(e.target.value)} placeholder="5000"/></label><label>{t('Рейтинг ресторана','Мейрамхана рейтингі')}<select value={minRating} onChange={e=>setMinRating(e.target.value)}><option value="">{t('Любой','Кез келгені')}</option><option value="4">4.0+</option><option value="4.5">4.5+</option><option value="4.8">4.8+</option></select></label></div><div className="chips"><button className={!dishCategory?'selected':''} onClick={()=>setDishCategory('')}>{t('Все категории','Барлық санат')}</button>{[...new Set(dishes.map(({item})=>field(item,'category',lang)).filter(Boolean))].map(c=><button className={dishCategory===c?'selected':''} key={c} onClick={()=>setDishCategory(c)}>{c}</button>)}</div><Notice kind="error">{dishQuery.error||restaurantQuery.error}</Notice>{dishQuery.loading||restaurantQuery.loading?<div className="skeleton"/>:filteredDishes.length?<div className="cards">{filteredDishes.map(({r,item},i)=><MenuCard key={item.id} {...{item,lang,index:i,...likes}} onAdd={()=>onAdd(r,item)}/>)}</div>:!dishQuery.error&&<Empty icon={Search} title={t('Блюда не найдены','Тағамдар табылмады')}/>}</>:<>
 <div className="chips"><button className={category===''?'selected':''} onClick={()=>setCat('')}>{t('Все кухни','Барлық ас түрі')}</button>{[...new Set(rs.map(r=>field(r,'cuisine',lang)).filter(Boolean))].map(c=><button key={c} className={category===c?'selected':''} onClick={()=>setCat(c)}>{c}</button>)}</div>
 <Notice kind="error">{restaurantQuery.error&&<>{t('Каталог недоступен.','Каталог қолжетімді емес.')} <button onClick={restaurantQuery.refresh}>{t('Повторить','Қайталау')}</button></>}</Notice>
 {restaurantQuery.loading&&!rs.length?<div className="skeleton-grid">{[1,2,3,4].map(n=><div key={n} className="skeleton"/>)}</div>:filter.length?<div className="cards">{filter.map(r=><RestaurantCard key={r.id} r={r} index={rs.indexOf(r)} lang={lang} {...likes}/>)}</div>:!restaurantQuery.error&&<Empty icon={Search} title={t('Ничего не найдено','Ештеңе табылмады')}/>}
 </>}</Section>{home&&<div className="benefits"><div><Flame/><strong>{t('Свежо и горячо','Балғын әрі ыстық')}</strong></div><div><Truck/><strong>{t('Доставка на карте','Картадағы жеткізу')}</strong></div><div><Heart/><strong>{t('Любимое рядом','Сүйікті тағамдар жақын')}</strong></div></div>}</>
}
function Restaurant({lang,onAdd,isLiked,onLike}){
 const {id}=useParams(), t=tt(lang), q=useQuery(signal=>api('/restaurants/'+encodeURIComponent(id),{signal}),[id]), r=q.data?.restaurant?{...q.data.restaurant,menu:q.data.menu,reviews:q.data.reviews}:q.data;
 const [search,setSearch]=useState(''),[cat,setCat]=useState(''),[sort,setSort]=useState('default');
 useEffect(()=>{setCat('');setSearch('');setSort('default')},[id,lang]);
 if(q.loading&&(!r||uid(r.id)!==id))return <div className="skeleton restaurant-skeleton"/>;
 if(q.error||!r)return <Empty icon={Search} title={t('Ресторан не найден','Мейрамхана табылмады')} detail={q.error} to="/restaurants" action={t('К каталогу','Каталогқа')}/>;
 const menu=arr(r.menu,'menu'), reviews=arr(r.reviews,'reviews');
 const filtered=menu.filter(i=>(!cat||field(i,'category',lang)===cat)&&[field(i,'name',lang),field(i,'description',lang)].some(v=>String(v||'').toLowerCase().includes(search.trim().toLowerCase()))).sort((a,b)=>sort==='asc'?a.price-b.price:sort==='desc'?b.price-a.price:0);
 return <><Link to="/restaurants" className="back"><ArrowLeft size={18}/>{t('Все рестораны','Барлық мейрамханалар')}</Link><div className="restaurant-hero"><Photo src={r.image_url} alt={field(r,'name',lang)} eager/><div className="restaurant-hero-copy"><div className="eyebrow">{field(r,'cuisine',lang)}</div><h1>{field(r,'name',lang)}</h1><p>{field(r,'description',lang)}</p><div className="pills"><span><Star size={15}/>{Number(r.rating||0).toFixed(1)}</span><span><Clock3 size={16}/>{r.eta} {t('мин','мин')}</span><span><Truck size={16}/>{money(r.delivery_fee)}</span></div><div className="address-line"><MapPin size={16}/>{r.address}</div></div><Like active={isLiked('restaurant',r.id)} action={()=>onLike('restaurant',r.id)} t={t}/></div>
 <Section title={t('Меню','Мәзір')} eyebrow={t('ВЫБИРАЙ ПО ВКУСУ','ДӘМІҢЕ САЙ ТАҢДА')}>
 <div className="filter-row"><label className="search"><Search size={20}/><input aria-label={t('Искать блюдо','Тағам іздеу')} placeholder={t('Поиск в меню','Мәзірден іздеу')} value={search} onChange={e=>setSearch(e.target.value)}/></label><label className="select-label"><SlidersHorizontal size={17}/><select aria-label={t('Сортировка','Сұрыптау')} value={sort} onChange={e=>setSort(e.target.value)}><option value="default">{t('По умолчанию','Әдепкі бойынша')}</option><option value="asc">{t('Сначала дешевле','Алдымен арзанырақ')}</option><option value="desc">{t('Сначала дороже','Алдымен қымбатырақ')}</option></select></label></div>
 <div className="chips"><button className={!cat?'selected':''} onClick={()=>setCat('')}>{t('Всё меню','Толық мәзір')}</button>{[...new Set(menu.map(i=>field(i,'category',lang)).filter(Boolean))].map(c=><button key={c} className={cat===c?'selected':''} onClick={()=>setCat(c)}>{c}</button>)}</div>
 {filtered.length?<div className="cards">{filtered.map((i,index)=><MenuCard key={i.id} lang={lang} item={i} index={index} isLiked={isLiked} onLike={onLike} onAdd={item=>onAdd(r,item)}/>)}</div>:<Empty icon={Search} title={t('Блюда не найдены','Тағамдар табылмады')}/>}
 </Section><Section title={t('Отзывы','Пікірлер')}>{reviews.length?<div className="reviews">{reviews.map((v,i)=><article key={v.id||i} className="panel"><div className="card-title"><strong>{v.user_name||v.author_name||t('Клиент','Клиент')}</strong><span className="rating"><Star size={14} fill="currentColor"/> {v.rating}</span></div><p>{v.comment}</p></article>)}</div>:<p className="muted">{t('Пока нет отзывов.','Әзірге пікірлер жоқ.')}</p>}</Section></>
}
const pay={cash:['Наличными при получении','Алу кезінде қолма-қол'],card:['Карта (демо)','Карта (демо)'],kaspi:['Kaspi (демо)','Kaspi (демо)']};
function Auth({lang,token,setSession}){
 const t=tt(lang),land=useLocation(), nav=useNavigate(),[mode,setMode]=useState('login'),[form,setForm]=useState({email:'',password:'',name:''}),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{if(token)nav(land.state?.from||'/account',{replace:true})},[token,nav,land.state]);
 async function submit(e){e.preventDefault();setErr('');setBusy(true);try{setSession(await api('/auth/'+mode,{method:'POST',body:form}))}catch(e){setErr(e.message)}finally{setBusy(false)}}
 const roles={client:t('Клиент','Клиент'),admin:t('Ресторан','Мейрамхана'),courier:t('Курьер','Курьер')};
 return <div className="auth-layout"><div className="auth-image"><Photo src="/food/hero.webp" eager/><div><Flame/><h2>{t('Твой город. Твой вкус.','Өз қалаң. Өз дәмің.')}</h2></div></div><form className="auth-form panel" onSubmit={submit}><div className="chips"><button type="button" className={mode==='login'?'selected':''} onClick={()=>{setMode('login');setErr('')}}>{t('Вход','Кіру')}</button><button type="button" className={mode==='register'?'selected':''} onClick={()=>{setMode('register');setErr('')}}>{t('Регистрация','Тіркелу')}</button></div><h1>{mode==='login'?t('С возвращением!','Қайта келуіңмен!'):t('Создать аккаунт','Аккаунт ашу')}</h1><Notice kind="error">{err}</Notice>{mode==='register'&&<label>{t('Имя','Аты')}<input value={form.name} required minLength={2} onChange={e=>setForm({...form,name:e.target.value})} autoComplete="name"/></label>}<label>Email<input type="email" value={form.email} required onChange={e=>setForm({...form,email:e.target.value})} autoComplete="email"/></label><label>{t('Пароль','Құпиясөз')}<input type="password" required minLength={mode==='register'?8:1} value={form.password} onChange={e=>setForm({...form,password:e.target.value})} autoComplete={mode==='register'?'new-password':'current-password'}/></label><button className="button primary" disabled={busy}>{mode==='login'?t('Войти','Кіру'):t('Зарегистрироваться','Тіркелу')}<ArrowRight size={18}/></button>{mode==='login'&&<div className="demo-auth"><span>{t('Войти с тестовым аккаунтом','Тест аккаунтымен кіру')}</span><div className="chips">{Object.entries(roles).map(([role,name])=><button key={role} type="button" onClick={()=>setForm({email:role+'@foodexpress.test',password:'FoodDemo2026!',name:''})}>{name}</button>)}</div></div>}</form></div>
}
function Cart({lang,cart,setCart,token,user,checkout}) {
 const t=tt(lang), nav=useNavigate(),lines=cart.items||[];
 const [form,setForm]=useState({address:'',phone:'',payment_method:'cash',promo_code:'',lat:null,lng:null});
 const [locating,setLocating]=useState(false),[code,setCode]=useState(''),[quote,setQuote]=useState(null),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
 const payload=useMemo(()=>({...form,promo_code:code,restaurant_id:cart.restaurant?.id,items:lines.map(l=>({menu_item_id:l.item.id,quantity:l.quantity}))}),[form,code,cart,lines]);
 const local=lines.reduce((s,l)=>s+Number(l.item.price)*l.quantity,0), fee=Number(cart.restaurant?.delivery_fee)||0;
 const totals=quote||{subtotal:local,delivery_fee:fee,discount:0,total:local+fee};
 useEffect(()=>{setQuote(null);if(!lines.length)return;const ac=new AbortController();const timer=setTimeout(()=>api('/quote',{method:'POST',token,body:payload,signal:ac.signal}).then(d=>{if(!ac.signal.aborted){setQuote(d);setErr('')}}).catch(e=>{if(!ac.signal.aborted&&code)setErr(e.message)}),180);return()=>{clearTimeout(timer);ac.abort()}},[token,user?.role,payload,lines.length,code]);
 function change(id,delta){setCart(c=>{const items=c.items.map(l=>uid(l.item.id)===uid(id)?{...l,quantity:Math.min(30,l.quantity+delta)}:l).filter(l=>l.quantity>0);return items.length?{...c,items}:{items:[],restaurant:null}})}
 function locate(){
 if(!navigator.geolocation){setErr(t('Геолокация недоступна','Геолокация қолжетімді емес'));return}
 setLocating(true);navigator.geolocation.getCurrentPosition(p=>{setForm(f=>({...f,lat:p.coords.latitude,lng:p.coords.longitude}));setLocating(false)},()=>{setErr(t('Не удалось получить геолокацию','Геолокация анықталмады'));setLocating(false)},{timeout:8000});
 }
 async function submit(e){
 e.preventDefault(); if(!token){nav('/auth',{state:{from:'/checkout'}});return} setErr('');setBusy(true);
 try {const o=await api('/orders',{method:'POST',token,body:payload});setCart({restaurant:null,items:[]});nav('/orders/'+(o.id??o.order?.id))}catch(e){setErr(e.message)}finally{setBusy(false)}
 }
 if(!lines.length)return <Section title={t('Корзина','Себет')}><Empty title={t('В корзине пока ничего нет','Себет әзірге бос')} to="/restaurants" action={t('Выбрать ресторан','Мейрамхана таңдау')}/></Section>;
 return <Section eyebrow={t('ПОЧТИ ГОТОВО','ДАЙЫН ДЕУГЕ ЖАҚЫН')} title={checkout?t('Оформление заказа','Тапсырысты рәсімдеу'):t('Корзина','Себет')}><div className="split"><div><div className="panel"><Link className="link-arrow" to={'/restaurants/'+cart.restaurant.id}><ArrowLeft size={17}/>{field(cart.restaurant,'name',lang)}</Link><div className="line-list">{lines.map(l=><div className="cart-line" key={l.item.id}><Photo src={l.item.image_url}/><div><strong>{field(l.item,'name',lang)}</strong><p>{money(l.item.price)}</p></div><div className="stepper"><button aria-label={t('Уменьшить','Азайту')} onClick={()=>change(l.item.id,-1)}><Minus size={16}/></button><b>{l.quantity}</b><button aria-label={t('Увеличить','Көбейту')} onClick={()=>change(l.item.id,1)}><Plus size={16}/></button></div></div>)}</div></div>{checkout&&<form id="checkout-form" className="panel form-panel" onSubmit={submit}><h2>{t('Куда доставить?','Қайда жеткіземіз?')}</h2><label>{t('Адрес доставки','Жеткізу мекенжайы')}<input placeholder={t('Улица, дом, квартира','Көше, үй, пәтер')} value={form.address} required minLength={5} maxLength={250} onChange={e=>setForm({...form,address:e.target.value})}/></label><label>{t('Телефон','Телефон')}<input type="tel" placeholder="+7 700 000 00 00" value={form.phone} required minLength={8} maxLength={30} onChange={e=>setForm({...form,phone:e.target.value})}/></label><button type="button" className="button secondary" disabled={locating} onClick={locate}><LocateFixed size={17}/>{form.lat?t('Уточнить точку по GPS','GPS арқылы орынды нақтылау'):t('Добавить точку с моего устройства','Орнымды құрылғыдан қосу')}</button><details className="checkout-map"><summary>{form.lat?t('Точка доставки отмечена','Жеткізу орны белгіленді'):t('Отметить доставку на карте','Картадан жеткізу орнын белгілеу')}</summary><TrackingMap restaurant={cart.restaurant} destination={form} lang={lang} onSelect={p=>setForm(f=>({...f,...p}))}/><button type="button" className="button secondary" onClick={()=>{const r=cart.restaurant;setForm(f=>({...f,lat:(Number(r.lat)||43.2389)+0.011,lng:(Number(r.lng)||76.8897)+0.012,address:f.address||t('Алматы, проспект Абая, 10 (демо)','Алматы, Абай даңғылы, 10 (демо)')}))}}>{t('Использовать демонстрационный адрес','Демонстрациялық мекенжайды қолдану')}</button></details><label>{t('Способ оплаты','Төлем тәсілі')}<select value={form.payment_method} onChange={e=>setForm({...form,payment_method:e.target.value})}>{Object.entries(pay).map(([k,[ru,kk]])=><option key={k} value={k}>{t(ru,kk)}</option>)}</select></label><p className="muted">{t('Это учебный сервис. Никаких списаний или запросов банковских данных.','Бұл оқу сервисі. Ақша алынбайды, банк деректері сұралмайды.')}</p></form>}</div><aside className="panel cart-summary"><h2>{t('Твой заказ','Тапсырысың')}</h2><div className="summary-row"><span>{t('Блюда','Тағамдар')}</span><strong>{money(totals.subtotal)}</strong></div><div className="summary-row"><span>{t('Доставка','Жеткізу')}</span><strong>{money(totals.delivery_fee)}</strong></div>{totals.discount>0&&<div className="summary-row"><span>{t('Скидка','Жеңілдік')}</span><strong>−{money(totals.discount)}</strong></div>}{checkout&&token&&user?.role==='client'&&<form className="promo" onSubmit={e=>{e.preventDefault();setErr('');setCode(form.promo_code.trim().toUpperCase())}}><input aria-label={t('Промокод','Промокод')} placeholder={t('Промокод','Промокод')} value={form.promo_code} maxLength={32} onChange={e=>setForm({...form,promo_code:e.target.value})}/><button className="button secondary" type="submit">{t('Применить','Қолдану')}</button>{code&&<button type="button" className="icon-button" aria-label={t('Убрать промокод','Промокодты өшіру')} onClick={()=>{setErr('');setCode('');setForm(f=>({...f,promo_code:''}))}}><X size={17}/></button>}</form>}<Notice kind="error">{err}</Notice><div className="summary-row total"><span>{t('Итого','Барлығы')}</span><strong>{money(totals.total)}</strong></div>{checkout?(!token?<Link to="/auth" state={{from:'/checkout'}} className="button primary">{t('Войти для заказа','Тапсырыс үшін кіру')}<ArrowRight size={18}/></Link>:user?.role==='client'?<button disabled={busy} form="checkout-form" className="button primary">{busy?t('Отправляем…','Жіберілуде…'):t('Оформить заказ','Тапсырыс беру')}<ArrowRight size={18}/></button>:<Notice>{t('Заказы оформляет клиент.','Тапсырысты клиент береді.')}</Notice>):<Link to="/checkout" className="button primary">{t('К оформлению','Рәсімдеуге өту')}<ArrowRight size={18}/></Link>}</aside></div></Section>
}
function FavPage({lang,restaurantQuery,favorites,onLike,isLiked,onAdd}){
 const t=tt(lang), rs=arr(restaurantQuery.data,'restaurants');
 const meals=useQuery(async signal=>{
 if(!rs.length||!favorites.some(f=>f.kind==='menu')) return [];
 const related=[...new Set(favorites.filter(f=>f.kind==='menu').map(f=>f.restaurant_id).filter(Boolean))];
 const all=await Promise.all((related.length&&favorites.filter(f=>f.kind==='menu').every(f=>f.restaurant_id)?rs.filter(r=>related.some(id=>uid(id)===uid(r.id))):rs).map(r=>api('/restaurants/'+r.id,{signal}).then(d=>({r,menu:d.menu||d.restaurant?.menu||[]}))));
 return all.flatMap(({r,menu})=>menu.filter(i=>isLiked('menu',i.id)).map(item=>({r,item})));
 },[restaurantQuery.data,JSON.stringify(favorites)]);
 const likedRs=rs.filter(r=>isLiked('restaurant',r.id));
 return <Section title={t('Избранное','Таңдаулылар')} eyebrow={t('ТВОИ ЛЮБИМЫЕ ВКУСЫ','СҮЙІКТІ ДӘМДЕРІҢ')}><Notice kind="error">{meals.error}</Notice>{!favorites.length?<Empty icon={Heart} title={t('Здесь будут любимые блюда и рестораны','Сүйікті тағамдар мен мейрамханалар осында болады')} to="/restaurants" action={t('К каталогу','Каталогқа')}/>:<>{likedRs.length>0&&<div className="cards">{likedRs.map((r,i)=><RestaurantCard key={r.id} r={r} index={i} {...{lang,isLiked,onLike}}/>)}</div>}{arr(meals.data).length>0&&<><h2 className="subhead">{t('Любимые блюда','Сүйікті тағамдар')}</h2><div className="cards">{meals.data.map(({r,item},i)=><MenuCard key={item.id} {...{item,lang,isLiked,onLike}} index={i} onAdd={()=>onAdd(r,item)}/>)}</div></>}</>}</Section>
}
function Status({status,lang}){return <span className={'status-badge st-'+status}>{stat[status]?tt(lang)(...stat[status]):status}</span>}
function Require({user,token,lang,children,client=false}){
 const t=tt(lang),l=useLocation();
 if(!token)return <Empty icon={UserRound} title={t('Сначала войди в аккаунт','Алдымен аккаунтқа кір')} to="/auth" action={t('Войти','Кіру')}/>;
 if(!user)return <p className="muted">{t('Загрузка…','Жүктелуде…')}</p>;
 if(client&&user.role!=='client')return <Empty icon={UserRound} title={t('Это раздел клиента','Бұл клиент бөлімі')} to="/account" action={t('Мой кабинет','Жеке кабинет')}/>;
 return children;
}
function OrderList({lang,token,socket}){
 const t=tt(lang),q=useQuery(signal=>api('/orders',{token,signal}),[token]), orders=arr(q.data,'orders');
 useEffect(()=>{if(!socket)return;socket.on('order:update',q.refresh);return()=>socket.off('order:update',q.refresh)},[socket,q.refresh]);
 return <Section eyebrow={t('ТВОЯ ИСТОРИЯ','ТАПСЫРЫСТАР ТАРИХЫ')} title={t('Мои заказы','Менің тапсырыстарым')}><Notice kind="error">{q.error}</Notice>{q.loading&&!orders.length?<div className="skeleton"/>:orders.length?<div className="order-list">{orders.map(o=><Link className="panel order-row" to={'/orders/'+o.id} key={o.id}><span className="order-icon"><ShoppingBag size={21}/></span><div><h3>{field(o,'restaurant_name',lang)||t('Заказ','Тапсырыс')} <small>#{o.id}</small></h3><p>{new Date(o.created_at).toLocaleString(lang==='kk'?'kk-KZ':'ru-KZ')}</p></div><Status status={o.status} lang={lang}/><strong>{money(o.total)}</strong><ChevronRight size={20}/></Link>)}</div>:!q.error&&<Empty icon={PackageCheck} title={t('Заказов пока нет','Әзірге тапсырыс жоқ')} to="/restaurants" action={t('Выбрать ресторан','Мейрамхана таңдау')}/>}</Section>
}
function OrderDetail({lang,token,socket}){
 const t=tt(lang),{id}=useParams(),q=useQuery(signal=>api('/orders/'+id,{token,signal}),[token,id]), o=q.data?.order?{...q.data.order,...q.data}:q.data;
 const [pos,setPos]=useState(null),[rating,setRating]=useState(5),[comment,setComment]=useState(''),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{setPos(null);setComment('');setErr('')},[id]);
 useEffect(()=>{
 if(!socket)return;
 const join=()=>socket.emit('order:join',{id:Number(id)});
 const update=e=>{if(!e?.id||uid(e.id)===id)q.refresh()};
 const loc=e=>{if(uid(e.order_id)===id)setPos({lat:e.lat,lng:e.lng})};
 join();socket.on('connect',join);socket.on('order:update',update);socket.on('delivery:location',loc);
 return()=>{socket.emit('order:leave',{id:Number(id)});socket.off('connect',join);socket.off('order:update',update);socket.off('delivery:location',loc)};
 },[socket,id,q.refresh]);
 const ri=useQuery(signal=>o?.restaurant_id?api('/restaurants/'+o.restaurant_id,{signal}):Promise.resolve(null),[o?.restaurant_id]);
 async function act(e,kind){e.preventDefault();setBusy(true);setErr('');try{await api('/orders/'+id+'/'+kind,{method:kind==='review'?'POST':'PATCH',token,body:kind==='review'?{rating,comment}:{status:'cancelled'}});q.refresh()}catch(e){setErr(e.message)}finally{setBusy(false)}}
 if(q.error&&!o)return <Empty title={t('Заказ недоступен','Тапсырыс қолжетімсіз')} detail={q.error} to="/orders" action={t('Мои заказы','Менің тапсырыстарым')}/>;
 if(!o||uid(o.id)!==id)return <div className="skeleton restaurant-skeleton"/>;
 const statusIdx=steps.indexOf(o.status);
 return <><Link className="back" to="/orders"><ArrowLeft size={17}/>{t('Мои заказы','Менің тапсырыстарым')}</Link><Section title={t('Заказ №','Тапсырыс №')+o.id} eyebrow={field(o,'restaurant_name',lang)} aside={<Status status={o.status} lang={lang}/>}><div className="split"><div><div className="panel"><h2>{t('Карта доставки','Жеткізу картасы')}</h2><TrackingMap restaurant={ri.data?.restaurant||ri.data} destination={o} courier={pos||o.delivery} lang={lang}/><p className="address-line"><MapPin size={17}/>{o.address}</p>{o.delivery?.courier_name&&<p className="muted">{t('Курьер: ','Курьер: ')}{o.delivery.courier_name}</p>}</div><div className="panel form-panel"><h2>{t('Состав заказа','Тапсырыс құрамы')}</h2>{arr(o.items,'items').map((i,index)=><div className="summary-row" key={i.id||index}><span>{i.quantity} × {field(i,'name',lang)}</span><b>{money(i.price*i.quantity)}</b></div>)}<div className="summary-row"><span>{t('Доставка','Жеткізу')}</span><b>{money(o.delivery_fee)}</b></div>{o.discount>0&&<div className="summary-row"><span>{t('Скидка','Жеңілдік')}</span><b>−{money(o.discount)}</b></div>}<div className="summary-row total"><span>{t('Итого','Барлығы')}</span><b>{money(o.total)}</b></div><p className="muted">{pay[o.payment_method]?t(...pay[o.payment_method]):o.payment_method}</p></div></div><aside><div className="panel"><h2>{t('Статус заказа','Тапсырыс күйі')}</h2>{o.status==='cancelled'?<Status status={o.status} lang={lang}/>:<ol className="timeline">{steps.map((s,i)=><li className={i<=statusIdx?'done':''} key={s}><span>{i<statusIdx?<Check size={13}/>:null}</span>{t(...stat[s])}</li>)}</ol>}{o.status==='pending'&&<button className="button secondary" type="button" onClick={e=>act(e,'status')} disabled={busy}>{t('Отменить заказ','Тапсырыстан бас тарту')}</button>}<Notice kind="error">{err||q.error}</Notice></div>{o.status==='delivered'&&<div className="panel form-panel"><h2>{t('Твой отзыв','Пікірің')}</h2>{o.review?<><div className="rating"><Star size={17} fill="currentColor"/>{o.review.rating}/5</div><p>{o.review.comment}</p></>:<form onSubmit={e=>act(e,'review')}><div className="review-stars">{[1,2,3,4,5].map(n=><button type="button" key={n} aria-pressed={n===rating} aria-label={n+'/5'} onClick={()=>setRating(n)}><Star size={24} fill={n<=rating?'currentColor':'none'}/></button>)}</div><label>{t('Комментарий','Пікір')}<textarea maxLength={1000} value={comment} onChange={e=>setComment(e.target.value)}/></label><button className="button primary" disabled={busy}>{t('Опубликовать отзыв','Пікірді жариялау')}</button></form>}</div>}</aside></div></Section></>
}
function Account({user,token,lang,socket,signout}){
 const t=tt(lang);return <>{user.role==='client'?<><div className="account-banner panel"><span className="order-icon"><UserRound/></span><div><h2>{user.name}</h2><p className="muted">{user.email}</p></div><button className="button secondary" onClick={signout}><LogOut size={17}/>{t('Выйти','Шығу')}</button></div><OrderList {...{lang,token,socket}}/></>:<><div className="account-banner panel"><span className="order-icon"><UserRound/></span><div><strong>{user.name}</strong><p className="muted">{user.email}</p></div><button className="button secondary" onClick={signout}><LogOut size={17}/>{t('Выйти','Шығу')}</button></div><Operations {...{user,token,lang,socket}}/></>}</>
}
function Header({lang,setLang,theme,setTheme,user,cart}){
 const t=tt(lang),num=(cart.items||[]).reduce((n,l)=>n+l.quantity,0);
 return <header className="site-header"><div className="header-inner"><Brand/><span className="location"><MapPin size={16}/>{t('Алматы','Алматы')}</span><nav className="header-nav" aria-label={t('Основная навигация','Негізгі мәзір')}><NavLink to="/restaurants">{t('Рестораны','Мейрамханалар')}</NavLink><NavLink to={user&&user.role!=='client'?'/account':'/orders'}>{user&&user.role!=='client'?t('Кабинет','Кабинет'):t('Мои заказы','Тапсырыстар')}</NavLink></nav><div className="header-actions"><button className="icon-button locale" onClick={()=>setLang(lang==='ru'?'kk':'ru')} aria-label={t('Переключить на казахский','Орыс тіліне ауысу')}>{lang==='ru'?'KZ':'RU'}</button><button className="icon-button theme" onClick={()=>setTheme(theme==='dark'?'light':'dark')} aria-label={t('Изменить тему','Тақырыпты өзгерту')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button><NavLink className="icon-button top-favorite" to="/favorites" aria-label={t('Избранное','Таңдаулылар')}><Heart size={19}/></NavLink><NavLink className="icon-button top-account" to={user?'/account':'/auth'} aria-label={t('Аккаунт','Аккаунт')}><UserRound size={19}/></NavLink><NavLink className="head-cart" to="/cart" aria-label={t('Корзина','Себет')}><ShoppingBag size={18}/><span>{t('Корзина','Себет')}</span><b>{num}</b></NavLink></div></div><nav className="mobile-nav"><NavLink to="/restaurants">{t('Рестораны','Мейрамханалар')}</NavLink><NavLink to="/favorites"><Heart size={14}/>{t('Избранное','Таңдаулылар')}</NavLink><NavLink to={user&&user.role!=='client'?'/account':'/orders'}>{user&&user.role!=='client'?t('Кабинет','Кабинет'):t('Заказы','Тапсырыстар')}</NavLink></nav></header>
}
function normalizeFavorites(d){
 if(Array.isArray(d))return d.map(f=>({kind:f.kind==='restaurant'?'restaurant':'menu',id:f.id??f.restaurant_id??f.menu_item_id,restaurant_id:f.restaurant_id})).filter(f=>f.id!=null);
 if(Array.isArray(d?.favorites))return normalizeFavorites(d.favorites);
 const pack=(a,kind)=>arr(a).map(x=>({kind,id:typeof x==='object'?(kind==='restaurant'?x.restaurant_id??x.id:x.menu_item_id??x.id):x,restaurant_id:x?.restaurant_id}));
 return [...pack(d?.restaurants??d?.restaurant_ids,'restaurant'),...pack(d?.menu??d?.items??d?.menu_items??d?.menu_item_ids,'menu')];
}
export default function App(){
 const [lang,setLang]=useSaved('lang','ru'),[theme,setTheme]=useSaved('theme','light'),[cart,setCart]=useSaved('cart',{restaurant:null,items:[]});
 const [session,setSession]=useSaved('session',null),token=session?.token,user=session?.user;
 const [socket,setSocket]=useState(null),[toast,setToast]=useState(''),[replace,setReplace]=useState(null);
 const [guest,setGuest]=useSaved('guestFavorites',[]),[saved,setSaved]=useState([]);
 const route=useLocation(),nav=useNavigate(),t=tt(lang);
 const restaurantQuery=useQuery(signal=>api('/restaurants',{signal}),[]);
 useEffect(()=>{document.documentElement.lang=lang;document.documentElement.dataset.theme=theme},[lang,theme]);
 useEffect(()=>{window.scrollTo(0,0)},[route.pathname]);
 useEffect(()=>{if(!toast)return;const tm=setTimeout(()=>setToast(''),3200);return()=>clearTimeout(tm)},[toast]);
 useEffect(()=>{
 if(!token){setSocket(null);setSaved([]);return}
 const ac=new AbortController();
 api('/auth/me',{token,signal:ac.signal}).then(d=>{const current=d.user||d;if(current?.id)setSession(s=>s?.token===token?{...s,user:current}:s)}).catch(e=>{if(e.status===401)setSession(s=>s?.token===token?null:s)});
 api('/favorites',{token,signal:ac.signal}).then(d=>setSaved(normalizeFavorites(d))).catch(()=>{});
 const conn=io({auth:{token}});setSocket(conn);
 const notify=e=>{if(e?.id&&user?.role==='client')setToast(tt(read('lang','ru'))('Обновлён статус заказа №','Тапсырыс күйі жаңартылды №')+e.id)};
 conn.on('order:update',notify);
 return()=>{ac.abort();conn.disconnect()};
 },[token]);
 const favorites=token&&user?.role==='client'?saved:guest;
 const isLiked=(kind,id)=>favorites.some(f=>f.kind===kind&&uid(f.id)===uid(id));
 async function onLike(kind,id){
 const enabled=!isLiked(kind,id), change=a=>enabled?[...a,{kind,id}]:a.filter(f=>!(f.kind===kind&&uid(f.id)===uid(id)));
 if(!token||user?.role!=='client'){setGuest(change);return}
 try{const d=await api('/favorites',{token,method:'PUT',body:{kind:kind==='menu'?'menu_item':kind,id,enabled}});setSaved(normalizeFavorites(d))}catch(e){setToast(e.message)}
 }
 function add(r,item,newCart=false){
 if(!newCart&&cart.restaurant&&uid(cart.restaurant.id)!==uid(r.id)){setReplace({r,item});return}
 setCart(c=>{if(newCart)return {restaurant:r,items:[{item,quantity:1}]};const current=c.items.find(l=>uid(l.item.id)===uid(item.id));return {restaurant:r,items:current?c.items.map(l=>l===current?{...l,quantity:Math.min(30,l.quantity+1)}:l):[...c.items,{item,quantity:1}]}});
 setReplace(null);setToast(t('Добавлено в корзину','Себетке қосылды'));
 }
 const likes={isLiked,onLike}, auth={user,token,lang}, onAdd=(r,i)=>add(r,i);
 function signout(){setSession(null);nav('/')}
 return <><Header {...{lang,setLang,theme,setTheme,user,cart}}/><main className="container"><Routes>
 <Route path="/" element={<Catalog key={lang+'home'} home {...{lang,restaurantQuery,onAdd,...likes}}/>}/>
 <Route path="/restaurants" element={<Catalog key={lang+'all'} {...{lang,restaurantQuery,onAdd,...likes}}/>}/>
 <Route path="/restaurants/:id" element={<Restaurant {...{lang,onAdd,...likes}}/>}/>
 <Route path="/cart" element={<Cart {...{lang,cart,setCart,token,user}}/>}/>
 <Route path="/checkout" element={<Cart checkout {...{lang,cart,setCart,token,user}}/>}/>
 <Route path="/favorites" element={<FavPage {...{lang,restaurantQuery,favorites,onAdd,...likes}}/>}/>
 <Route path="/auth" element={<Auth {...{lang,token,setSession}}/>}/>
 <Route path="/account" element={<Require {...auth}><Account {...{...auth,socket,signout}}/></Require>}/>
 <Route path="/orders" element={<Require {...auth} client><OrderList {...{lang,token,socket}}/></Require>}/>
 <Route path="/orders/:id" element={<Require {...auth} client><OrderDetail {...{lang,token,socket}}/></Require>}/>
 <Route path="*" element={<Empty icon={Search} title={t('Страница не найдена','Бет табылмады')} to="/" action={t('На главную','Басты бетке')}/>}/>
 </Routes></main><footer><div className="container footer-inner"><Brand/><p>{t('Учебный проект · Алматы, Казахстан','Оқу жобасы · Алматы, Қазақстан')}</p><Link to="/restaurants">{t('Рестораны','Мейрамханалар')}<ArrowRight size={16}/></Link></div></footer>
 {toast&&<div role="status" className="toast"><span><Check size={17}/></span>{toast}<button aria-label={t('Закрыть','Жабу')} onClick={()=>setToast('')}><X size={19}/></button></div>}
 {replace&&<div className="dialog-overlay" onClick={()=>setReplace(null)}><div className="panel dialog" role="dialog" aria-modal="true" aria-label={t('Заменить корзину?','Себетті ауыстыру керек пе?')} onClick={e=>e.stopPropagation()}><h2>{t('Начать новую корзину?','Жаңа себет бастау керек пе?')}</h2><p>{t('Один заказ можно сделать только из одного ресторана. Замени текущие блюда, чтобы добавить это.','Тапсырыс бір мейрамханадан беріледі. Осы тағамды қосу үшін себетті ауыстыр.')}</p><div><button autoFocus className="button secondary" onClick={()=>setReplace(null)}>{t('Оставить корзину','Себетті қалдыру')}</button><button className="button primary" onClick={()=>add(replace.r,replace.item,true)}>{t('Заменить','Ауыстыру')}</button></div></div></div>}</>
}
