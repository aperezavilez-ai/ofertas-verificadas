'use strict';

// Genera app.html — PLATAFORMA de muestra con diseño profesional.
// Todos los números salen de los motores reales (verdict/search/alerts/
// sources) corriendo sobre datos FABRICADOS declarados. Las fotos de
// producto son imágenes generadas para esta demostración.

const fs = require('fs');
const path = require('path');
const { validateListing } = require('../src/adapter');
const { extractKey } = require('../src/matching');
const { evaluate, rankListings, median } = require('../src/verdict');
const { judgeLink, recommendByNeed } = require('../src/search');
const { createAlert, checkAlerts } = require('../src/alerts');
const { sourceHealth } = require('../src/sources');

const img = (name) =>
  'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, '..', 'img', name)).toString('base64');
const IMG = { freidora: img('freidora.jpg'), laptop: img('laptop.jpg'), audifonos: img('audifonos.jpg') };

const money = (n) => '$' + Number(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });

// Historial fabricado con variación realista (30 días).
function variedHistory(base, days) {
  const wave = [1.04, 1.01, 1.07, 0.99, 1.03, 1.06, 0.98, 1.02, 1.05, 1.0];
  const h = [];
  for (let d = 0; d < days; d++) h.push({ total: Math.round(base * wave[d % wave.length]), day: d });
  return h;
}
function L(base, extra) { return validateListing(Object.assign({}, base, extra || {})); }

// --- Familia 1: freidora ---
const F = { store: 'mercado-libre', title: 'Freidora de aire Ninja AF101 · 5 litros', brand: 'Ninja',
  model: 'AF101', specs: { capacidad: '5L' }, shipping: 0,
  seller: { name: 'Ninja México · Tienda oficial', reputation: 90, official: true },
  deliveryDays: 3, returnsDays: 30 };
const freidoraBuena = L(F, { price: 1250, url: 'https://ejemplo.invalid/f1' });
const freidoraCara = L(F, { price: 1800, url: 'https://ejemplo.invalid/f2', deliveryDays: 5,
  seller: { name: 'Revendedor MX', reputation: 75 } });
const freidoraBarata = L(F, { price: 1100, shipping: 99, url: 'https://ejemplo.invalid/f3', deliveryDays: 15,
  returnsDays: 0, seller: { name: 'Outlet Regular', reputation: 50 } });
const freidoras = [freidoraBuena, freidoraCara, freidoraBarata];
const keyF = extractKey(freidoraBuena);
const histF = variedHistory(1520, 30);

// --- Familia 2: laptop ---
const LAP = { store: 'amazon-mx', title: 'Laptop Lenovo IdeaPad Slim 3 · Ryzen 5 · 16 GB · 512 GB',
  brand: 'Lenovo', model: 'IdeaPad Slim 3', specs: { memoria: '16GB', disco: '512GB' }, shipping: 0,
  seller: { name: 'Lenovo · Tienda oficial', reputation: 92, official: true },
  deliveryDays: 2, returnsDays: 30 };
const laptopBuena = L(LAP, { price: 7500, url: 'https://ejemplo.invalid/l1' });
const laptopCara = L(LAP, { price: 9200, url: 'https://ejemplo.invalid/l2', deliveryDays: 6,
  seller: { name: 'TecnoStore', reputation: 80 } });
const laptops = [laptopBuena, laptopCara];
const keyL = extractKey(laptopBuena);
const histL = variedHistory(8300, 30);

// --- Familia 3: audífonos ---
const AUD = { store: 'mercado-libre', title: 'Audífonos Sony WH-1000XM5 · Cancelación de ruido',
  brand: 'Sony', model: 'WH1000XM5', specs: {}, shipping: 0,
  seller: { name: 'Sony México · Tienda oficial', reputation: 94, official: true },
  deliveryDays: 2, returnsDays: 30 };
const audBuena = L(AUD, { price: 4600, url: 'https://ejemplo.invalid/a1' });
const audCara = L(AUD, { price: 5400, url: 'https://ejemplo.invalid/a2', deliveryDays: 4,
  seller: { name: 'AudioShop', reputation: 82 } });
