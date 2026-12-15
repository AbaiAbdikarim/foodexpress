import React, { useEffect, useRef, useState } from 'react';
import { Bike, ClipboardList, Clock3, ImagePlus, MapPin, PackageCheck, Plus, RefreshCw, Star, Store, Wallet, X } from 'lucide-react';
import TrackingMap, { getPoint } from './TrackingMap';
import { api } from './api';
import './operations.css';

const dictionary = {
  admin:'Кабинет ресторана|Мейрамхана кабинеті', courier:'Кабинет курьера|Курьер кабинеті',
  adminIntro:'Управляйте заказами и обновляйте меню.|Тапсырыстарды басқарып, мәзірді жаңартыңыз.',
  courierIntro:'Берите заказы и делитесь геопозицией во время доставки.|Тапсырыс алып, жеткізу кезінде геодеректерді бөлісіңіз.',
  orders:'Заказы|Тапсырыстар', menu:'Меню|Мәзір', stats:'Статистика|Статистика', history:'История|Тарих',
  emptyOrders:'Заказов пока нет.|Тапсырыстар әлі жоқ.', none:'Пока нет данных.|Әзірге дерек жоқ.', emptyMenu:'В меню пока нет блюд.|Мәзірде әзірге тағам жоқ.',
  order:'Заказ|Тапсырыс', revenue:'Выручка|Түсім', earnings:'Заработок|Табыс', sales:'Динамика продаж|Сатылым динамикасы', rides:'Динамика заработка|Табыс динамикасы',
  accept:'Принять заказ|Тапсырысты қабылдау', reject:'Отклонить|Қабылдамау', preparingAction:'Начать готовить|Дайындауды бастау', readyAction:'Готов к выдаче|Беруге дайын', claim:'Взять на доставку|Жеткізуге алу', pickup:'Забрал заказ|Тапсырысты алдым', travel:'Начать доставку|Жеткізуді бастау', done:'Подтвердить доставку|Жеткізуді растау',
  pending:'Ожидает подтверждения|Растауды күтуде', accepted:'Принят|Қабылданды', preparing:'Готовится|Дайындалуда', ready:'Готов к выдаче|Беруге дайын', picked_up:'Курьер забрал|Курьер алды', delivering:'Доставляется|Жеткізілуде', delivered:'Доставлен|Жеткізілді', cancelled:'Отменён|Бас тартылды',
  reviews:'Отзывы клиентов|Клиент пікірлері', newDish:'Добавить блюдо|Тағам қосу', editDish:'Редактировать блюдо|Тағамды өңдеу', edit:'Изменить|Өңдеу', remove:'Удалить|Жою',
  removeAsk:'Удалить это блюдо из меню?|Осы тағамды мәзірден жоясыз ба?', rejectAsk:'Отклонить этот заказ?|Бұл тапсырыстан бас тартасыз ба?',
  save:'Сохранить|Сақтау', cancel:'Отмена|Бас тарту', available:'В продаже|Сатылымда', unavailable:'Снято с продажи|Сатылымда жоқ',
  name:'Название (рус.)|Атауы (орысша)', name_kk:'Название (каз.)|Атауы (қазақша)', category:'Категория (рус.)|Санат (орысша)', category_kk:'Категория (каз.)|Санат (қазақша)',
  description:'Описание (рус.)|Сипаттама (орысша)', description_kk:'Описание (каз.)|Сипаттама (қазақша)', price:'Цена, ₸|Бағасы, ₸', image_url:'Путь к фото|Сурет жолы', upload:'Загрузить фото|Сурет жүктеу',
  live:'Включить геолокацию|Геолокацияны қосу', simulate:'Запустить демо-движение|Демо қозғалысты бастау', stop:'Остановить|Тоқтату',
  liveOn:'Геолокация передаётся клиенту этого заказа.|Геолокация осы тапсырыс клиентіне жіберіледі.',
  demoOn:'На карте показывается учебное движение.|Картада демо қозғалыс көрсетіледі.',
  geoUnavailable:'Геолокация недоступна. Для неё нужен HTTPS или localhost и разрешение браузера.|Геолокация қолжетімсіз. HTTPS немесе localhost және браузер рұқсаты қажет.',
  locationError:'Не удалось передать координаты.|Координаттарды жіберу мүмкін болмады.',
  newOrder:'Поступил новый заказ.|Жаңа тапсырыс түсті.',
  waiting:'Обновляем данные…|Деректер жаңартылуда…', refresh:'Обновить|Жаңарту', close:'Закрыть|Жабу', details:'Подробнее|Толығырақ',
  saved:'Сохранено.|Сақталды.', removed:'Блюдо удалено.|Тағам жойылды.', updated:'Заказ обновлён.|Тапсырыс жаңартылды.',
  ifGps:'Геолокация доступна после получения заказа. Для демо выберите адрес на карте при оформлении.|Геолокация тапсырыс алынған соң қолжетімді. Демо үшін тапсырысты рәсімдегенде картадан мекенжайды таңдаңыз.',
  demoMissing:'Для демо нужны координаты ресторана и адреса доставки.|Демо үшін мейрамхана мен жеткізу мекенжайының координаттары қажет.',
  pickupAddress:'Адрес ресторана|Мейрамхана мекенжайы',
  address:'Адрес доставки|Жеткізу мекенжайы', phone:'Телефон клиента|Клиент телефоны', composition:'Состав заказа|Тапсырыс құрамы',
  availableOrders:'Доступные доставки|Қолжетімді жеткізілімдер', current:'В работе|Жұмыста', noAvailable:'Новых доставок нет.|Жаңа жеткізілім жоқ.',
  noCurrent:'У вас нет активных доставок.|Белсенді жеткізіліміңіз жоқ.', loadError:'Не удалось загрузить данные.|Деректер жүктелмеді.',
};
const label = (key,lang) => (dictionary[key] || key).split('|')[lang==='kk' && dictionary[key] ? 1 : 0];
const field = (obj, key, lang) => (lang==='kk' && obj?.[key+'_kk']) || obj?.[key] || '';
const money = (value,lang) => `${new Intl.NumberFormat(lang==='kk'?'kk-KZ':'ru-KZ').format(Number(value)||0)} ₸`;
const date = (value,lang,short=false) => {
  const parsed = new Date(value);
  return value && Number.isFinite(+parsed) ? new Intl.DateTimeFormat(lang==='kk'?'kk-KZ':'ru-RU',short ? {month:'short',day:'numeric',timeZone:'Asia/Almaty'} : {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Almaty'}).format(parsed) : '';
};
const blank = {name:'',name_kk:'',category:'',category_kk:'',description:'',description_kk:'',price:'',image_url:'',available:true};
const active = ['picked_up','delivering'];
const closed = ['delivered','cancelled'];
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));

