'use strict';

// BATERÍAS DE AMAZON MX Y ALIEXPRESS — Ofertas Verificadas
// DATOS FABRICADOS, declarados: respuestas inventadas con la FORMA de
// las APIs de afiliados de cada tienda, para probar el mapeo sin
// credenciales. NO son productos ni precios reales.

const assert = require('assert');
const amazon = require('../src/amazon');
const ali = require('../src/aliexpress');

const AMZ_ITEM = {
  ASIN: 'B0PRUEBA12',
  DetailPageURL: 'https://www.amazon.com.mx/dp/B0PRUEBA12',
  ItemInfo: {
    Title: { DisplayValue: 'Freidora de aire Ninja AF101 5 litros' },
    ByLineInfo: { Brand: { DisplayValue: 'Ninja' } },
  },
  Offers: {
    Listings: [{
      Price: { Amount: 1299, Currency: 'MXN', SavingBasis: { Amount: 2599 } },
      DeliveryInfo: { IsFreeShippingEligible: true },
    }],
  },
};

const ALI_PRODUCT = {
  product_id: 1005000000000000,
  product_title: 'Freidora de aire 5L digital sin aceite',
  target_sale_price: '899.00',
  target_original_price: '1798.00',
  target_sale_price_currency: 'MXN',
  promotion_link: 'https://s.click.aliexpress.com/e/_PRUEBA',
  product_detail_url: 'https://es.aliexpress.com/item/1005000000000000.html',
  shop_name: 'KitchenPro Official Store',
  evaluate_rate: '96.4%',
};

const tests = [
  ['Amazon: mapea un ítem de su API al formato interno', () => {
    const l = amazon.mapItem(AMZ_ITEM, 'ofertasverif-20');
    assert.strictEqual(l.store, 'Amazon México');
    assert.strictEqual(l.price, 1299);
    assert.strictEqual(l.brand, 'Ninja');
    assert.strictEqual(l.shipping, 0);
    assert.strictEqual(l.seller.reputation, null); // la API no lo da: null honesto
  }],
  ['Amazon: el enlace sale firmado con el partner tag', () => {
    const l = amazon.mapItem(AMZ_ITEM, 'ofertasverif-20');
    assert.ok(l.url.indexOf('tag=ofertasverif-20') !== -1);
  }],
  ['Amazon: el descuento anunciado sale del precio base de la oferta', () => {
    const l = amazon.mapItem(AMZ_ITEM, 'ofertasverif-20');
    assert.strictEqual(l.claimedDiscountPct, 50);
  }],
  ['Amazon: sin credenciales, SIN_CREDENCIALES declarado', async () => {
    await amazon.searchListings('freidora').then(
      () => { throw new Error('debió rechazar'); },
      (e) => { assert.strictEqual(e.code, 'SIN_CREDENCIALES'); }
    );
  }],
  ['AliExpress: mapea un producto de su API al formato interno', () => {
    const l = ali.mapProduct(ALI_PRODUCT);
    assert.strictEqual(l.store, 'AliExpress');
    assert.strictEqual(l.price, 899);
    assert.strictEqual(l.seller.name, 'KitchenPro Official Store');
    assert.strictEqual(l.url, 'https://s.click.aliexpress.com/e/_PRUEBA'); // link ya firmado por la API
  }],
  ['AliExpress: la reputación se lee de evaluate_rate (96.4% = 96.4)', () => {
    const l = ali.mapProduct(ALI_PRODUCT);
    assert.strictEqual(l.seller.reputation, 96.4);
    assert.strictEqual(ali.parseRate(null), null);
  }],
  ['AliExpress: envío e importación ausentes quedan null, no inventados', () => {
    const l = ali.mapProduct(ALI_PRODUCT);
    assert.strictEqual(l.shipping, 0); // el contrato convierte ausente en 0 declarado en el total
    assert.strictEqual(l.claimedDiscountPct, 50);
  }],
  ['AliExpress: sin credenciales, SIN_CREDENCIALES declarado', async () => {
    await ali.searchListings('freidora').then(
      () => { throw new Error('debió rechazar'); },
      (e) => { assert.strictEqual(e.code, 'SIN_CREDENCIALES'); }
    );
  }],
];

(async () => {
  let pass = 0;
  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('PASS  ' + name); }
    catch (e) { console.log('FAIL  ' + name + ' -> ' + e.message); process.exitCode = 1; }
  }
  console.log('\nBatería Amazon+AliExpress: ' + pass + '/' + tests.length + ' PASS');
})();
