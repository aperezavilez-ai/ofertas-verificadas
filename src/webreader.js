'use strict';

// Lector de web pública — Ofertas Verificadas («scraping blanco»)
// Lee UNA página pública de producto y extrae solo HECHOS que la propia
// página publica para ser encontrada: título y precio en datos
// estructurados (schema.org/JSON-LD) o en etiquetas de compartir
// (OpenGraph). Es la vía legal acordada con Luis (2026-12-07):
//
//   - Solo páginas públicas, sin login ni cuentas.
//   - Se respeta robots.txt: si prohíbe el camino, NO se lee y se
//     declara ROBOTS_NO_PERMITE.
//   - Si la fuente bloquea (401/403/429), se declara FUENTE_BLOQUEADA
//     y se detiene: jamás se rodea un bloqueo ni se resuelve un captcha.
//   - Solo hechos: título, precio, moneda y el enlace. Nada de fotos,
//     nada de descripciones copiadas, cero datos personales.
//   - El lector se identifica con su user-agent real, sin disfraz.
//   - Ritmo humano: pausa mínima entre lecturas del mismo dominio.

const { validateListing } = require('./adapter');

const USER_AGENT = 'OfertasVerificadasBot/1.0 (+https://ofertas-verificadas.vercel.app)';
const MIN_GAP_MS = 1500;
const lastHitByHost = {};

function err(code, message) {
  const e = new Error(code + ': ' + message);
  e.code = code;
  return e;
}

function hostOf(url) {
  return new URL(url).hostname.replace(/^www\./, '');
}

// --- robots.txt -------------------------------------------------------
// Parser mínimo y conservador: reglas del grupo «*» y del grupo propio.
// Si una ruta cae en un Disallow aplicable, no se lee.
function robotsAllows(robotsText, urlPath) {
  if (!robotsText) return true; // sin robots.txt no hay prohibición declarada
  const lines = robotsText.split(/\r?\n/).map((l) => l.split('#')[0].trim());
  let agents = [];
  let inGroup = false;
  let applies = false;
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (field === 'user-agent') {
      if (!inGroup) { agents = []; applies = false; inGroup = true; }
      agents.push(value.toLowerCase());
    } else if (field === 'disallow') {
      inGroup = false;
      const mine = agents.some((a) => a === '*' || 'ofertasverificadasbot'.indexOf(a) === 0);
      if (mine && value && urlPath.indexOf(value) === 0) return false;
    } else {
      inGroup = false;
    }
  }
  return true;
}

// --- extracción de hechos --------------------------------------------
function fromJsonLd(html) {
  const blocks = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const block of blocks) {
    const body = block.replace(/<script[^>]*>/i, '').replace(/<\/script>/i, '');
    let data;
    try { data = JSON.parse(body); } catch (e) { continue; }
    const nodes = Array.isArray(data) ? data : (data['@graph'] || [data]);
    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue;
      const type = node['@type'];
      const isProduct = type === 'Product' || (Array.isArray(type) && type.indexOf('Product') !== -1);
      if (!isProduct) continue;
      const offers = Array.isArray(node.offers) ? node.offers[0] : node.offers;
      const price = offers ? Number(offers.price || offers.lowPrice) : NaN;
      if (node.name && Number.isFinite(price)) {
        return { title: String(node.name), price, currency: (offers.priceCurrency || 'MXN') };
      }
    }
  }
  return null;
}

function metaContent(html, prop) {
  const re = new RegExp('<meta[^>]+(?:property|name)=["\']' + prop + '["\'][^>]*>', 'i');
  const tag = html.match(re);
  if (!tag) return null;
  const c = tag[0].match(/content=["']([^"']*)["']/i);
  return c ? c[1] : null;
}

function fromOpenGraph(html) {
  const title = metaContent(html, 'og:title');
  const priceRaw = metaContent(html, 'product:price:amount') || metaContent(html, 'og:price:amount');
  const currency = metaContent(html, 'product:price:currency') || metaContent(html, 'og:price:currency') || 'MXN';
  const price = priceRaw ? Number(String(priceRaw).replace(/[^0-9.]/g, '')) : NaN;
  if (title && Number.isFinite(price)) return { title, price, currency };
  return null;
}

function extractFacts(html) {
  return fromJsonLd(html) || fromOpenGraph(html) || null;
}

// --- lectura completa --------------------------------------------------
async function politeWait(host, now) {
  const last = lastHitByHost[host] || 0;
  const wait = Math.max(0, MIN_GAP_MS - (now - last));
  lastHitByHost[host] = now + wait;
  return wait;
}

/**
 * Lee la página pública de un producto y la convierte en publicación
 * interna validada. Errores declarados (Error.code):
 *   ROBOTS_NO_PERMITE · FUENTE_BLOQUEADA · SIN_PRECIO_PUBLICO · RED
 * options: { fetchImpl, sleepImpl, now } — inyectables para pruebas.
 */
async function readPublicProduct(url, options) {
  const opts = options || {};
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const sleepImpl = opts.sleepImpl || ((ms) => new Promise((r) => setTimeout(r, ms)));
  if (typeof fetchImpl !== 'function') throw err('RED', 'no hay fetch disponible en este entorno.');
  const u = new URL(url);
  const host = hostOf(url);

  const wait = await politeWait(host, Date.now());
  if (wait > 0) await sleepImpl(wait);

  // 1) robots.txt primero: si prohíbe, ni se intenta.
  let robotsText = '';
  try {
    const r = await fetchImpl(u.protocol + '//' + u.host + '/robots.txt', { headers: { 'User-Agent': USER_AGENT } });
    if (r && r.ok) robotsText = await r.text();
  } catch (e) { /* sin robots accesible: no hay prohibición declarada */ }
  if (!robotsAllows(robotsText, u.pathname)) {
    throw err('ROBOTS_NO_PERMITE', 'robots.txt de ' + host + ' prohíbe leer ' + u.pathname + '. No se leyó.');
  }

  // 2) la página, identificándonos.
  let res;
  try {
    res = await fetchImpl(url, { headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html' } });
  } catch (e) {
    throw err('RED', 'no se pudo llegar a ' + host + ': ' + e.message);
  }
  if (res.status === 401 || res.status === 403 || res.status === 429) {
    throw err('FUENTE_BLOQUEADA', host + ' respondió ' + res.status + '. Se detiene: no se rodea ningún bloqueo.');
  }
  if (!res.ok) throw err('RED', host + ' respondió ' + res.status + '.');

  const html = await res.text();
  const facts = extractFacts(html);
  if (!facts) {
    throw err('SIN_PRECIO_PUBLICO', host + ' no publica precio estructurado en esa página. No se adivina.');
  }

  return validateListing({
    store: host,
    seller: { name: host, reputation: null, sales: null, official: false },
    title: facts.title,
    brand: null, model: null, specs: {}, variant: null,
    price: facts.price,
    shipping: null, // la página pública no lo declara: el contrato lo asienta en 0 declarado
    importFees: null,
    currency: facts.currency || 'MXN',
    stock: null, deliveryDays: null, returnsDays: null,
    claimedDiscountPct: null,
    url,
    observedAt: new Date().toISOString(),
  });
}

module.exports = { readPublicProduct, robotsAllows, extractFacts, USER_AGENT };
