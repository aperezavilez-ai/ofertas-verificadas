'use strict';

// BATERÍA DEL CAZADOR UNIVERSAL — Ofertas Verificadas
// DATOS FABRICADOS, declarados: fuentes falsas con respuestas
// inventadas. Prueba la orquestación (fuentes + historial + veredicto
// + ofertas del día), no el mercado real.

const assert = require('assert');
const { createStore } = require('../src/store');
const { validateListing } = require('../src/adapter');
const { runSweep, webSource } = require('../src/hunter');

function listing(store, price, extra) {
  return validateListing(Object.assign({
    store,
    title: 'Freidora de aire Ninja AF101 5 litros',
    brand: 'Ninja', model: 'AF101',
    price, shipping: 0,
    url: 'https://ejemplo.invalid/' + store,
    seller: { name: 'Tienda ' + store, reputation: 95, official: true },
    deliveryDays: 3, returnsDays: 30,
  }, extra || {}));
}

function day(base, n) { const d = new Date(base); d.setUTCDate(d.getUTCDate() + n); return d; }
const BASE = new Date('2026-11-01T12:00:00Z');

function storeWithHistory() {
  // 7 días de historial a 1558 en Mercado Libre para la freidora.
  const s = createStore();
  for (let d = 0; d <= 6; d++) s.recordListings([listing('Mercado Libre', 1558)], day(BASE, d));
  return s;
}

const tests = [
  ['la ronda junta fuentes, guarda historial y publica solo COMPRA_AHORA', async () => {
    const s = storeWithHistory();
    const sources = [
      { name: 'Mercado Libre', search: async () => [listing('Mercado Libre', 1250)] },  // caída real
      { name: 'Amazon México', search: async () => [listing('Amazon México', 1499)] },
    ];
    const r = await runSweep({ sources, queries: ['freidora de aire'], store: s, now: day(BASE, 7) });
    assert.strictEqual(r.ofertasDelDia.length, 1);
    assert.strictEqual(r.ofertasDelDia[0].best.verdict, 'COMPRA_AHORA');
    assert.strictEqual(r.ofertasDelDia[0].best.total, 1250);
    assert.strictEqual(r.fuentes.every((f) => f.estado === 'OK'), true);
  }],
  ['sin caída real no se publica nada: la portada no se rellena', async () => {
    const s = storeWithHistory();
    const sources = [{ name: 'Mercado Libre', search: async () => [listing('Mercado Libre', 1558)] }];
    const r = await runSweep({ sources, queries: ['freidora'], store: s, now: day(BASE, 7) });
    assert.strictEqual(r.ofertasDelDia.length, 0);
  }],
  ['una fuente sin credenciales se declara y la ronda sigue con las demás', async () => {
    const s = storeWithHistory();
    const rota = { name: 'AliExpress', search: async () => { const e = new Error('SIN_CREDENCIALES'); e.code = 'SIN_CREDENCIALES'; throw e; } };
    const buena = { name: 'Mercado Libre', search: async () => [listing('Mercado Libre', 1250)] };
    const r = await runSweep({ sources: [rota, buena], queries: ['freidora'], store: s, now: day(BASE, 7) });
    assert.strictEqual(r.fuentes[0].estado, 'SIN_CREDENCIALES');
    assert.strictEqual(r.fuentes[1].estado, 'OK');
    assert.strictEqual(r.ofertasDelDia.length, 1);
  }],
  ['los links sueltos de usuarios (extraListings) entran a la misma ronda', async () => {
    const s = storeWithHistory();
    const pegado = listing('facebook.com', 1199, { url: 'https://www.facebook.com/marketplace/item/123' });
    const r = await runSweep({ sources: [], queries: [], store: s, extraListings: [pegado], now: day(BASE, 7) });
    assert.strictEqual(r.observados, 1);
    assert.strictEqual(r.ofertasDelDia.length, 1);
    assert.strictEqual(r.ofertasDelDia[0].best.total, 1199);
  }],
  ['webSource envuelve el lector público como fuente del cazador', async () => {
    const fakeReader = async (url) => listing('tiendafalsa.mx', 1250, { url });
    const src = webSource(fakeReader, { 'freidora de aire': ['https://tiendafalsa.mx/p/1'] });
    assert.strictEqual(src.name, 'Web pública');
    const s = storeWithHistory();
    const r = await runSweep({ sources: [src], queries: ['freidora de aire'], store: s, now: day(BASE, 7) });
    assert.strictEqual(r.ofertasDelDia.length, 1);
  }],
];

(async () => {
  let pass = 0;
  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('PASS  ' + name); }
    catch (e) { console.log('FAIL  ' + name + ' -> ' + e.message); process.exitCode = 1; }
  }
  console.log('\nBatería Cazador Universal: ' + pass + '/' + tests.length + ' PASS');
})();
