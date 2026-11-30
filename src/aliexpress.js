'use strict';

// Adaptador de AliExpress — Ofertas Verificadas
// Implementa el contrato único (src/adapter.js) contra la forma de
// respuesta de la API de afiliados de AliExpress
// (aliexpress.affiliate.productdetail.get / hotproduct.query).
// Estado: LISTO PARA CREDENCIALES. El alta en AliExpress Portals y las
// llaves (app key / app secret / tracking id) son dependencia externa:
// sin ellas, la búsqueda se niega con el error declarado
// SIN_CREDENCIALES y jamás se rellenan datos.
//
// Nota de honestidad del dominio: en AliExpress el costo de envío y los
// cargos de importación varían por producto y destino; la API no los
// declara de forma fiable, así que aquí van como ausentes y el contrato
// los registra en 0 declarado — la ficha en vivo deberá mostrar el
// total como «sin envío cotizado» hasta cotizarlo en la página del
// producto. No se disimula: queda asentado en este comentario y en el
// campo de la publicación.

const { validateListing } = require('./adapter');

function noCredentialsError() {
  const e = new Error('SIN_CREDENCIALES: falta el alta de AliExpress Portals y las llaves de su API (app key, app secret y tracking id).');
  e.code = 'SIN_CREDENCIALES';
  return e;
}

// evaluate_rate viene como texto ("95.2%") o número; a escala 0-100.
function parseRate(v) {
  if (v === null || v === undefined) return null;
  const n = Number(String(v).replace('%', ''));
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
}

function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Mapea un producto de la API de afiliados al formato interno validado.
function mapProduct(p) {
  if (!p || typeof p !== 'object') return null;
  const sale = numOrNull(p.target_sale_price);
  const original = numOrNull(p.target_original_price);
  const claimed = (original && sale && original > sale)
    ? Math.round(((original - sale) / original) * 100) : null;

  const raw = {
    store: 'AliExpress',
    seller: {
      name: p.shop_name || null,
      reputation: parseRate(p.evaluate_rate),
      sales: null,
      official: false,
    },
    title: p.product_title || null,
    brand: null,
    model: null,
    specs: {},
    variant: null,
    price: sale,
    shipping: null, // la API no lo declara de forma fiable: null honesto
    importFees: null,
    currency: p.target_sale_price_currency || 'USD',
    stock: null,
    deliveryDays: null,
    returnsDays: null,
    claimedDiscountPct: claimed,
    // El enlace promocional ya nace firmado por la propia API con el
    // tracking id de la cuenta: se usa tal cual, no se le agrega nada.
    url: p.promotion_link || p.product_detail_url || null,
    observedAt: new Date().toISOString(),
  };
  return validateListing(raw);
}

/**
 * Punto de entrada de búsqueda. Hoy exige credenciales; cuando existan,
 * aquí va la llamada firmada a la API. Sin credenciales lanza
 * Error .code='SIN_CREDENCIALES'.
 */
async function searchListings(query, options) {
  const opts = options || {};
  if (!opts.appKey || !opts.appSecret || !opts.trackingId) throw noCredentialsError();
  const e = new Error('SIN_IMPLEMENTAR_EN_VIVO: las credenciales existen pero la llamada firmada se activa en la fase de conexión.');
  e.code = 'SIN_IMPLEMENTAR_EN_VIVO';
  throw e;
}

module.exports = { mapProduct, parseRate, searchListings };
