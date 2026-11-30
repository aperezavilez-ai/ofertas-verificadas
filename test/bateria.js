'use strict';

// ============================================================================
// BATERÍA INTERNA — DATOS DE PRUEBA FABRICADOS
// Todos los productos, precios e historiales de este archivo son FABRICADOS
// para examinar el mecanismo (emparejamiento y veredicto). NO son ofertas
// reales, NO vienen de ninguna tienda y NO deben mostrarse a usuarios.
// Esta batería prueba que el mecanismo calcula bien; no prueba el mercado.
// ============================================================================

const { validateListing } = require('../src/adapter');
const { groupListings, extractKey } = require('../src/matching');
const { evaluate, rankListings } = require('../src/verdict');

let passed = 0;
let total = 0;
const failures = [];

function check(name, fn) {
  total++;
  try {
    fn();
    passed++;
    console.log('PASS  ' + name);
  } catch (err) {
    failures.push(name + ' -> ' + err.message);
    console.log('FAIL  ' + name + ' -> ' + err.message);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'afirmación falsa');
}

function assertEq(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error((msg || 'valor distinto') + ': esperado ' + JSON.stringify(expected) +
      ', obtenido ' + JSON.stringify(actual));
  }
}

// Historial fabricado: mismo total durante N días (día 0 = hoy, hacia atrás).
function flatHistory(totalPrice, days) {
  const h = [];
  for (let d = 0; d < days; d++) h.push({ total: totalPrice, day: d });
  return h;
}

function baseListing(extra) {
  return validateListing(Object.assign({
    store: 'tienda-prueba',
    title: 'Freidora de aire Ninja AF101 5L',
    brand: 'Ninja',
    model: 'AF101',
    specs: { capacidad: '5L' },
    price: 1250,
    shipping: 0,
    url: 'https://ejemplo.invalid/producto',
  }, extra || {}));
}

// (1) Agrupación: 3 títulos distintos, mismo producto -> 1 grupo, certeza alta
check('agrupación: 3 títulos del mismo producto = 1 grupo certeza alta', () => {
  const a = baseListing({ title: 'Freidora de aire Ninja AF101 5L' });
  const b = baseListing({ title: 'Ninja AF101 Freidora 5 litros color negro' });
  const c = baseListing({ title: 'Freidora Ninja modelo AF101 capacidad 5L' });
  const groups = groupListings([a, b, c]);
  assertEq(groups.length, 1, 'número de grupos');
  assertEq(groups[0].certainty, 'alta', 'certeza');
  assertEq(groups[0].listings.length, 3, 'publicaciones en el grupo');
});

// (2) Variantes: 64gb vs 128gb = 2 grupos separados
check('variantes: 64gb vs 128gb = 2 grupos', () => {
  const a = baseListing({ title: 'Apple iPhone 13 64GB', brand: 'Apple', model: 'iPhone 13', specs: { memoria: '64GB' } });
  const b = baseListing({ title: 'Apple iPhone 13 128GB', brand: 'Apple', model: 'iPhone 13', specs: { memoria: '128GB' } });
  const groups = groupListings([a, b]);
  assertEq(groups.length, 2, 'número de grupos');
});

// (3) COMPRA_AHORA con descuento real ≈ 16.7%
check('veredicto: total 1250 vs mediana 1500 -> COMPRA_AHORA, descuento ≈16.7', () => {
  const listing = baseListing({
    price: 1250, claimedDiscountPct: 40,
    seller: { name: 'Tienda Oficial', reputation: 90, official: true },
    deliveryDays: 3, returnsDays: 30,
  });
  const ev = evaluate(listing, flatHistory(1500, 30));
  assertEq(ev.verdict, 'COMPRA_AHORA', 'veredicto');
  assert(Math.abs(ev.realDiscountPct - 16.7) <= 0.5, 'descuento real ≈16.7, obtenido ' + ev.realDiscountPct);
  assertEq(ev.median30, 1500, 'mediana');
});

// (4) NO_CONVIENE por descuento falso
check('veredicto: anuncia 50% y el real es <5% -> NO_CONVIENE (descuento falso)', () => {
  const listing = baseListing({
    price: 1490, claimedDiscountPct: 50,
    seller: { name: 'Vendedor X', reputation: 90 },
    deliveryDays: 3, returnsDays: 30,
  });
  const ev = evaluate(listing, flatHistory(1500, 30));
  assertEq(ev.verdict, 'NO_CONVIENE', 'veredicto');
  assert(ev.flags.includes('descuento_falso'), 'flag descuento_falso presente');
});

