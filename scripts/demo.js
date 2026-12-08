'use strict';

// ============================================================================
// DEMO — DATOS DE PRUEBA FABRICADOS
// Genera demo.html corriendo los motores REALES (adapter, matching, verdict,
// search) sobre un set fabricado. Ningún número de la página está escrito a
// mano: todos salen de evaluate / rankListings / searchByText / judgeLink /
// recommendByNeed. La página misma declara que NO son ofertas reales.
// Uso: node scripts/demo.js
// ============================================================================

const fs = require('fs');
const path = require('path');
const { validateListing } = require('../src/adapter');
const { extractKey } = require('../src/matching');
const { rankListings } = require('../src/verdict');
const { searchByText, judgeLink, recommendByNeed } = require('../src/search');

function flatHistory(totalPrice, days) {
  const h = [];
  for (let d = 0; d < days; d++) h.push({ total: totalPrice, day: d });
  return h;
}

function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function money(n) {
  return '$' + Number(n).toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

// --- Set fabricado ----------------------------------------------------------
const freidoraA = validateListing({
  store: 'tienda-prueba-a', title: 'Freidora de aire Ninja AF101 5L',
  brand: 'Ninja', model: 'AF101', specs: { capacidad: '5L' },
  price: 1250, shipping: 0, claimedDiscountPct: 40,
  seller: { name: 'Tienda Oficial', reputation: 90, official: true },
  deliveryDays: 3, returnsDays: 30, url: 'https://ejemplo.invalid/freidora-a',
});
const freidoraB = validateListing({
  store: 'tienda-prueba-b', title: 'Ninja AF101 Freidora 5 litros envio rapido',
  brand: 'Ninja', model: 'AF101', specs: { capacidad: '5L' },
  price: 1400, shipping: 0,
  seller: { name: 'Vendedor B', reputation: 85 },
  deliveryDays: 2, returnsDays: 30, url: 'https://ejemplo.invalid/freidora-b',
});
const freidoraC = validateListing({
  store: 'tienda-prueba-c', title: 'Freidora Ninja modelo AF101 capacidad 5L',
  brand: 'Ninja', model: 'AF101', specs: { capacidad: '5L' },
  price: 1100, shipping: 0,
  seller: { name: 'Vendedor C', reputation: 50 },
  deliveryDays: 20, returnsDays: 0, url: 'https://ejemplo.invalid/freidora-c',
});
const freidoraCara = validateListing({
  store: 'tienda-prueba-d', title: 'Freidora de aire Ninja AF101 5L gran oferta',
  brand: 'Ninja', model: 'AF101', specs: { capacidad: '5L' },
  price: 1800, shipping: 0,
  seller: { name: 'Vendedor D', reputation: 80 },
  deliveryDays: 5, returnsDays: 30, url: 'https://ejemplo.invalid/freidora-d-cara',
});
const laptopA = validateListing({
  store: 'tienda-prueba-a', title: 'Laptop Lenovo IdeaPad 1 8GB 256GB',
  brand: 'Lenovo', model: 'IdeaPad 1', specs: { memoria: '8GB', disco: '256GB' },
  price: 7500, shipping: 0,
  seller: { name: 'Tienda Oficial', reputation: 88, official: true },
  deliveryDays: 4, returnsDays: 30, url: 'https://ejemplo.invalid/laptop-a',
});
const laptopB = validateListing({
  store: 'tienda-prueba-b', title: 'Lenovo IdeaPad 1 laptop 8GB 256GB',
  brand: 'Lenovo', model: 'IdeaPad 1', specs: { memoria: '8GB', disco: '256GB' },
  price: 9200, shipping: 0,
  seller: { name: 'Vendedor B', reputation: 85 },
  deliveryDays: 3, returnsDays: 30, url: 'https://ejemplo.invalid/laptop-b',
});

const listings = [freidoraA, freidoraB, freidoraC, freidoraCara, laptopA, laptopB];
const histories = {
  [extractKey(freidoraA)]: flatHistory(1500, 30),
  [extractKey(laptopA)]: flatHistory(8500, 30),
};

// --- (a) Búsqueda por texto ---------------------------------------------------
const queryA = 'freidora aire 5 litros';
const foundA = searchByText(listings, queryA);
const topA = foundA[0];
const rankA = rankListings(topA.group.listings, histories);
const bestA = rankA.best;

// --- (b) Juicio de un link caro ----------------------------------------------
const judged = judgeLink(listings, histories, freidoraCara.url);
// evaluate() no adjunta la publicación; se la unimos aquí solo para pintar.
const judgedEv = Object.assign({ listing: judged.listing }, judged.evaluation);

// --- (c) Recomendación por necesidad ------------------------------------------
const needText = 'laptop para secundaria máximo $8,000';
const rec = recommendByNeed(listings, histories, needText);
const recFirst = rec.results[0];

// --- Render (solo etiquetas y textos fijos; los números vienen de los motores)
function breakdownList(ev) {
  const b = ev.breakdown;
  return '<ul class="breakdown">' +
    '<li>Precio: <strong>' + esc(b.precio) + '</strong> / 35</li>' +
    '<li>Descuento real: <strong>' + esc(b.descuento) + '</strong> / 25</li>' +
    '<li>Vendedor: <strong>' + esc(b.vendedor) + '</strong> / 20</li>' +
    '<li>Entrega: <strong>' + esc(b.entrega) + '</strong> / 10</li>' +
    '<li>Devolución: <strong>' + esc(b.devolucion) + '</strong> / 10</li>' +
    '</ul>';
}

function listingLine(ev) {
  return esc(ev.listing.title) + ' — ' + esc(ev.listing.store) +
    ' — total puesto en casa: <strong>' + money(ev.total) + '</strong>';
}

const altA = rankA.alternatives.map((a) =>
  '<li><span class="tag">' + esc(a.why) + '</span> ' + listingLine(a) +
  ' — score <strong>' + esc(a.score) + '</strong> — veredicto ' + esc(a.verdict) + '</li>'
).join('');

const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Ofertas Verificadas — Demo del mecanismo</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<meta name="theme-color" content="#1e40af">
<style>
  body { font-family: system-ui, sans-serif; margin: 2rem auto; max-width: 760px; padding: 0 1rem; color: #1a1a1a; }
  .aviso { background: #fff3cd; border: 2px solid #e0a800; border-radius: 8px; padding: 1rem; font-weight: 700; text-align: center; }
  section { border: 1px solid #ddd; border-radius: 8px; padding: 1rem 1.25rem; margin-top: 1.5rem; }
  h1 { font-size: 1.4rem; } h2 { font-size: 1.1rem; margin-top: 0; }
  .verdict { display: inline-block; background: #1a7f37; color: #fff; border-radius: 6px; padding: .2rem .6rem; font-weight: 700; }
  .verdict.bad { background: #b42318; } .verdict.wait { background: #b54708; }
  .tag { background: #eef2ff; border-radius: 4px; padding: .1rem .45rem; font-size: .85em; font-weight: 600; }
  .breakdown { columns: 2; }
  .score { font-size: 1.6rem; font-weight: 800; }
  code { background: #f3f3f3; padding: .1rem .35rem; border-radius: 4px; }
</style>
</head>
<body>
<p class="aviso">DATOS DE PRUEBA — mecanismo en demostración, no son ofertas reales</p>
<h1>Ofertas Verificadas — demo del buscador y el veredicto</h1>

<section>
  <h2>(a) Búsqueda por texto: «${esc(queryA)}»</h2>
  <p>Coincidencias del grupo: ${esc(topA.matchScore)} tokens · Publicaciones agrupadas: ${esc(topA.group.listings.length)} · Certeza del grupo: ${esc(topA.group.certainty)}</p>
  <p>Veredicto: <span class="verdict">${esc(bestA.verdict)}</span></p>
  <p><strong>La mejor compra:</strong> ${listingLine(bestA)}</p>
  <p>Puntuación: <span class="score">${esc(bestA.score)}</span> / 100</p>
  ${breakdownList(bestA)}
  <p>Mediana de 30 días: <strong>${money(bestA.median30)}</strong> · Descuento real: <strong>${esc(bestA.realDiscountPct)}%</strong></p>
  <p>Motivo: ${esc(bestA.reasons.join(' '))}</p>
  <p><strong>Alternativas:</strong></p>
  <ul>${altA}</ul>
</section>

<section>
  <h2>(b) Juicio de un link pegado (caro)</h2>
  <p>Link juzgado: <code>${esc(judged.listing.url)}</code></p>
  <p>Ese link: ${listingLine(judgedEv)} — veredicto <span class="verdict wait">${esc(judged.evaluation.verdict)}</span></p>
  <p>Motivo: ${esc(judged.evaluation.reasons.join(' '))}</p>
  <p><strong>La mejor compra del mismo producto es otra:</strong> ${listingLine(judged.best)} — score <strong>${esc(judged.best.score)}</strong> — veredicto ${esc(judged.best.verdict)}</p>
  <p>Ahorro frente al link pegado: <strong>${money(judged.evaluation.total - judged.best.total)}</strong></p>
</section>

<section>
  <h2>(c) Recomendación por necesidad: «${esc(needText)}»</h2>
  <p>Presupuesto interpretado: <strong>${money(rec.need.budget)}</strong> · Palabras clave: ${esc(rec.need.keywords.join(', '))}</p>
  <p><strong>Recomendada:</strong> ${listingLine(recFirst.best)} — veredicto <span class="verdict">${esc(recFirst.evaluation.verdict)}</span> — score <strong>${esc(recFirst.best.score)}</strong></p>
  <p>Motivo: ${esc(recFirst.evaluation.reasons.join(' '))}</p>
</section>

</body>
</html>
`;

const out = path.join(__dirname, '..', 'demo.html');
fs.writeFileSync(out, html, 'utf8');
console.log('demo.html generado en ' + out);