const audifonos = [audBuena, audCara];
const keyA = extractKey(audBuena);
const histA = variedHistory(5250, 30);

const histories = { [keyF]: histF, [keyL]: histL, [keyA]: histA };
const all = [...freidoras, ...laptops, ...audifonos];

const rankF = rankListings(freidoras, histories);
const rankL = rankListings(laptops, histories);
const rankA = rankListings(audifonos, histories);
const feed = [
  { rank: rankF, image: IMG.freidora, cat: 'Hogar' },
  { rank: rankL, image: IMG.laptop, cat: 'Tecnología' },
  { rank: rankA, image: IMG.audifonos, cat: 'Tecnología' },
].filter((x) => x.rank.best && x.rank.best.verdict === 'COMPRA_AHORA');

const juicio = judgeLink(all, histories, 'https://ejemplo.invalid/f2');
const necesidad = recommendByNeed(all, histories, 'laptop para secundaria máximo $8,000');

const alert = createAlert({ productKey: keyF, targetTotal: 1300, channel: 'whatsapp' });
const avisos = checkAlerts([alert], all);

const now = new Date();
const fuentes = sourceHealth([
  { store: 'Mercado Libre', lastSyncAt: null, lastStatus: null, products: 0 },
  { store: 'Amazon México', lastSyncAt: null, lastStatus: null, products: 0 },
  { store: 'AliExpress', lastSyncAt: null, lastStatus: null, products: 0 },
], now);

// --- Gráfica SVG del historial (ficha) ---
function chart(history, medianValue) {
  const pts = history.slice().reverse(); // del más viejo a hoy
  const vals = pts.map((p) => p.total);
  const min = Math.min(...vals, medianValue) * 0.97;
  const max = Math.max(...vals, medianValue) * 1.02;
  const W = 560, H = 170, P = 8;
  const x = (i) => P + (i * (W - 2 * P)) / (pts.length - 1);
  const y = (v) => H - P - ((v - min) / (max - min)) * (H - 2 * P);
  const line = pts.map((p, i) => x(i).toFixed(1) + ',' + y(p.total).toFixed(1)).join(' ');
  const area = 'M' + x(0) + ',' + (H - P) + ' L' + pts.map((p, i) => x(i).toFixed(1) + ',' + y(p.total).toFixed(1)).join(' L') + ' L' + x(pts.length - 1) + ',' + (H - P) + ' Z';
  const yMed = y(medianValue).toFixed(1);
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart" role="img" aria-label="Historial de precios">' +
    '<path d="' + area + '" fill="#2563eb" opacity="0.10"/>' +
    '<polyline points="' + line + '" fill="none" stroke="#2563eb" stroke-width="2.5" stroke-linejoin="round"/>' +
    '<line x1="' + P + '" x2="' + (W - P) + '" y1="' + yMed + '" y2="' + yMed + '" stroke="#d97706" stroke-width="1.5" stroke-dasharray="6 4"/>' +
    '<text x="' + (W - P) + '" y="' + (Number(yMed) - 6) + '" text-anchor="end" class="chart-label">mediana 30 días · ' + money(medianValue) + '</text>' +
    '<circle cx="' + x(pts.length - 1) + '" cy="' + y(vals[vals.length - 1]) + '" r="4" fill="#2563eb"/></svg>';
}

// --- Componentes ---
const badge = (v) => {
  const map = { COMPRA_AHORA: ['compra', 'COMPRA AHORA'], ESPERA: ['espera', 'ESPERA'],
    NO_CONVIENE: ['no', 'NO CONVIENE'], SIN_HISTORIAL: ['sin', 'SIN HISTORIAL'] };
  const [cls, txt] = map[v] || ['sin', v];
  return '<span class="badge ' + cls + '">' + txt + '</span>';
};
const scoreBar = (e) =>
  '<div class="score"><div class="score-head"><span>Puntuación de compra</span><strong>' + Math.round(e.score) + '/100</strong></div>' +
  '<div class="bar"><div class="bar-fill" style="width:' + Math.round(e.score) + '%"></div></div>' +
  '<div class="breakdown">Precio ' + Math.round(e.breakdown.precio) + ' · Descuento real ' + Math.round(e.breakdown.descuento) +
  ' · Vendedor ' + Math.round(e.breakdown.vendedor) + ' · Entrega ' + Math.round(e.breakdown.entrega) +
  ' · Devolución ' + Math.round(e.breakdown.devolucion) + '</div></div>';
