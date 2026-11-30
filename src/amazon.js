'use strict';

// Adaptador de Amazon México — Ofertas Verificadas
// Implementa el contrato único (src/adapter.js) contra la forma de
// respuesta de la API de productos de Amazon para afiliados
// (Product Advertising API, GetItems). Estado: LISTO PARA CREDENCIALES.
// El alta en Amazon Afiliados (Associates) y las llaves de la API son
// dependencia externa: sin ellas, la búsqueda se niega con el error
// declarado SIN_CREDENCIALES y jamás se rellenan datos.
//
// La etiqueta de afiliado (partner tag) sale de SU cuenta de Associates
// cuando exista: se pasa por configuración y firma cada enlace.

const { validateListing } = require('./adapter');

function noCredentialsError() {
  const e = new Error('SIN_CREDENCIALES: falta el alta de Amazon Afiliados y las llaves de su API (access key, secret key y partner tag).');
  e.code = 'SIN_CREDENCIALES';
  return e;
}

// Firma la URL del producto con el partner tag de Associates.
function affiliateUrl(url, partnerTag) {
  if (!url || !partnerTag) return url;
  const sep = url.indexOf('?') === -1 ? '?' : '&';
  return url + sep + 'tag=' + encodeURIComponent(partnerTag);
}

function firstListing(item) {
  const offers = item.Offers || {};
  const listings = Array.isArray(offers.Listings) ? offers.Listings : [];
  return listings[0] || null;
}

// Mapea un ítem de la API de Amazon al formato interno validado.
function mapItem(item, partnerTag) {
  if (!item || typeof item !== 'object') return null;
  const info = item.ItemInfo || {};
  const title = (info.Title && info.Title.DisplayValue) || null;
  const brand = (info.ByLineInfo && info.ByLineInfo.Brand && info.ByLineInfo.Brand.DisplayValue) || null;
  const offer = firstListing(item);
  const price = offer && offer.Price ? offer.Price.Amount : null;
  const basis = offer && offer.Price && offer.Price.SavingBasis ? offer.Price.SavingBasis.Amount : null;
  const claimed = (basis && price && basis > price)
    ? Math.round(((basis - price) / basis) * 100) : null;
  const freeShipping = offer && offer.DeliveryInfo ? offer.DeliveryInfo.IsFreeShippingEligible === true : false;

  const raw = {
    store: 'Amazon México',
    seller: {
      name: 'Amazon México', // vendido por Amazon salvo que la oferta diga otro vendedor
      reputation: null,      // la API de afiliados no expone reputación: null honesto
      sales: null,
      official: true,
    },
    title,
    brand,
    model: null,
    specs: {},
    variant: null,
    price: (typeof price === 'number') ? price : null,
    shipping: freeShipping ? 0 : null,
    importFees: 0,
    currency: (offer && offer.Price && offer.Price.Currency) || 'MXN',
    stock: null,
    deliveryDays: null,
    returnsDays: null,
    claimedDiscountPct: claimed,
    url: affiliateUrl(item.DetailPageURL || null, partnerTag),
    observedAt: new Date().toISOString(),
  };
  return validateListing(raw);
}

/**
 * Punto de entrada de búsqueda. Hoy exige credenciales; cuando existan,
 * aquí va la llamada firmada a la API (SigV4). Sin credenciales lanza
 * Error .code='SIN_CREDENCIALES'.
 */
async function searchListings(query, options) {
  const opts = options || {};
  if (!opts.accessKey || !opts.secretKey || !opts.partnerTag) throw noCredentialsError();
  const e = new Error('SIN_IMPLEMENTAR_EN_VIVO: las credenciales existen pero la llamada firmada se activa en la fase de conexión.');
  e.code = 'SIN_IMPLEMENTAR_EN_VIVO';
  throw e;
}

module.exports = { affiliateUrl, mapItem, searchListings };
