'use strict';

// BATERÍA DEL ALMACÉN Y EL HISTORIAL PROPIO — Ofertas Verificadas
// Simula el paso de los días con fechas inyectadas (fabricadas): prueba
// que el historial se acumula por día, que el veredicto pasa de
// SIN_HISTORIAL a un veredicto real al cumplir 7 días, y que la alerta
// dispara contra el historial guardado. Precios fabricados de prueba.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore, loadStoreFromFile } = require('../src/store');
const { validateListing } = require('../src/adapter');
const { evaluate, rankListings } = require('../src/verdict');
const { createAlert, checkAlerts } = require('../src/alerts');
const { extractKey } = require('../src/matching');

function listingAt(price) {
  return validateListing({
    store: 'Mercado Libre',
    title: 'Freidora de aire Ninja AF101 5 litros',
    brand: 'Ninja', model: 'AF101',
    price, shipping: 0,
    url: 'https://articulo.mercadolibre.com.mx/MLM-1-_JM',
    seller: { name: 'Ninja México', reputation: 95, official: true },
    deliveryDays: 3, returnsDays: 30,
  });
}

function day(base, n) {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
}

const BASE = new Date('2026-11-01T12:00:00Z');
const tests = [
  ['día 0: con 1 día de historial el veredicto es SIN_HISTORIAL', () => {
    const s = createStore();
    const l = listingAt(1558);
    s.recordListings([l], day(BASE, 0));
    const ev = evaluate(l, s.historyFor(l, day(BASE, 0)));
    assert.strictEqual(ev.verdict, 'SIN_HISTORIAL');
  }],
  ['observar dos veces el mismo día no duplica la observación', () => {
    const s = createStore();
    const l = listingAt(1558);
    s.recordListings([l], day(BASE, 0));
    s.recordListings([listingAt(1500)], day(BASE, 0));
    const hist = s.historyFor(l, day(BASE, 0));
    assert.strictEqual(hist.length, 1);
    assert.strictEqual(hist[0].total, 1500); // queda el más reciente del día
  }],
  ['a los 7 días con caída real del 19.8% el veredicto es COMPRA_AHORA', () => {
    const s = createStore();
    for (let d = 0; d <= 6; d++) s.recordListings([listingAt(1558)], day(BASE, d));
    const caida = listingAt(1250);
    s.recordListings([caida], day(BASE, 7));
    const ev = evaluate(caida, s.historyFor(caida, day(BASE, 7)));
    assert.strictEqual(ev.verdict, 'COMPRA_AHORA');
    assert.strictEqual(ev.median30, 1558);
    assert.strictEqual(ev.realDiscountPct, 19.77);
  }],
  ['sin caída (mismo precio) a los 7 días el veredicto es ESPERA', () => {
    const s = createStore();
    for (let d = 0; d <= 7; d++) s.recordListings([listingAt(1558)], day(BASE, d));
    const l = listingAt(1558);
    const ev = evaluate(l, s.historyFor(l, day(BASE, 7)));
    assert.strictEqual(ev.verdict, 'ESPERA');
  }],
  ['la alerta dispara contra el precio ya guardado en el historial', () => {
    const s = createStore();
    for (let d = 0; d <= 6; d++) s.recordListings([listingAt(1558)], day(BASE, d));
    const caida = listingAt(1250);
    s.recordListings([caida], day(BASE, 7));
    const alert = createAlert({ productKey: extractKey(caida), targetTotal: 1300 });
    const fired = checkAlerts([alert], [caida]);
    assert.strictEqual(fired.length, 1);
    assert.strictEqual(fired[0].total, 1250);
    assert.strictEqual(fired[0].status, 'LISTA_PARA_ENVIAR');
  }],
  ['el historial sobrevive a guardar y recargar desde archivo', () => {
    const s = createStore();
    for (let d = 0; d <= 6; d++) s.recordListings([listingAt(1558)], day(BASE, d));
    const file = path.join(os.tmpdir(), 'ofertas-store-prueba.json');
    s.saveToFile(file);
    const s2 = loadStoreFromFile(file);
    const l = listingAt(1558);
    assert.strictEqual(s2.historyFor(l, day(BASE, 6)).length, 7);
    fs.unlinkSync(file);
  }],
  ['rankListings consume los historiales por producto del almacén', () => {
    const s = createStore();
    for (let d = 0; d <= 6; d++) s.recordListings([listingAt(1558)], day(BASE, d));
    const caida = listingAt(1250);
    s.recordListings([caida], day(BASE, 7));
    const ranked = rankListings([caida], s.historiesByProductKey(day(BASE, 7)));
    assert.strictEqual(ranked.best.verdict, 'COMPRA_AHORA');
  }],
];

let pass = 0;
for (const [name, fn] of tests) {
  try { fn(); pass++; console.log('PASS  ' + name); }
  catch (e) { console.log('FAIL  ' + name + ' -> ' + e.message); process.exitCode = 1; }
}
console.log('\nBatería almacén/historial: ' + pass + '/' + tests.length + ' PASS');