const productCard = (x) => {
  const e = x.rank.best;
  return '<article class="card">' +
    '<div class="card-img"><img src="' + x.image + '" alt="">' + badge(e.verdict) + '</div>' +
    '<div class="card-body"><div class="cat">' + x.cat + ' · ' + e.listing.seller.name + '</div>' +
    '<h3>' + e.listing.title + '</h3>' +
    '<div class="price-row"><span class="price">' + money(e.total) + '</span>' +
    '<span class="median">mediana ' + money(e.median30) + '</span>' +
    (e.realDiscountPct > 0 ? '<span class="disc">−' + Math.round(e.realDiscountPct) + '% real</span>' : '') + '</div>' +
    '<div class="meta">Llega en ' + e.listing.deliveryDays + ' días · Devolución ' +
    (e.listing.returnsDays >= 30 ? 'gratis 30 días' : e.listing.returnsDays > 0 ? e.listing.returnsDays + ' días' : 'sin devolución') + '</div>' +
    scoreBar(e) +
    '<button class="cta">Comprar en la tienda</button></div></article>';
};
const altCard = (a) =>
  '<article class="card alt"><div class="card-body"><span class="why">' + a.why + '</span>' +
  '<h3>' + a.listing.title + '</h3><div class="price-row"><span class="price">' + money(a.total) + '</span>' +
  badge(a.verdict) + '</div><div class="meta">' + a.listing.seller.name + ' · reputación ' +
  a.listing.seller.reputation + '/100 · llega en ' + a.listing.deliveryDays + ' días</div>' +
  '<div class="breakdown">Score ' + Math.round(a.score) + '/100</div></div></article>';

const fichaEv = evaluate(freidoraBuena, histF);