function Badge({status,lang}) {
  return <span className={`fx-status fx-status--${status}`}>{label(status,lang)}</span>;
}
function Sales({sales,lang,t}) {
  if (!sales?.some(row => Number(row.total) > 0)) return <p className="fx-subtle">{t('none')}</p>;
  const max = Math.max(...sales.map(row => Number(row.total)||0),1);
  return <div className="fx-chart" role="list">{sales.slice(-14).map((row,i)=>
    <div key={row.date||i} className="fx-chart-cell" role="listitem" title={`${date(row.date,lang,true)}: ${money(row.total,lang)}`}>
      <span className="fx-chart-num">{money(row.total,lang)}</span><div className="fx-chart-track"><i style={{height:`${Math.max(2,100*(Number(row.total)||0)/max)}%`}}/></div><span>{date(row.date,lang,true)}</span>
    </div>)}</div>;
}
function OrderList({rows,selected,onSelect,lang,t,empty='emptyOrders'}) {
  return rows.length ? <ul className="fx-order-list">{rows.map(row =>
    <li key={row.id}><button className={String(selected)===String(row.id)?'fx-order selected':'fx-order'} type="button" onClick={()=>onSelect(row.id)}>
      <div><b>{t('order')} #{row.id}</b><span className="fx-subtle">{field(row,'restaurant_name',lang) || date(row.created_at,lang)}</span></div>
      <div><Badge status={row.status} lang={lang}/><b>{money(row.total,lang)}</b></div>
    </button></li>)}</ul> : <p className="fx-subtle">{t(empty)}</p>;
}

