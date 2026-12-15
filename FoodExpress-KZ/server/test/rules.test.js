import test from 'node:test';
import assert from 'node:assert/strict';
import { canAdvance,imageExtension,priceOrder } from '../src/rules.js';

test('role-specific status transitions prevent skipping pickup and unauthorized delivery',()=>{
 assert(canAdvance('admin','pending','accepted'));
 assert(canAdvance('admin','accepted','preparing'));
 assert(canAdvance('admin','preparing','ready'));
 assert(canAdvance('courier','ready','picked_up'));
 assert(canAdvance('courier','picked_up','delivering'));
 assert(canAdvance('courier','delivering','delivered'));
 assert(canAdvance('client','pending','cancelled'));
 assert(!canAdvance('admin','ready','delivered'));
 assert(!canAdvance('client','preparing','cancelled'));
 assert(!canAdvance('courier','ready','delivered'));
 assert(!canAdvance('admin','delivered','pending'));
});

test('totals and promo discount are integer KZT',()=>{
 const items=[{price:2999,quantity:2},{price:1200,quantity:1}];
 assert.deepEqual(priceOrder(items,600),{subtotal:7198,discount:0,delivery_fee:600,total:7798});
 assert.deepEqual(priceOrder(items,600,{percent:15}),{subtotal:7198,discount:1079,delivery_fee:600,total:6719});
});

test('upload recognizes raster signatures and excludes HTML and SVG',()=>{
 assert.equal(imageExtension(Buffer.from('89504e470d0a1a0a0000000d','hex')),'png');
 assert.equal(imageExtension(Buffer.from('ffd8ff110000000000000000','hex')),'jpg');
 assert.equal(imageExtension(Buffer.from('RIFF____WEBP')),'webp');
 assert.equal(imageExtension(Buffer.from('<svg width="1" height="1" />')),null);
 assert.equal(imageExtension(Buffer.from('RIFF____WAVE')),null);
});