const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ofertas Verificadas — No busques ofertas. Pregunta qué comprar.</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<meta name="theme-color" content="#1e40af">
<style>
:root{--ink:#0f172a;--muted:#64748b;--line:#e2e8f0;--bg:#f6f8fb;--brand:#1e40af;--brand2:#2563eb;--green:#15803d;--green-bg:#dcfce7;--amber:#b45309;--amber-bg:#fef3c7;--red:#b91c1c;--red-bg:#fee2e2;--radius:16px}
*{box-sizing:border-box}body{margin:0;font-family:'Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif;background:var(--bg);color:var(--ink)}
a{color:inherit;text-decoration:none}
.topbar{background:#0b2545;color:#fff;position:sticky;top:0;z-index:10;box-shadow:0 2px 12px rgba(2,12,27,.25)}
.topbar-in{max-width:1180px;margin:0 auto;padding:12px 20px;display:flex;align-items:center;gap:26px}
.logo{display:flex;align-items:center;gap:10px;font-weight:800;font-size:19px;letter-spacing:-.02em}
.logo-mark{width:34px;height:34px;border-radius:9px;background:linear-gradient(135deg,#2563eb,#38bdf8);display:grid;place-items:center}
nav{display:flex;gap:20px;font-size:14px;color:#cbd5e1}nav a:hover{color:#fff}
.demo-pill{margin-left:auto;background:#f59e0b;color:#111827;font-size:12px;font-weight:700;padding:5px 10px;border-radius:999px}
.hero{background:linear-gradient(120deg,#0b2545,#1e40af 60%,#2563eb);color:#fff}
.hero-in{max-width:1180px;margin:0 auto;padding:44px 20px 40px}
.hero h1{font-size:34px;margin:0 0 8px;letter-spacing:-.02em}
.hero p{margin:0 0 22px;color:#bfdbfe;font-size:16px}
.searchbar{background:#fff;border-radius:14px;display:flex;padding:6px;max-width:720px;box-shadow:0 12px 30px rgba(2,12,27,.3)}
.searchbar input{flex:1;border:0;outline:0;font-size:16px;padding:10px 14px;color:var(--ink)}
.searchbar button{background:var(--brand2);color:#fff;border:0;border-radius:10px;padding:10px 22px;font-size:15px;font-weight:700;cursor:pointer}
.chips{margin-top:14px;display:flex;gap:8px;flex-wrap:wrap}
.chip{border:1px solid rgba(255,255,255,.35);color:#e0f2fe;border-radius:999px;padding:5px 12px;font-size:13px}
main{max-width:1180px;margin:0 auto;padding:26px 20px 10px}
.warn{background:#fffbeb;border:1px solid #fde68a;color:#92400e;border-radius:12px;padding:10px 14px;font-size:13.5px;margin-bottom:8px}
h2{font-size:21px;letter-spacing:-.01em;margin:30px 0 4px}
.sub{color:var(--muted);font-size:14px;margin:0 0 16px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px}
.card{background:#fff;border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;box-shadow:0 1px 3px rgba(15,23,42,.05);display:flex;flex-direction:column}
.card-img{position:relative;background:#fff}
.card-img img{width:100%;height:200px;object-fit:cover;display:block}
.card-img .badge{position:absolute;top:12px;left:12px;box-shadow:0 2px 8px rgba(0,0,0,.18)}
.card-body{padding:16px;display:flex;flex-direction:column;gap:9px;flex:1}
.cat{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;font-weight:600}
.card h3{margin:0;font-size:16.5px;line-height:1.35}
.badge{display:inline-block;font-size:11.5px;font-weight:800;padding:4px 9px;border-radius:999px;letter-spacing:.03em}
.badge.compra{background:var(--green-bg);color:var(--green)}.badge.espera{background:var(--amber-bg);color:var(--amber)}
.badge.no{background:var(--red-bg);color:var(--red)}.badge.sin{background:#e2e8f0;color:#475569}
.price-row{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.price{font-size:24px;font-weight:800;letter-spacing:-.02em}
.median{color:var(--muted);font-size:13px;text-decoration:line-through}
.disc{background:var(--green-bg);color:var(--green);font-weight:700;font-size:12.5px;padding:3px 8px;border-radius:999px}
.meta{color:var(--muted);font-size:13.5px}
.score{margin-top:auto}
.score-head{display:flex;justify-content:space-between;font-size:13px;color:var(--muted)}
.score-head strong{color:var(--ink)}
.bar{height:8px;background:#e8eef7;border-radius:999px;overflow:hidden;margin:6px 0}
.bar-fill{height:100%;background:linear-gradient(90deg,#2563eb,#38bdf8);border-radius:999px}
.breakdown{font-size:12px;color:var(--muted)}
.cta{margin-top:12px;background:var(--brand2);color:#fff;border:0;border-radius:11px;padding:12px;font-size:15px;font-weight:700;cursor:pointer}
.cta:hover{background:var(--brand)}
.best-wrap{display:grid;grid-template-columns:1.25fr 1fr;gap:18px}
.best-card{border:2px solid var(--brand2);position:relative}
.ribbon{position:absolute;top:14px;right:-8px;background:var(--brand2);color:#fff;font-weight:800;font-size:12px;padding:6px 12px;border-radius:8px;box-shadow:0 4px 10px rgba(37,99,235,.35)}
.alt-col{display:flex;flex-direction:column;gap:18px}
.card.alt .why{align-self:flex-start;background:#eef2ff;color:var(--brand);font-weight:700;font-size:12.5px;padding:4px 10px;border-radius:999px}
.compare{display:grid;grid-template-columns:1fr auto 1fr;gap:16px;align-items:stretch}
.vs{display:grid;place-items:center;font-weight:800;color:var(--muted)}
.save{background:var(--green-bg);color:var(--green);border-radius:12px;padding:12px 14px;font-weight:700;font-size:15px;text-align:center}
.panel{background:#fff;border:1px solid var(--line);border-radius:var(--radius);padding:20px;box-shadow:0 1px 3px rgba(15,23,42,.05)}
.ficha{display:grid;grid-template-columns:380px 1fr;gap:22px}
.ficha img{width:100%;border-radius:12px;object-fit:cover}
.chart{width:100%;height:auto}
.chart-label{font-size:12px;fill:#b45309;font-weight:700}
.wa{max-width:430px;background:#e7dfd3;border-radius:16px;padding:16px}
.wa-bubble{background:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 1px 2px rgba(0,0,0,.12);font-size:14.5px;line-height:1.45}
.wa-meta{font-size:12px;color:#667781;margin-top:8px;text-align:right}
table{width:100%;border-collapse:collapse;font-size:14.5px}
th{text-align:left;color:var(--muted);font-weight:600;padding:10px 12px;border-bottom:1px solid var(--line)}
td{padding:12px;border-bottom:1px solid var(--line)}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px}
.dot.ok{background:#22c55e}.dot.warn{background:#f59e0b}.dot.bad{background:#ef4444}.dot.none{background:#94a3b8}
footer{max-width:1180px;margin:26px auto 0;padding:20px;color:var(--muted);font-size:12.5px;border-top:1px solid var(--line)}
@media(max-width:860px){.best-wrap,.ficha,.compare{grid-template-columns:1fr}.vs{padding:2px}nav{display:none}.hero h1{font-size:27px}}
</style>
</head>
<body>
<header class="topbar"><div class="topbar-in">
  <div class="logo"><span class="logo-mark"><svg width="19" height="19" viewBox="0 0 24 24" fill="none"><path d="M20 6L9 17l-5-5" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Ofertas Verificadas</div>
  <nav><a href="#hoy">Ofertas de hoy</a><a href="#buscar">Buscar</a><a href="#alertas">Mis alertas</a><a href="#fuentes">Fuentes</a></nav>
  <span class="demo-pill">DEMOSTRACIÓN · DATOS DE PRUEBA</span>
</div></header>

<section class="hero"><div class="hero-in">
  <h1>No busques ofertas. Pregunta qué comprar.</h1>
  <p>Comparamos el mismo producto en todas las tiendas, revisamos su historial real de precios y te damos un veredicto: compra ahora, espera o no conviene.</p>
  <div class="searchbar"><input value="freidora de aire 5 litros" aria-label="Buscar producto"><button>Buscar</button></div>
  <div class="chips"><span class="chip">Tecnología</span><span class="chip">Hogar</span><span class="chip">Pega un link y lo juzgamos</span><span class="chip">“Laptop para secundaria, máximo $8,000”</span></div>
</div></section>

<main>
  <p class="warn"><strong>Modo demostración:</strong> los productos, precios e historiales de esta pantalla son datos de prueba fabricados para mostrar el mecanismo. Las fuentes reales se conectan al final. Ningún número está escrito a mano: todos salen de los motores de veredicto, búsqueda, alertas y fuentes.</p>

  <h2 id="hoy">Ofertas verificadas de hoy</h2>
  <p class="sub">Solo entra lo que el motor marca COMPRA AHORA contra su historial de 30 días.</p>
  <div class="grid">${feed.map(productCard).join('')}</div>

  <h2 id="buscar">Resultado de búsqueda · “freidora de aire 5 litros”</h2>
  <p class="sub">Una recomendada y máximo dos alternativas con su motivo. Nunca una lista de 40.</p>
  <div class="best-wrap">
    <article class="card best-card"><span class="ribbon">LA MEJOR COMPRA</span>
      <div class="card-img"><img src="${IMG.freidora}" alt="">${badge(rankF.best.verdict)}</div>
      <div class="card-body"><div class="cat">${rankF.best.listing.seller.name}</div>
      <h3>${rankF.best.listing.title}</h3>
      <div class="price-row"><span class="price">${money(rankF.best.total)}</span><span class="median">mediana ${money(rankF.best.median30)}</span><span class="disc">−${Math.round(rankF.best.realDiscountPct)}% real</span></div>
      <div class="meta">${rankF.best.reasons.join(' ')}</div>
      ${scoreBar(rankF.best)}
      <button class="cta">Comprar en la tienda</button></div>
    </article>
    <div class="alt-col">${rankF.alternatives.map(altCard).join('')}</div>
  </div>

  <h2>¿Este link conviene?</h2>
  <p class="sub">El usuario pegó un link. El motor lo juzga y, si está caro, recomienda otra publicación del mismo producto.</p>
  <div class="compare">
    <article class="card"><div class="card-body"><span class="cat">El link que pegaste</span>
      <h3>${juicio.listing.title}</h3>
      <div class="price-row"><span class="price">${money(juicio.evaluation.total)}</span>${badge(juicio.evaluation.verdict)}</div>
      <div class="meta">${juicio.evaluation.reasons.join(' ')}</div></div></article>
    <div class="vs">→</div>
    <article class="card"><div class="card-body"><span class="cat">La mejor compra del mismo producto</span>
      <h3>${juicio.best.listing.title}</h3>
      <div class="price-row"><span class="price">${money(juicio.best.total)}</span>${badge(juicio.best.verdict)}</div>
      <div class="save">Te ahorras ${money(juicio.evaluation.total - juicio.best.total)} frente al link</div></div></article>
  </div>

  <h2>Ficha del producto</h2>
  <p class="sub">Historial propio de precios: la referencia del veredicto, no el precio tachado del vendedor.</p>
  <div class="panel ficha">
    <img src="${IMG.freidora}" alt="Freidora de aire">
    <div><h3 style="margin-top:0">${freidoraBuena.title}</h3>
      <div class="price-row"><span class="price">${money(fichaEv.total)}</span>${badge(fichaEv.verdict)}<span class="disc">−${Math.round(fichaEv.realDiscountPct)}% real</span></div>
      ${chart(histF, fichaEv.median30)}
      ${scoreBar(fichaEv)}
    </div>
  </div>

  <h2 id="alertas">Mis alertas</h2>
  <p class="sub">Cuando un producto baja a tu precio objetivo, el aviso queda listo. El envío por WhatsApp se conecta al final.</p>
  <div class="wa">${avisos.map((a) => '<div class="wa-bubble">' + a.message + '<div class="wa-meta">Estado: ' + a.status + ' · canal: WhatsApp (pendiente de conexión)</div></div>').join('')}</div>

  <h2>Recomendación por necesidad</h2>
  <p class="sub">“${necesidad.need.raw}” → presupuesto entendido: ${money(necesidad.need.budget)}. Lo que no cabe, queda fuera.</p>
  <div class="grid">${necesidad.results.map((r) => productCard({ rank: { best: r.best }, image: IMG.laptop, cat: 'Tecnología' })).join('')}</div>

  <h2 id="fuentes">Fuentes conectadas</h2>
  <p class="sub">El estado de cada tienda, visible. Una fuente caída se ve, no se disimula.</p>
  <div class="panel"><table><tr><th>Tienda</th><th>Estado</th><th>Productos</th><th>Última actualización</th></tr>
  ${fuentes.rows.map((r) => '<tr><td><strong>' + r.store + '</strong></td><td><span class="dot ' + (r.health === 'AL_DIA' ? 'ok' : r.health === 'RETRASADA' ? 'warn' : r.health === 'CAIDA' ? 'bad' : 'none') + '"></span>' + r.health.replace('_', ' ') + '</td><td>' + r.products + '</td><td>' + (r.hoursAgo === null ? '—' : 'hace ' + r.hoursAgo + ' h') + '</td></tr>').join('')}
  </table></div>
</main>
<footer>Precios sujetos a cambio en la tienda de origen. La compra, el envío y la garantía son del vendedor. Algunos enlaces son de afiliado: si compras desde la app, recibimos una comisión sin costo extra para ti.</footer>
</body>
</html>`;

fs.writeFileSync(path.join(__dirname, '..', 'app.html'), html);
console.log('app.html profesional generado:', html.length, 'bytes');