export default function Operations({user,token,lang='ru',socket}) {
  const admin = user?.role==='admin';
  const t = key => label(key,lang);
  const [tab,setTab]=useState('orders'), [rows,setRows]=useState([]), [stats,setStats]=useState({}), [menu,setMenu]=useState([]);
  const [selected,setSelected]=useState(null), [order,setOrder]=useState(null), [restaurant,setRestaurant]=useState(null);
  const [busy,setBusy]=useState(false), [loading,setLoading]=useState(true), [error,setError]=useState(''), [notice,setNotice]=useState('');
  const [form,setForm]=useState(null), [newPhoto,setPhoto]=useState(null), [mode,setMode]=useState(null);
  const formRef=useRef(null), run=useRef(null), selectedRef=useRef(null), requestNo=useRef(0), detailNo=useRef(0), watch=useRef(null);
  const request=(path,options={})=>api(path,{token,...options});
  function stop() {
    if (watch.current!==null) navigator.geolocation?.clearWatch(watch.current);
    watch.current=null;
    run.current=null;
    setMode(null);
  }
  const refresh=async()=>{
    const num=++requestNo.current;
    try {
      const [newRows,newStats,newMenu]=await Promise.all([request('/api/orders'),request('/api/dashboard'),admin ? request('/api/menu') : []]);
      if(num!==requestNo.current)return;
      setRows(Array.isArray(newRows) ? newRows : []); setStats(newStats||{}); setMenu(Array.isArray(newMenu) ? newMenu : []);
    } catch(e) { if(num===requestNo.current)setError(e.message || 'loadError'); }
    finally { if(num===requestNo.current)setLoading(false); }
  };
  const detail=async(id)=>{
    const num=++detailNo.current;
    try{
      const next=await request('/api/orders/'+id);
      if(num!==detailNo.current || String(selectedRef.current)!==String(id))return;
      setOrder(next);
      if(!admin && next.restaurant_id) {
        const point=next.restaurant || (next.restaurant_lat!=null && next.restaurant_lng!=null ? {lat:next.restaurant_lat,lng:next.restaurant_lng} : await request('/api/restaurants/'+next.restaurant_id));
        if(num===detailNo.current && String(selectedRef.current)===String(id))setRestaurant(point);
      }
    } catch(e) { if(num===detailNo.current)setError(e.message || 'loadError'); }
  };
  function select(id) {
    stop();
    selectedRef.current=id;
    setSelected(id); setOrder(null);setRestaurant(null);setError('');
    if(id!==null)detail(id);
  }
  useEffect(()=>{
    setTab('orders');setRows([]);setMenu([]);setLoading(true); select(null); refresh();
    return ()=>{requestNo.current++;detailNo.current++;stop();};
  },[token,user?.id,admin]);
  useEffect(()=>{
    if(!socket)return;
    const onOrder=({id,status}={})=>{if(admin && status==='pending')setNotice('newOrder');refresh(); if(selectedRef.current!=null && (!id || String(id)===String(selectedRef.current)))detail(selectedRef.current);};
    const onLocation=({order_id,lat,lng}={})=>{
      if(String(selectedRef.current)===String(order_id))setOrder(previous=>previous && {...previous,delivery:{...previous.delivery,lat,lng}});
    };
    const onReconnect=()=>onOrder();
    socket.on('order:update',onOrder);socket.on('delivery:location',onLocation);socket.on('connect',onReconnect);
    return()=>{socket.off('order:update',onOrder);socket.off('delivery:location',onLocation);socket.off('connect',onReconnect);};
  },[socket,token,admin]);
  useEffect(()=>{
    if(!socket || selected==null)return;
    const join=()=>socket.emit('order:join',{id:selected});
    join();socket.on('connect',join);
    return()=>socket.off('connect',join);
  },[socket,selected]);
  useEffect(()=>{if(order && !active.includes(order.status) && run.current)stop();},[order?.status]);
  useEffect(()=>{if(notice){const timeout=setTimeout(()=>setNotice(''),4200);return()=>clearTimeout(timeout);}},[notice]);
  async function action(path, options, message='updated') {
    setBusy(true);setError('');
    try {
      const result=await request(path,options);
      setNotice(message);
      await refresh();
      if(selectedRef.current!=null)await detail(selectedRef.current);
      return result ?? true;
    } catch(e){setError(e.message);return null;}
    finally{setBusy(false);}
  }
  const status = value=>{
    if(value==='cancelled' && !window.confirm(t('rejectAsk')))return;
    return action(`/api/orders/${order.id}/status`,{method:'PATCH',body:{status:value}});
  };
  async function sendPoint(id,point,tag) {
    if(run.current!==tag)return;
    const body={order_id:id,lat:point[0],lng:point[1]};
    let response;
    if(socket?.connected){
      response=await new Promise((resolve,reject)=>socket.timeout(6000).emit('delivery:location',body,(err,result)=>{
        if(err || !result?.ok) reject(new Error('locationError'));
        else resolve(result);
      }));
    } else {
      response=await request(`/api/orders/${id}/location`,{method:'POST',body});
    }
    if(run.current===tag && String(selectedRef.current)===String(id))setOrder(previous=>previous && {...previous,delivery:{...previous.delivery,lat:point[0],lng:point[1]}});
    return response;
  }
  function startGps() {
    stop();setError('');
    if(!window.isSecureContext || !navigator.geolocation){setError('geoUnavailable');return;}
    const id=order.id, tag={};run.current=tag;setMode('live');
    let next=0, sending=false;
    watch.current=navigator.geolocation.watchPosition(async ({coords})=>{
      if(run.current!==tag || sending || Date.now()<next)return;
      sending=true;next=Date.now()+3500;
      try{await sendPoint(id,[coords.latitude,coords.longitude],tag);}
      catch(e){if(run.current===tag){stop();setError(e.message);}}
      finally{sending=false;}
    },()=>{if(run.current===tag){stop();setError('geoUnavailable');}}, {enableHighAccuracy:true,maximumAge:2500,timeout:15000});
  }
  async function startDemo() {
    stop();setError('');
    const a=getPoint(restaurant), b=getPoint(order);
    if(!a||!b){setError('demoMissing');return;}
    const id=order.id, tag={};run.current=tag;setMode('demo');
    try{
      for(let i=0;i<=24 && run.current===tag;i++){
        const f=i/24;
        await sendPoint(id,[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f],tag);
        if(i<24)await pause(1300);
      }
    }catch(e){if(run.current===tag)setError(e.message);}
    finally{if(run.current===tag)stop();}
  }
  function edit(dish) {
    const result={...blank};
    Object.keys(blank).forEach(key=>{if(dish?.[key]!=null)result[key]=dish[key];});
    setPhoto(null);setForm({...result,id:dish?.id});setError('');
  }
  const openedForm = form ? (form.id ?? 'new') : null;
  useEffect(() => {
    if (openedForm!==null) formRef.current?.querySelector('input:not([type=file])')?.focus();
  },[openedForm]);
  async function saveDish(e) {
    e.preventDefault();setBusy(true);setError('');
    try {
      const {id,...data}=form;
      if(newPhoto){
        const payload=new FormData();payload.append('photo',newPhoto);
        const uploaded=await request('/api/upload',{method:'POST',body:payload});data.image_url=uploaded.image_url;
      }
      await request(id?'/api/menu/'+id:'/api/menu',{method:id?'PATCH':'POST',body:{...data,price:Number(data.price)}});
      setForm(null);setPhoto(null);setNotice('saved');await refresh();
    } catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  const show = name => { if(tab!==name)select(null); setTab(name); setForm(null); };
  const available=rows.filter(row=>row.status==='ready' && !(row.courier_id || row.delivery?.courier_id));
  const underway=rows.filter(row=>!closed.includes(row.status) && !available.includes(row));
  const history=rows.filter(row=>closed.includes(row.status));
  const assigned=order && (order.courier_id ?? order.delivery?.courier_id);
  const activeMap=!admin && order && (assigned || active.includes(order.status));
  const actions=order && (admin ? (
    order.status==='pending' ? [['accept','accepted'],['reject','cancelled']] : order.status==='accepted' ? [['preparingAction','preparing'],['reject','cancelled']] : order.status==='preparing' ? [['readyAction','ready'],['reject','cancelled']] : []
  ) : (
    order.status==='ready' ? [[assigned?'pickup':'claim',assigned?'picked_up':'claim']] : order.status==='picked_up' ? [['travel','delivering']] : order.status==='delivering' ? [['done','delivered']] : []
  ));
  return <section className="fx-operations">
    <header className="fx-ops-hero">
      <div className="fx-ops-icon">{admin?<Store aria-hidden/>:<Bike aria-hidden/>}</div>
      <div><h1>{t(admin?'admin':'courier')}</h1><p>{t(admin?'adminIntro':'courierIntro')}</p></div>
      <button type="button" className="fx-btn fx-btn--plain fx-refresh" onClick={()=>{setError('');refresh();if(selectedRef.current!=null)detail(selectedRef.current);}}><RefreshCw size={17}/>{t('refresh')}</button>
    </header>
    <nav className="fx-ops-tabs" aria-label={t(admin?'admin':'courier')}>
      {(admin?[['orders',ClipboardList],['menu',Store],['stats',Wallet]]:[['orders',ClipboardList],['history',Clock3],['stats',Wallet]]).map(([name,Icon])=>
        <button type="button" key={name} aria-pressed={tab===name} onClick={()=>show(name)}><Icon size={17}/>{t(name)}</button>)}
    </nav>
    {error && <p className="fx-alert fx-alert--error" role="alert">{t(error)}</p>}
    {notice && <p className="fx-alert" role="status">{t(notice)}</p>}
    {loading ? <p className="fx-subtle" role="status">{t('waiting')}</p> : <>
      {(tab==='orders'||tab==='history') && <div className="fx-ops-grid">
        <div className="fx-ops-card">
          {!admin && tab==='orders' ? <>
            <h2>{t('availableOrders')}</h2><OrderList rows={available} selected={selected} onSelect={select} t={t} lang={lang} empty="noAvailable"/>
            <h2 className="fx-ops-segment">{t('current')}</h2><OrderList rows={underway} selected={selected} onSelect={select} t={t} lang={lang} empty="noCurrent"/>
          </> : <><h2>{t(tab)}</h2><OrderList rows={tab==='history'?history:rows} selected={selected} onSelect={select} t={t} lang={lang}/></>}
        </div>
        <div className="fx-ops-card">
          {order ? <>
            <div className="fx-ops-card-head"><div><h2>{t('order')} #{order.id}</h2><Badge status={order.status} lang={lang}/></div><button aria-label={t('close')} className="fx-icon-button" type="button" onClick={()=>select(null)}><X size={19}/></button></div>
            <div className="fx-info">{!admin && order.restaurant_address && <p><Store size={16}/><span><small>{t('pickupAddress')}</small>{order.restaurant_address}</span></p>}{order.address && <p><MapPin size={16}/><span><small>{t('address')}</small>{order.address}</span></p>}{order.phone && <p><span><small>{t('phone')}</small>{order.phone}</span></p>}</div>
            {order.items?.length>0 && <><h3>{t('composition')}</h3><ul className="fx-items">{order.items.map((item,i)=><li key={item.id||i}><span>{field(item,'name',lang)} × {item.quantity}</span><b>{money(item.price*item.quantity,lang)}</b></li>)}</ul></>}
            <strong className="fx-order-total">{money(order.total,lang)}</strong>
            {actions?.length>0 && <div className="fx-actions">{actions.map(([name,value])=><button key={value} type="button" className={value==='cancelled'?'fx-btn fx-btn--plain':'fx-btn'} disabled={busy} onClick={()=>value==='claim'?action(`/api/orders/${order.id}/claim`,{method:'POST'}):status(value)}>{t(name)}</button>)}</div>}
            {activeMap && <div className="fx-ops-map">
              <TrackingMap restaurant={restaurant} destination={order} courier={order.delivery} lang={lang}/>
              {active.includes(order.status) ? <>
                <div className="fx-actions">{mode ? <button type="button" className="fx-btn fx-btn--plain" onClick={stop}>{t('stop')}</button>:<><button type="button" className="fx-btn" onClick={startGps}>{t('live')}</button><button type="button" className="fx-btn fx-btn--plain" onClick={startDemo}>{t('simulate')}</button></>}</div>
                {mode && <p className="fx-subtle" role="status">{t(mode==='demo'?'demoOn':'liveOn')}</p>}
              </> : !closed.includes(order.status) && <p className="fx-subtle">{t('ifGps')}</p>}
            </div>}
          </> : <div className="fx-placeholder"><PackageCheck size={43}/><p>{selected?t('waiting'):t('details')}</p></div>}
        </div>
      </div>}
      {tab==='menu' && admin && <div className="fx-ops-card">
        <div className="fx-ops-card-head"><h2>{t('menu')}</h2><button type="button" className="fx-btn" onClick={()=>edit(null)}><Plus size={17}/>{t('newDish')}</button></div>
        {form && <form ref={formRef} className="fx-menu-form" onSubmit={saveDish}>
          <div className="fx-ops-card-head"><h3>{t(form.id?'editDish':'newDish')}</h3><button aria-label={t('close')} className="fx-icon-button" type="button" onClick={()=>setForm(null)}><X size={18}/></button></div>
          <div className="fx-form-grid">
            {['name','name_kk','category','category_kk','description','description_kk','price','image_url'].map(key=>
              <label key={key}>{t(key)}{key.startsWith('description') ? <textarea maxLength={1000} rows={2} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/> : <input required={['name','category','price'].includes(key)} type={key==='price'?'number':'text'} min={key==='price'?1:undefined} inputMode={key==='price'?'numeric':undefined} maxLength={key==='image_url'?500:100} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/>}</label>)}
            <label className="fx-upload"><span><ImagePlus size={17}/>{t('upload')}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setPhoto(e.target.files?.[0]||null)}/></label>
            <label className="fx-checkbox"><input type="checkbox" checked={form.available} onChange={e=>setForm({...form,available:e.target.checked})}/>{t('available')}</label>
          </div>
          <div className="fx-actions"><button className="fx-btn" disabled={busy}>{t('save')}</button><button type="button" className="fx-btn fx-btn--plain" onClick={()=>setForm(null)}>{t('cancel')}</button></div>
        </form>}
        {menu.length ? <ul className="fx-menu-list">{menu.map(dish=><li key={dish.id}>
          {dish.image_url ? <img src={dish.image_url} alt="" loading="lazy"/>:<div className="fx-image-placeholder"><ImagePlus size={22}/></div>}
          <div><b>{field(dish,'name',lang)}</b><p className="fx-subtle">{field(dish,'category',lang)} · {t(dish.available?'available':'unavailable')}</p><b>{money(dish.price,lang)}</b></div>
          <div className="fx-actions"><button type="button" className="fx-btn fx-btn--plain" onClick={()=>edit(dish)}>{t('edit')}</button><button type="button" className="fx-btn fx-btn--plain" disabled={busy} onClick={()=>window.confirm(t('removeAsk'))&&action('/api/menu/'+dish.id,{method:'DELETE'},'removed')}>{t('remove')}</button></div>
        </li>)}</ul>:<p className="fx-subtle">{t('emptyMenu')}</p>}
      </div>}
      {tab==='stats' && <div className="fx-stats">
        <div className="fx-stats-top">
          <div className="fx-ops-card"><ClipboardList size={22}/><p>{t('orders')}</p><strong>{typeof stats.orders==='number'?stats.orders:rows.filter(row=>admin || !available.includes(row)).length}</strong></div>
          <div className="fx-ops-card"><Wallet size={22}/><p>{t(admin?'revenue':'earnings')}</p><strong>{money(admin?stats.revenue:(stats.earnings??stats.revenue),lang)}</strong></div>
        </div>
        <div className="fx-ops-card"><h2>{t(admin?'sales':'rides')}</h2><Sales sales={stats.sales} lang={lang} t={t}/></div>
        {admin && <div className="fx-ops-card"><h2>{t('reviews')}</h2>{Array.isArray(stats.reviews)&&stats.reviews.length ? <ul className="fx-reviews">{stats.reviews.map((review,i)=><li key={review.id||i}><b><Star size={16} fill="currentColor"/>{review.rating} / 5</b><p>{review.comment}</p><small>{review.author_name||review.user_name||review.client_name||review.author||date(review.created_at,lang)}</small></li>)}</ul>:<p className="fx-subtle">{t('none')}</p>}</div>}
      </div>}
    </>}
  </section>;
}
