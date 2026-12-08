'use strict';

// BATERÍA DEL LECTOR DE WEB PÚBLICA — Ofertas Verificadas
// DATOS FABRICADOS, declarados: páginas HTML y robots.txt inventados,
// servidos por un fetch falso inyectado. Prueba el mecanismo y las
// reglas del scraping blanco (robots, bloqueo = detenerse, solo
// hechos), no sitios reales.

const assert = require('assert');
const { readPublicProduct, robotsAllows, extractFacts } = require('../src/webreader');

const HTML_JSONLD = '<html><head><title>Tienda Falsa</title>' +
  '<script type="application/ld+json">' +
  JSON.stringify({ '@type': 'Product', name: 'Freidora de aire Ninja AF101 5 litros', offers: { '@type': 'Offer', price: 1249, priceCurrency: 'MXN' } }) +
  '</script></head><body>contenido</body></html>';

const HTML_OG = '<html><head>' +
  '<meta property="og:title" content="Licuadora Oster Pro 3 velocidades">' +
  '<meta property="product:price:amount" content="1899.00">' +
  '<meta property="product:price:currency" content="MXN">' +
  '</head><body>contenido</body></html>';

const HTML_SIN_PRECIO = '<html><head><title>Pagina sin precio estructurado</title></head><body>$999 escrito en texto plano</body></html>';

function fakeFetch(routes) {
  return async (url) => {
    const key = Object.keys(routes).find((k) => url.indexOf(k) !== -1);
    if (!key) return { ok: false, status: 404, text: async () => '' };
    const r = routes[key];
    return { ok: r.status >= 200 && r.status < 300, status: r.status, text: async () => r.body || '' };
  };
}

const NO_SLEEP = async () => {};
const tests = [
  ['extrae título y precio del JSON-LD que la página publica', () => {
    const f = extractFacts(HTML_JSONLD);
    assert.strictEqual(f.price, 1249);
    assert.ok(f.title.indexOf('Ninja AF101') !== -1);
  }],
  ['extrae título y precio de las etiquetas de compartir (OpenGraph)', () => {
    const f = extractFacts(HTML_OG);
    assert.strictEqual(f.price, 1899);
    assert.strictEqual(f.currency, 'MXN');
  }],
  ['sin precio estructurado no adivina: null', () => {
    assert.strictEqual(extractFacts(HTML_SIN_PRECIO), null);
  }],
  ['robots.txt: ruta permitida y ruta prohibida', () => {
    const robots = 'User-agent: *\nDisallow: /privado/\n';
    assert.strictEqual(robotsAllows(robots, '/producto/123'), true);
    assert.strictEqual(robotsAllows(robots, '/privado/oferta'), false);
    assert.strictEqual(robotsAllows('', '/lo-que-sea'), true);
  }],
  ['lectura completa: JSON-LD se convierte en publicación validada', async () => {
    const fetchImpl = fakeFetch({
      'robots.txt': { status: 200, body: 'User-agent: *\nAllow: /\n' },
      'tiendafalsa.mx/producto': { status: 200, body: HTML_JSONLD },
    });
    const l = await readPublicProduct('https://tiendafalsa.mx/producto/1', { fetchImpl, sleepImpl: NO_SLEEP });
    assert.strictEqual(l.price, 1249);
    assert.strictEqual(l.store, 'tiendafalsa.mx');
    assert.strictEqual(l.seller.reputation, null); // web pública no declara reputación: null honesto
  }],
  ['robots prohíbe: ROBOTS_NO_PERMITE y la página ni se pide', async () => {
    let pidioPagina = false;
    const fetchImpl = async (url) => {
      if (url.indexOf('robots.txt') !== -1) return { ok: true, status: 200, text: async () => 'User-agent: *\nDisallow: /producto/\n' };
      pidioPagina = true;
      return { ok: true, status: 200, text: async () => HTML_JSONLD };
    };
    await readPublicProduct('https://tiendafalsa.mx/producto/1', { fetchImpl, sleepImpl: NO_SLEEP }).then(
      () => { throw new Error('debió rechazar'); },
      (e) => { assert.strictEqual(e.code, 'ROBOTS_NO_PERMITE'); assert.strictEqual(pidioPagina, false); }
    );
  }],
  ['fuente bloquea con 403: FUENTE_BLOQUEADA, sin reintentos ni rodeos', async () => {
    let intentos = 0;
    const fetchImpl = async (url) => {
      if (url.indexOf('robots.txt') !== -1) return { ok: true, status: 200, text: async () => '' };
      intentos++;
      return { ok: false, status: 403, text: async () => 'Forbidden' };
    };
    await readPublicProduct('https://tiendafalsa.mx/producto/1', { fetchImpl, sleepImpl: NO_SLEEP }).then(
      () => { throw new Error('debió rechazar'); },
      (e) => { assert.strictEqual(e.code, 'FUENTE_BLOQUEADA'); assert.strictEqual(intentos, 1); }
    );
  }],
  ['página sin precio público: SIN_PRECIO_PUBLICO declarado', async () => {
    const fetchImpl = fakeFetch({
      'robots.txt': { status: 200, body: '' },
      'tiendafalsa.mx/producto': { status: 200, body: HTML_SIN_PRECIO },
    });
    await readPublicProduct('https://tiendafalsa.mx/producto/9', { fetchImpl, sleepImpl: NO_SLEEP }).then(
      () => { throw new Error('debió rechazar'); },
      (e) => { assert.strictEqual(e.code, 'SIN_PRECIO_PUBLICO'); }
    );
  }],
];

(async () => {
  let pass = 0;
  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('PASS  ' + name); }
    catch (e) { console.log('FAIL  ' + name + ' -> ' + e.message); process.exitCode = 1; }
  }
  console.log('\nBatería lector web pública: ' + pass + '/' + tests.length + ' PASS');
})();
