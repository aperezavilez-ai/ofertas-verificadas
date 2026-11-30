'use strict';

// ============================================================================
// BATERÍA DEL BUSCADOR — DATOS DE PRUEBA FABRICADOS
// Todos los productos, precios, URLs e historiales de este archivo son
// FABRICADOS para examinar el buscador (texto, link pegado y necesidad).
// NO son ofertas reales, NO vienen de ninguna tienda y NO deben mostrarse
// a usuarios. Prueba el mecanismo, no el mercado.
// ============================================================================

const { validateListing } = require('../src/adapter');
const { extractKey } = require('../src/matching');
const { parseNeed, searchByText, judgeLink, recommendByNeed } = require('../src/search');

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

// Historial fabricado de 30 días con el mismo total (como en test/bateria.js).
function flatHistory(totalPrice, days) {
  const h = [];
  for (let d = 0; d < days; d++) h.push({ total: totalPrice, day: d });
  return h;
}

// --- Set fabricado compartido ---------------------------------------------
const freidoraBuena = validateListing({
  store: 'tienda-prueba-a', title: 'Freidora de aire Ninja AF101 5L',
  brand: 'Ninja', model: 'AF101', specs: { capacidad: '5L' },
  price: 1250, shipping: 0, claimedDiscountPct: 40,
  seller: { name: 'Tienda Oficial', reputation: 90, official: true },
  deliveryDays: 3, returnsDays: 30, url: 'https://ejemplo.invalid/freidora-a',
});
const freidoraCara = validateListing({
  store: 'tienda-prueba-b', title: 'Ninja AF101 Freidora 5 litros',
  brand: 'Ninja', model: 'AF101', specs: { capacidad: '5L' },
  price: 1800, shipping: 0,
  seller: { name: 'Vendedor B', reputation: 80 },
  deliveryDays: 5, returnsDays: 30, url: 'https://ejemplo.invalid/freidora-b-cara',
});
const licuadora = validateListing({
  store: 'tienda-prueba-a', title: 'Licuadora Oster BLST 1.5L',
  brand: 'Oster', model: 'BLST', specs: { capacidad: '1.5L' },
  price: 900, shipping: 0,
  seller: { name: 'Tienda Oficial', reputation: 90, official: true },
  deliveryDays: 2, returnsDays: 30, url: 'https://ejemplo.invalid/licuadora',
});
const laptopBarata = validateListing({
  store: 'tienda-prueba-a', title: 'Laptop Lenovo IdeaPad 1 8GB 256GB',
  brand: 'Lenovo', model: 'IdeaPad 1', specs: { memoria: '8GB', disco: '256GB' },
  price: 7500, shipping: 0,
  seller: { name: 'Tienda Oficial', reputation: 88, official: true },
  deliveryDays: 4, returnsDays: 30, url: 'https://ejemplo.invalid/laptop-a',
});
const laptopCara = validateListing({
  store: 'tienda-prueba-b', title: 'Lenovo IdeaPad 1 laptop 8GB 256GB',
  brand: 'Lenovo', model: 'IdeaPad 1', specs: { memoria: '8GB', disco: '256GB' },
  price: 9200, shipping: 0,
  seller: { name: 'Vendedor B', reputation: 85 },
  deliveryDays: 3, returnsDays: 30, url: 'https://ejemplo.invalid/laptop-b',
});

const listings = [freidoraBuena, freidoraCara, licuadora, laptopBarata, laptopCara];
const histories = {
  [extractKey(freidoraBuena)]: flatHistory(1500, 30),
  [extractKey(laptopBarata)]: flatHistory(8500, 30),
};

// (1) Búsqueda por texto encuentra el grupo correcto entre productos mezclados
check('searchByText: «freidora aire 5 litros» encuentra primero el grupo de la freidora', () => {
  const results = searchByText(listings, 'freidora aire 5 litros');
  assert(results.length >= 1, 'al menos un resultado');
  assertEq(results[0].group.key, extractKey(freidoraBuena), 'el primer grupo es el de la freidora');
  assertEq(results[0].group.listings.length, 2, 'el grupo trae las 2 publicaciones de la freidora');
  assert(results[0].matchScore >= 3, 'matchScore >= 3, obtenido ' + results[0].matchScore);
});

// (2) judgeLink con link caro: la best es OTRA publicación del mismo grupo
check('judgeLink: link caro -> found y la mejor compra es otra, más barata', () => {
  const r = judgeLink(listings, histories, 'https://ejemplo.invalid/freidora-b-cara');
  assertEq(r.found, true, 'found');
  assert(r.listing === freidoraCara, 'la publicación juzgada es la del link');
  assertEq(r.evaluation.verdict, 'ESPERA', 'el link caro se juzga ESPERA');
  assert(r.best && r.best.listing === freidoraBuena, 'la mejor compra es la otra publicación');
  assert(r.best.total < r.evaluation.total, 'la mejor cuesta menos que el link pegado');
});

// (3) judgeLink con URL inexistente
check('judgeLink: URL inexistente -> found:false', () => {
  const r = judgeLink(listings, histories, 'https://ejemplo.invalid/no-existe');
  assertEq(r.found, false, 'found false');
});

// (4) parseNeed: presupuesto y palabras clave limpias
check('parseNeed: «laptop para secundaria máximo $8,000» -> budget 8000 y keywords limpias', () => {
  const need = parseNeed('laptop para secundaria máximo $8,000');
  assertEq(need.budget, 8000, 'budget');
  assert(need.keywords.includes('laptop'), 'keywords incluye laptop');
  assert(need.keywords.includes('secundaria'), 'keywords incluye secundaria');
  assert(!need.keywords.includes('maximo'), 'keywords NO incluye «máximo»');
  assert(!need.keywords.some((k) => /^\d/.test(k)), 'keywords sin números del presupuesto: ' + need.keywords.join(','));
});

// (5) recommendByNeed: el presupuesto deja fuera lo caro y la best cabe
check('recommendByNeed: con $8,000 la laptop cara queda fuera y la mejor cabe', () => {
  const r = recommendByNeed(listings, histories, 'laptop para secundaria máximo $8,000');
  assertEq(r.noneWithinBudget, false, 'noneWithinBudget false');
  assert(r.results.length >= 1, 'hay resultados');
  const first = r.results[0];
  assert(first.best.listing === laptopBarata, 'la mejor es la laptop que cabe en el presupuesto');
  assert(first.best.total <= 8000, 'el total de la mejor cabe: ' + first.best.total);
  assert(first.alternatives.every((a) => a.total <= 8000), 'ninguna alternativa pasa del presupuesto');
  assertEq(first.evaluation.verdict, first.best.verdict, 'el veredicto devuelto es el de la mejor');
});

// (6) recommendByNeed: presupuesto imposible
check('recommendByNeed: presupuesto de $100 -> noneWithinBudget:true y sin resultados', () => {
  const r = recommendByNeed(listings, histories, 'laptop para secundaria máximo $100');
  assertEq(r.need.budget, 100, 'budget 100');
  assertEq(r.noneWithinBudget, true, 'noneWithinBudget true');
  assertEq(r.results.length, 0, 'results vacío');
});

console.log('------------------------------------------------------------');
console.log('Resumen: ' + passed + '/' + total + ' casos PASS');
if (failures.length) {
  console.log('Fallos:');
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}
