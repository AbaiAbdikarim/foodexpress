export const statuses=['pending','accepted','preparing','ready','picked_up','delivering','delivered','cancelled'];
const transitions={
 admin:{pending:['accepted','cancelled'],accepted:['preparing','cancelled'],preparing:['ready','cancelled']},
 courier:{ready:['picked_up'],picked_up:['delivering'],delivering:['delivered']},
 client:{pending:['cancelled']}
};
export function canAdvance(role, from, to) {
 return (transitions[role]?.[from] || []).includes(to);
}
export function priceOrder(items, fee, promo) {
 const subtotal=items.reduce((sum,i)=>sum+i.price*i.quantity,0);
 const discount=promo ? Math.floor(subtotal*promo.percent/100) : 0;
 return {subtotal,discount,delivery_fee:fee,total:subtotal-discount+fee};
}
export function imageExtension(buf) {
 if(buf.length<12)return null;
 if(buf[0]===255 && buf[1]===216 && buf[2]===255)return 'jpg';
 if(buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'png';
 if(buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WEBP')return 'webp';
 return null;
}
