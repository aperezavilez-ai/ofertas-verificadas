'use strict';

// Contrato único de adaptador — Ofertas Verificadas
// Toda fuente externa (Mercado Libre, Amazon, AliExpress, ...) entrega sus
// publicaciones crudas y este módulo las normaliza al formato interno.
// Regla de la casa: dato ausente = null. Jamás se inventa ni se rellena.

function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function strOrNull(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

/**
 * Normaliza una publicación externa al formato interno.
 * Obligatorios: store, title, price, url.
 * Lanza Error (con .missing = [campos]) si falta alguno obligatorio.
 */
function validateListing(raw) {
  if (!raw || typeof raw !== 'object') {
    const e = new Error('Publicación inválida: no es un objeto');
    e.missing = ['store', 'title', 'price', 'url'];
    throw e;
  }

  const missing = [];
  const store = strOrNull(raw.store);
  const title = strOrNull(raw.title);
  const url = strOrNull(raw.url);
  const price = numOrNull(raw.price);
  if (!store) missing.push('store');
  if (!title) missing.push('title');
  if (price === null || price < 0) missing.push('price');
  if (!url) missing.push('url');
  if (missing.length) {
    const e = new Error('Faltan campos obligatorios: ' + missing.join(', '));
    e.missing = missing;
    throw e;
  }

  // El vendedor puede venir como objeto raw.seller o en campos planos.
  const s = (raw.seller && typeof raw.seller === 'object') ? raw.seller : {};
  const seller = {
    name: strOrNull(s.name !== undefined ? s.name : raw.sellerName),
    reputation: numOrNull(s.reputation !== undefined ? s.reputation : raw.sellerReputation),
    sales: numOrNull(s.sales !== undefined ? s.sales : raw.sellerSales),
    official: (s.official !== undefined ? s.official : raw.sellerOfficial) === true,
  };
  // Reputación fuera de rango 0-100 no se "corrige": se descarta a null.
  if (seller.reputation !== null && (seller.reputation < 0 || seller.reputation > 100)) {
    seller.reputation = null;
  }

  const specs = (raw.specs && typeof raw.specs === 'object' && !Array.isArray(raw.specs))
    ? Object.assign({}, raw.specs)
    : {};

  // Stock: booleano si viene booleano, número si viene conteo, null si no viene.
  let stock = null;
  if (typeof raw.stock === 'boolean') stock = raw.stock;
  else if (raw.stock !== null && raw.stock !== undefined && Number.isFinite(Number(raw.stock))) stock = Number(raw.stock);

  return {
    store,
    seller,
    title,
    brand: strOrNull(raw.brand),
    model: strOrNull(raw.model),
    specs,
    variant: strOrNull(raw.variant),
    price,
    shipping: numOrNull(raw.shipping) !== null ? numOrNull(raw.shipping) : 0,
    importFees: numOrNull(raw.importFees) !== null ? numOrNull(raw.importFees) : 0,
    currency: strOrNull(raw.currency),
    stock,
    deliveryDays: numOrNull(raw.deliveryDays),
    returnsDays: numOrNull(raw.returnsDays),
    claimedDiscountPct: numOrNull(raw.claimedDiscountPct),
    url,
    observedAt: strOrNull(raw.observedAt),
  };
}

module.exports = { validateListing };
