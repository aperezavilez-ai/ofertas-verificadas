'use strict';

// ============================================================================
// BATERÍA DE ALERTAS Y FUENTES — DATOS DE PRUEBA FABRICADOS
// Nada de este archivo es real ni viene de una tienda. Prueba el mecanismo
// de alertas internas y la clasificación de salud de fuentes.
// ============================================================================

const { validateListing } = require('../src/adapter');
const { extractKey } = require('../src/matching');
const { createAlert, checkAlerts } = require('../src/alerts');
const { sourceHealth } = require('../src/sources');

let passed = 0, total = 0;
function check(name, fn) {
  total++;
  try { fn(); passed++; console.log('PASS  ' + name); }
  catch (e) { console.log('FAIL  ' + name + ' -> ' + e.message); }
}
function assert(c, m) { if (!c) throw new Error(m || 'falso'); }
function eq(a, b, m) { if (a !== b) throw new Error((m || '') + ': esperado ' + b + ', obtenido ' + a); }

function listing(extra) {
  return validateListing(Object.assign({
    store: 'tienda-prueba', title: 'Freidora de aire Ninja AF101 5L',
    brand: 'Ninja', model: 'AF101', specs: { capacidad: '5L' },
    price: 1400, shipping: 0, url: 'https://ejemplo.invalid/f',
  }, extra || {}));
}

check('alerta: dispara cuando el total baja al objetivo y el aviso queda LISTA_PARA_ENVIAR', () => {
  const l = listing({ price: 1300 });
  const alert = createAlert({ productKey: extractKey(l), targetTotal: 1350, channel: 'whatsapp' });
  const out = checkAlerts([alert], [l]);
  eq(out.length, 1, 'una alerta disparada');
  eq(out[0].status, 'LISTA_PARA_ENVIAR', 'estado honesto');
  eq(out[0].delivery, 'PENDIENTE_CANAL_EXTERNO', 'canal externo pendiente');
  assert(out[0].message.includes('1,300'), 'el mensaje trae el total');
});

check('alerta: no dispara si el total sigue arriba del objetivo', () => {
  const l = listing({ price: 1400 });
  const alert = createAlert({ productKey: extractKey(l), targetTotal: 1350 });
  eq(checkAlerts([alert], [l]).length, 0, 'sin disparo');
});

check('alerta: no repite el aviso al mismo precio; sí si baja aún más', () => {
  const alert = createAlert({ productKey: extractKey(listing({})), targetTotal: 1350 });
  eq(checkAlerts([alert], [listing({ price: 1300 })]).length, 1, 'primer aviso');
  eq(checkAlerts([alert], [listing({ price: 1300 })]).length, 0, 'mismo precio no repite');
  eq(checkAlerts([alert], [listing({ price: 1200 })]).length, 1, 'bajada nueva sí avisa');
});

check('fuentes: clasifica AL_DIA, RETRASADA y CAIDA por horas y por error', () => {
  const now = new Date('2026-11-30T12:00:00Z');
  const iso = (h) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
  const { rows, summary } = sourceHealth([
    { store: 'a', lastSyncAt: iso(2), lastStatus: 'ok', products: 10 },
    { store: 'b', lastSyncAt: iso(10), lastStatus: 'ok', products: 5 },
    { store: 'c', lastSyncAt: iso(30), lastStatus: 'ok', products: 1 },
    { store: 'd', lastSyncAt: iso(1), lastStatus: 'error', lastError: 'timeout', products: 0 },
    { store: 'e', lastSyncAt: null, lastStatus: null },
  ], now);
  eq(rows[0].health, 'AL_DIA'); eq(rows[1].health, 'RETRASADA');
  eq(rows[2].health, 'CAIDA'); eq(rows[3].health, 'CAIDA'); eq(rows[4].health, 'SIN_DATOS');
  eq(summary.caidas, 2, 'resumen de caídas');
});

check('alerta: crear sin objetivo válido lanza error (no se inventa)', () => {
  let threw = false;
  try { createAlert({ productKey: 'x', targetTotal: -5 }); } catch (e) { threw = true; }
  assert(threw, 'debió lanzar');
});

console.log('------------------------------------------------------------');
console.log('Resumen: ' + passed + '/' + total + ' casos PASS');
if (passed !== total) process.exit(1);
