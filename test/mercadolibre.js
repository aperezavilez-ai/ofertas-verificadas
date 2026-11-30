'use strict';

// BATERÍA DEL ADAPTADOR DE MERCADO LIBRE — Ofertas Verificadas
// DATOS FABRICADOS, declarados: las respuestas de la API aquí son
// inventadas con la FORMA REAL de la API de Mercado Libre (mismos
// nombres de campo) para probar el mapeo sin token. NO son productos
// ni precios reales de ninguna tienda. La conexión viva se prueba
// cuando exista el access token de la app autorizada.

const assert = require('assert');
const ml = require('../src/mercadolibre');
const { evaluate } = require('../src/verdict');

// Respuesta fabricada con la forma de /sites/MLM/search
const ITEM = {
  id: 'MLM1234567890',
  title: 'Freidora De Aire Ninja Af101 5 Litros',
  price: 1250,
  original_price: 2499,
  currency_id: 'MXN',
  permalink: 'https://articulo.mercadolibre.com.mx/MLM-1234567890-freidora-_JM',
  available_quantity: 8,
  official_store_id: 1234,
  shipping: { free_shipping: true },
  seller: { id: 555, nickname: 'NINJA MEXICO' },
  attributes: [
    { id: 'BRAND', value_name: 'Ninja' },
    { id: 'MODEL', value_name: 'AF101' },
  ],
};

const SELLER_GREEN = { seller_reputation: { level_id: '5_green' } };

const tests = [
  ['mapea un resultado de la API al formato interno', () => {
    const l = ml.mapSearchItem(ITEM, SELLER_GREEN);
    assert.strictEqual(l.store, 'Mercado Libre');
    assert.strictEqual(l.price, 1250);
    assert.strictEqual(l.brand, 'Ninja');
    assert.strictEqual(l.model, 'AF101');
    assert.strictEqual(l.seller.name, 'NINJA MEXICO');
    assert.strictEqual(l.seller.official, true);
    assert.strictEqual(l.shipping, 0);
  }],
  ['la URL sale firmada con la etiqueta de afiliado de Luis', () => {
    const l = ml.mapSearchItem(ITEM, SELLER_GREEN);
    assert.ok(l.url.indexOf('matt_tool=98446603') !== -1);
    assert.ok(l.url.indexOf('matt_word=banuelosromina20230122234530') !== -1);
  }],
  ['el descuento anunciado se calcula del precio tachado de la API', () => {
    const l = ml.mapSearchItem(ITEM, SELLER_GREEN);
    assert.strictEqual(l.claimedDiscountPct, 50); // anuncia 50%: eso NO es el veredicto
  }],
  ['la reputación se traduce del nivel del vendedor (5_green = 95)', () => {
    const l = ml.mapSearchItem(ITEM, SELLER_GREEN);
    assert.strictEqual(l.seller.reputation, 95);
    const sinInfo = ml.mapSearchItem(ITEM, null);
    assert.strictEqual(sinInfo.seller.reputation, null); // ausente = null, no inventado
  }],
  ['sin token, la búsqueda se niega con SIN_TOKEN declarado', async () => {
    await ml.searchListings('freidora').then(
      () => { throw new Error('debió rechazar sin token'); },
      (e) => { assert.strictEqual(e.code, 'SIN_TOKEN'); }
    );
  }],
  ['con token (fetch inyectado), busca y mapea la respuesta', async () => {
    const fakeFetch = async (url, opts) => {
      assert.ok(url.indexOf('/sites/MLM/search') !== -1);
      assert.strictEqual(opts.headers.Authorization, 'Bearer TOKEN_DE_PRUEBA');
      return { ok: true, status: 200, json: async () => ({ results: [ITEM], paging: { total: 1 } }) };
    };
    const out = await ml.searchListings('freidora de aire', { accessToken: 'TOKEN_DE_PRUEBA', fetchImpl: fakeFetch });
    assert.strictEqual(out.listings.length, 1);
    assert.strictEqual(out.listings[0].price, 1250);
  }],
  ['extrae el id de publicación de un link pegado', () => {
    assert.strictEqual(ml.itemIdFromUrl('https://articulo.mercadolibre.com.mx/MLM-1234567890-freidora-_JM'), 'MLM1234567890');
    assert.strictEqual(ml.itemIdFromUrl('https://www.mercadolibre.com.mx/otra-cosa'), null);
  }],
  ['un dato real recién observado entra al veredicto como SIN_HISTORIAL (honesto)', () => {
    const l = ml.mapSearchItem(ITEM, SELLER_GREEN);
    const ev = evaluate(l, []);
    assert.strictEqual(ev.verdict, 'SIN_HISTORIAL');
  }],
];

(async () => {
  let pass = 0;
  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('PASS  ' + name); }
    catch (e) { console.log('FAIL  ' + name + ' -> ' + e.message); process.exitCode = 1; }
  }
  console.log('\nBatería Mercado Libre: ' + pass + '/' + tests.length + ' PASS');
})();
