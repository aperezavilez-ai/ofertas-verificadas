'use strict';

// Motor de emparejamiento — Ofertas Verificadas
// Agrupa el MISMO producto publicado en varias tiendas con títulos distintos.
// Variantes distintas (capacidad/memoria) = grupos separados, nunca mezcladas.
// Emparejamiento débil (sin model) = certainty 'baja' y NO se fusiona en silencio.

const STOPWORDS = new Set([
  'de', 'la', 'el', 'los', 'las', 'un', 'una', 'para', 'con', 'sin', 'en',
  'y', 'o', 'nuevo', 'nueva', 'original', 'sellado', 'sellada', 'garantia',
  'envio', 'gratis', 'oferta', 'promo', 'color',
]);

function normalizeText(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // quita acentos (marcas diacríticas)
    .replace(/[^a-z0-9. ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Extrae tokens de capacidad/medida: "128gb", "5l", "1.5kg", "55in" ...
function capacityTokens(text) {
  const found = new Set();
  const re = /(\d+(?:\.\d+)?)\s*(gb|tb|mb|l|lt|litros|ml|kg|g|oz|in|pulgadas)\b/g;
  let m;
  const t = normalizeText(text);
  while ((m = re.exec(t)) !== null) {
    let unit = m[2];
    if (unit === 'lt' || unit === 'litros') unit = 'l';
    if (unit === 'pulgadas') unit = 'in';
    found.add(m[1] + unit);
  }
  return Array.from(found).sort();
}

// Firma de variante: capacidades que aparezcan en título + specs.
function variantSignature(listing) {
  const parts = [listing.title || ''];
  if (listing.specs && typeof listing.specs === 'object') {
    for (const v of Object.values(listing.specs)) parts.push(String(v));
  }
  if (listing.variant) parts.push(String(listing.variant));
  return capacityTokens(parts.join(' ')).join('+');
}

/**
 * Clave canónica de una publicación.
 * Con brand+model: clave fuerte. Sin model: clave débil desde el título.
 * Devuelve { key, certainty } — extractKey() devuelve solo la clave (string).
 */
function extractKeyInfo(listing) {
  const brand = normalizeText(listing.brand);
  const model = normalizeText(listing.model);
  const variant = variantSignature(listing);

  if (brand && model) {
    return { key: brand + '|' + model + (variant ? '|' + variant : ''), certainty: 'alta' };
  }

  // Sin model: tokens relevantes del título (sin stopwords), conservando orden.
  const rawTokens = normalizeText(listing.title).split(' ').filter(Boolean);
  const tokens = [];
  for (const t of rawTokens) {
    if (!STOPWORDS.has(t) && !tokens.includes(t)) tokens.push(t);
  }
  const head = brand ? [brand].concat(tokens.filter((t) => t !== brand)) : tokens;
  return { key: 'titulo|' + head.join(' ') + (variant ? '|' + variant : ''), certainty: 'baja' };
}

function extractKey(listing) {
  return extractKeyInfo(listing).key;
}

/**
 * Agrupa publicaciones. Devuelve [{ key, certainty, listings }].
 * - Certeza alta: misma clave = mismo grupo.
 * - Certeza baja: cada publicación queda en su PROPIO grupo marcado 'baja';
 *   nunca se fusionan grupos débiles entre sí ni con grupos fuertes.
 */
function groupListings(listings) {
  const strong = new Map();
  const groups = [];
  for (const listing of listings || []) {
    const { key, certainty } = extractKeyInfo(listing);
    if (certainty === 'alta') {
      if (!strong.has(key)) {
        const g = { key, certainty: 'alta', listings: [] };
        strong.set(key, g);
        groups.push(g);
      }
      strong.get(key).listings.push(listing);
    } else {
      groups.push({ key, certainty: 'baja', listings: [listing] });
    }
  }
  return groups;
}

module.exports = { normalizeText, extractKey, extractKeyInfo, groupListings, capacityTokens };
