import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './operations.css';

export function getPoint(value) {
  const lat = Array.isArray(value) ? value[0] : value?.lat;
  const lng = Array.isArray(value) ? value[1] : (value?.lng ?? value?.lon);
  if (lat == null || lng == null || lat === '' || lng === '') return null;
  const a = Number(lat), b = Number(lng);
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null;
}

const center = [43.2389, 76.8897];
const dot = kind => L.divIcon({ className: 'fx-map-icon', html: `<span class="fx-map-pin fx-map-pin--${kind}"></span>`, iconSize: [24,24], iconAnchor: [12,12] });

export default function TrackingMap({ restaurant, destination, courier, lang='ru', onSelect }) {
  const ref = useRef(null), map = useRef(null), layers = useRef(null), click = useRef(onSelect);
  click.current = onSelect;
  const [offline, setOffline] = useState(false);
  const kk = lang === 'kk';
  const a = getPoint(restaurant), b = getPoint(destination), c = getPoint(courier);
  const routeKey = JSON.stringify([a,b]), gpsKey = JSON.stringify(c);
  const labels = useMemo(() => kk
    ? { restaurant:'Мейрамхана', destination:'Жеткізу мекенжайы', courier:'Курьер', path:'Сызбалық бағыт • навигация емес', offline:'Карта фоны жүктелмеді. Нүктелер әлі де көрінеді.', recenter:'Бағытты көрсету', select:'Картадан мекенжайды таңдаңыз' }
    : { restaurant:'Ресторан', destination:'Адрес доставки', courier:'Курьер', path:'Схема маршрута • не для навигации', offline:'Фон карты не загрузился. Метки остаются видимыми.', recenter:'Показать маршрут', select:'Выберите адрес на карте' }, [kk]);
  const fit = () => {
    if (!map.current) return;
    const points = [a,b,c].filter(Boolean);
    if (points.length > 1) map.current.fitBounds(L.latLngBounds(points), { padding:[32,32], maxZoom:15, animate:false });
    else map.current.setView(points[0] ?? center, points[0] ? 14 : 12, { animate:false });
  };

  useEffect(() => {
    const instance = L.map(ref.current, { scrollWheelZoom:false }).setView(center,12);
    map.current = instance;
    layers.current = L.layerGroup().addTo(instance);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom:19,
    }).on('tileerror', () => setOffline(true)).on('tileload', () => setOffline(false)).addTo(instance);
    instance.on('click', e => click.current?.({lat:e.latlng.lat,lng:e.latlng.lng}));
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => instance.invalidateSize()) : null;
    resize?.observe(ref.current);
    return () => { resize?.disconnect(); instance.remove(); map.current = null; layers.current = null; };
  }, []);
  useEffect(() => {
    const group = layers.current;
    if (!group) return;
    group.clearLayers();
    if (a && b) L.polyline([a,b], { color:'#e76036', weight:4, opacity:.85, dashArray:'6 8' }).addTo(group);
    [[a,'restaurant'],[b,'destination'],[c,'courier']].forEach(([point,kind]) => {
      if (point) L.marker(point, {icon:dot(kind), alt:labels[kind], title:labels[kind], zIndexOffset:kind==='courier'?500:0}).bindTooltip(labels[kind]).addTo(group);
    });
  }, [routeKey,gpsKey,labels]);
  useEffect(fit, [routeKey,Boolean(c)]);

  return <div className="fx-map-wrap">
    <div className="fx-map" ref={ref} aria-label={onSelect ? labels.select : labels.path}/>
    <div className="fx-map-legends">
      {[[a,'restaurant'],[b,'destination'],[c,'courier']].map(([point, kind]) => point && <span key={kind}><i className={'fx-map-key fx-map-key--'+kind}/>{labels[kind]}</span>)}
      <button type="button" onClick={fit}>{labels.recenter}</button>
    </div>
    <p className="fx-map-caption">{onSelect ? labels.select : labels.path}{offline ? ` · ${labels.offline}` : ''}</p>
  </div>;
}
