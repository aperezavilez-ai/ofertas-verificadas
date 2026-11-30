'use strict';

// Adaptador REAL de Mercado Libre México — Ofertas Verificadas
// Implementa el contrato único (src/adapter.js) contra la API oficial.
// Estado: LISTO PARA TOKEN. La búsqueda de la API ya no es pública
// (verificado en vivo el 2026-11-30: 403 sin autenticación), así que sin
// un access token de una app autorizada este módulo se niega a operar
// con el error declarado SIN_TOKEN — jamás rellena datos.
//
// Los enlaces de producto salen firmados con la etiqueta de afiliado de
// Luis (matt_word / matt_tool, recibidos el 2026-11-30): la comisión la
// paga Mercado Libre al titular de esa etiqueta.

const { validateListing } = require('./adapter');

const AFFILIATE = {
  mattWord: 'banuelosromina20230122234530',
  mattTool: '98446603',
};

const API_BASE = 'https://api.mercadolibre.com';
const SITE = 'MLM';

// La API de ML no da la reputación como número 0-100 en la búsqueda:
// da un nivel (level_id) en el recurso del vendedor. Traducción
// declarada y conservadora de ese nivel a la escala interna 0-100.
// Nivel ausente o desconocido = null (dato ausente, no se inventa).
const REPUTATION_BY_LEVEL = {
  '5_green': 95,
  '4_yellow': 75,
  '3_orange': 55,
  '2_red': 35,
  '1_red': 15,
};

function reputationFromSellerInfo(user) {
  if (!user || typeof user !== 'object') return null;
  const rep = user.seller_reputation;
  if (!rep || typeof rep !== 'object') return null;
  const level = rep.level_id;
  if (level && Object.prototype.hasOwnProperty.call(REPUTATION_BY_LEVEL, level)) {
    return REPUTATION_BY_LEVEL[level];
  }
  return null;
}

function attrValue(item, id) {
  const attrs = Array.isArray(item.attributes) ? item.attributes : [];
  for (const a of attrs) {
    if (a && a.id === id) return a.value_name || null;
  }
  return null;
}

// Firma una URL de producto con la etiqueta de afiliado.
function affiliateUrl(url, affiliate) {
  const aff = affiliate || AFFILIATE;
  if (!url) return url;
  const sep = url.indexOf('?') === -1 ? '?' : '&';
  let out = url + sep + 'matt_tool=' + encodeURIComponent(aff.mattTool) +
            '&matt_word=' + encodeURIComponent(aff.mattWord);
  return out;
}

// Mapea un resultado crudo de la API de ML al formato interno validado.
// sellerInfo (opcional): recurso /users/{id} del vendedor, si se consultó.
function mapSearchItem(item, sellerInfo, affiliate) {
  if (!item || typeof item !== 'object') return null;
  const original = (typeof item.original_price === 'number' && item.original_price > item.price)
    ? item.original_price : null;
  const claimed = original ? Math.round(((original - item.price) / original) * 100) : null;

  const seller = (item.seller && typeof item.seller === 'object') ? item.seller : {};
  const raw = {
    store: 'Mercado Libre',
    seller: {
      name: seller.nickname || null,
      reputation: reputationFromSellerInfo(sellerInfo),
      sales: null, // la búsqueda no lo trae; no se inventa
      official: item.official_store_id !== null && item.official_store_id !== undefined,
    },
    title: item.title || null,
    brand: attrValue(item, 'BRAND'),
    model: attrValue(item, 'MODEL'),
    specs: {},
    variant: null,
    price: (typeof item.price === 'number') ? item.price : null,
    // Sin código postal la API de búsqueda no cotiza el envío: null.
    // (El contrato lo trata como 0 declarado en el total; la ficha real
    // con envío exacto llega al abrir el producto.)
    shipping: (item.shipping && item.shipping.free_shipping === true) ? 0 : null,
    importFees: 0,
    currency: item.currency_id || null,
    stock: (typeof item.available_quantity === 'number') ? item.available_quantity : null,
    deliveryDays: null, // la búsqueda no lo declara; no se inventa
    returnsDays: null,
    claimedDiscountPct: claimed,
    url: affiliateUrl(item.permalink || null, affiliate),
    observedAt: new Date().toISOString(),
  };
  return validateListing(raw);
}

function noTokenError() {
  const e = new Error('SIN_TOKEN: la API de Mercado Libre exige un access token de una app autorizada (403 sin autenticación, verificado en vivo).');
  e.code = 'SIN_TOKEN';
  return e;
}

/**
 * Busca productos reales en Mercado Libre México.
 * options: { accessToken, limit, fetchImpl, affiliate }
 * Sin accessToken lanza Error con .code = 'SIN_TOKEN'.
 * Devuelve { listings: [formato interno validado], paging }.
 */
async function searchListings(query, options) {
  const opts = options || {};
  if (!opts.accessToken) throw noTokenError();
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    const e = new Error('Sin implementación de fetch disponible (se requiere Node 18+).');
    e.code = 'SIN_FETCH';
    throw e;
  }
  const limit = opts.limit || 10;
  const url = API_BASE + '/sites/' + SITE + '/search?q=' +
    encodeURIComponent(query) + '&limit=' + limit;
  const res = await fetchImpl(url, {
    headers: { Authorization: 'Bearer ' + opts.accessToken, Accept: 'application/json' },
  });
  if (!res || !res.ok) {
    const status = res ? res.status : null;
    const e = new Error('La API de Mercado Libre respondió ' + status + ' en la búsqueda.');
    e.code = 'API_ERROR';
    e.status = status;
    throw e;
  }
  const data = await res.json();
  const results = Array.isArray(data.results) ? data.results : [];
  const listings = [];
  for (const item of results) {
    const mapped = mapSearchItem(item, null, opts.affiliate);
    if (mapped) listings.push(mapped);
  }
  return { listings, paging: data.paging || null };
}

// Extrae el id de publicación (MLM...) de una URL de Mercado Libre,
// para el camino "pega un link y lo juzgamos". null si no se reconoce.
function itemIdFromUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const m = url.match(/MLM-?(\d{6,})/i);
  return m ? 'MLM' + m[1] : null;
}

module.exports = {
  AFFILIATE,
  REPUTATION_BY_LEVEL,
  affiliateUrl,
  mapSearchItem,
  reputationFromSellerInfo,
  searchListings,
  itemIdFromUrl,
};