// (5) NO_CONVIENE por vendedor riesgoso
check('veredicto: reputación 20 -> NO_CONVIENE (vendedor riesgoso)', () => {
  const listing = baseListing({
    price: 1200,
    seller: { name: 'Vendedor Dudoso', reputation: 20 },
    deliveryDays: 3, returnsDays: 30,
  });
  const ev = evaluate(listing, flatHistory(1500, 30));
  assertEq(ev.verdict, 'NO_CONVIENE', 'veredicto');
  assert(ev.flags.includes('vendedor_riesgoso'), 'flag vendedor_riesgoso presente');
});

// (6) Historial insuficiente -> SIN_HISTORIAL, sin descuento declarado
check('veredicto: historial de 3 días -> SIN_HISTORIAL y descuento null', () => {
  const listing = baseListing({ price: 1000 });
  const ev = evaluate(listing, flatHistory(1500, 3));
  assertEq(ev.verdict, 'SIN_HISTORIAL', 'veredicto');
  assertEq(ev.realDiscountPct, null, 'descuento real null');
  assertEq(ev.median30, null, 'mediana null');
});

// (7) Precio por encima de la mediana -> ESPERA
check('veredicto: total 1650 sobre mediana 1500 -> ESPERA', () => {
  const listing = baseListing({
    price: 1650,
    seller: { name: 'Tienda Oficial', reputation: 90 },
    deliveryDays: 3, returnsDays: 30,
  });
  const ev = evaluate(listing, flatHistory(1500, 30));
  assertEq(ev.verdict, 'ESPERA', 'veredicto');
  assert(ev.reasons.join(' ').includes('1500'), 'el motivo cita la mediana');
});

// (8) Adaptador: rechaza sin price; acepta mínimos y deja nulls
check('adaptador: sin price lanza error; con mínimos deja datos ausentes en null', () => {
  let threw = false;
  try {
    validateListing({ store: 'x', title: 'Algo', url: 'https://ejemplo.invalid/a' });
  } catch (e) {
    threw = true;
    assert(e.missing && e.missing.includes('price'), 'el error lista price como faltante');
  }
  assert(threw, 'debió lanzar error sin price');

  const ok = validateListing({ store: 'x', title: 'Algo', price: 100, url: 'https://ejemplo.invalid/a' });
  assertEq(ok.deliveryDays, null, 'deliveryDays null');
  assertEq(ok.returnsDays, null, 'returnsDays null');
  assertEq(ok.seller.reputation, null, 'reputación null');
  assertEq(ok.claimedDiscountPct, null, 'descuento anunciado null');
});

// (9) Ranking: la mejor por score + máximo 2 alternativas con motivo
check('ranking: best = mayor score y máximo 2 alternativas etiquetadas', () => {
  const history = flatHistory(1500, 30);
  const buena = baseListing({
    title: 'Freidora Ninja AF101 5L tienda A', price: 1250, claimedDiscountPct: 40,
    seller: { name: 'Oficial', reputation: 90, official: true }, deliveryDays: 3, returnsDays: 30,
  });
  const cara = baseListing({
    title: 'Freidora Ninja AF101 5L tienda B', price: 1400,
    seller: { name: 'Buena', reputation: 85 }, deliveryDays: 2, returnsDays: 30,
  });
  const barataMala = baseListing({
    title: 'Freidora Ninja AF101 5L tienda C', price: 1100,
    seller: { name: 'Regular', reputation: 50 }, deliveryDays: 20, returnsDays: 0,
  });
  const key = extractKey(buena);
  const { best, alternatives, evaluated } = rankListings(
    [cara, barataMala, buena],
    { [key]: history }
  );
  assertEq(evaluated.length, 3, 'evaluadas');
  assert(best && best.listing === buena, 'la mejor es la de mayor score (tienda A)');
  assert(alternatives.length <= 2, 'máximo 2 alternativas');
  assertEq(alternatives.length, 2, 'dos alternativas');
  assert(alternatives.some((a) => a.why === 'La más barata'), 'una alternativa es "La más barata"');
  assert(alternatives.some((a) => a.why === 'La que llega antes'), 'una alternativa es "La que llega antes"');
});

console.log('------------------------------------------------------------');
console.log('Resumen: ' + passed + '/' + total + ' casos PASS');
if (failures.length) {
  console.log('Fallos:');
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}
