'use strict';

// Buscador — Ofertas Verificadas (plan MVP, sección 3)
// Tres entradas, una sola salida:
//   1. Texto exacto      -> searchByText
//   2. Link pegado       -> judgeLink (lo juzga y busca la mejor opción de su grupo)
//   3. Necesidad en palabras -> parseNeed + recommendByNeed
// Este módulo no calcula veredictos propios: usa verdict.evaluate /
// verdict.rankListings y matching.groupListings / extractKey tal como existen.

const matching = require('./matching');
const verdict = require('./verdict');
const { normalizeText, groupListings, extractKey, capacityTokens } = matching;
const { evaluate, rankListings, totalPrice } = verdict;

// Palabras que no identifican un producto (relleno, presupuesto, cortesía).
const STOPWORDS = new Set([
  'de', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'para', 'con',
  'sin', 'en', 'y', 'o', 'que', 'quiero', 'busco', 'necesito', 'me', 'mi',
  'maximo', 'hasta', 'menos', 'tope', 'presupuesto', 'pesos', 'peso', 'mxn',
  'mil', 'favor', 'por', 'del', 'al',
]);

function isNumericToken(t) {
  return /^\d+(\.\d+)?$/.test(t);
}

// Tokens útiles de un texto ya normalizado: sin stopwords ni números sueltos.
function usefulTokens(text) {
  const out = [];
  for (const t of normalizeText(text).split(' ').filter(Boolean)) {
    if (STOPWORDS.has(t) || isNumericToken(t)) continue;
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

/**
 * Interpreta una necesidad en palabras.
 * "laptop para secundaria, máximo $8,000" ->
 *   { budget: 8000, keywords: ['laptop', 'secundaria'], raw: <texto original> }
 * Patrones de presupuesto: «máximo $X», «hasta X pesos», «menos de $X»,
 * «presupuesto de X», «tope X». Sin patrón claro, budget = null (no se inventa).
 */
function parseNeed(text) {
  const raw = text === null || text === undefined ? '' : String(text);
  const lower = raw.toLowerCase();
  let budget = null;
  let rest = lower;

  const re = /(máximo|maximo|hasta|menos\s+de|presupuesto(?:\s+de)?|tope)\s*(?:de\s*)?\$?\s*([\d][\d.,]*)\s*(mil|pesos|mxn)?/;
  const m = re.exec(lower);
  if (m) {
    let amount = Number(m[2].replace(/,/g, ''));
    if (Number.isFinite(amount)) {
      if (m[3] === 'mil' && amount < 1000) amount *= 1000;
      budget = amount;
    }
    // La frase del presupuesto sale del texto antes de sacar palabras clave.
    rest = lower.slice(0, m.index) + ' ' + lower.slice(m.index + m[0].length);
  }

  const keywords = usefulTokens(rest);
  // Las capacidades ("5 litros", "128 gb") sí identifican producto: se conservan
  // como token de capacidad, igual que hace el motor de emparejamiento.
  for (const cap of capacityTokens(rest)) {
    if (!keywords.includes(cap)) keywords.push(cap);
  }

  return { budget, keywords, raw };
}

// Tokens con los que se compara un grupo: título + marca + modelo + specs +
// variante de cada publicación, más sus tokens de capacidad.
function groupTokens(group) {
  const set = new Set();
  for (const listing of group.listings) {
    const parts = [listing.title || '', listing.brand || '', listing.model || '', listing.variant || ''];
    if (listing.specs && typeof listing.specs === 'object') {
      for (const v of Object.values(listing.specs)) parts.push(String(v));
    }
    const joined = parts.join(' ');
    for (const t of normalizeText(joined).split(' ').filter(Boolean)) set.add(t);
    for (const cap of capacityTokens(joined)) set.add(cap);
  }
  return set;
}

// Tokens de la consulta: útiles + capacidades ("5 litros" -> '5l').
function queryTokens(query) {
  const tokens = usefulTokens(query);
  for (const cap of capacityTokens(query)) {
    if (!tokens.includes(cap)) tokens.push(cap);
  }
  return tokens;
}

/**
 * Búsqueda por texto: agrupa todas las publicaciones y devuelve los grupos
 * que comparten tokens con la consulta, ordenados por coincidencias (desc).
 * Cada resultado: { group, matchScore }.
 */
function searchByText(listings, query) {
  const qTokens = queryTokens(query);
  if (!qTokens.length) return [];
  const results = [];
  for (const group of groupListings(listings || [])) {
    const hay = groupTokens(group);
    let matchScore = 0;
    for (const t of qTokens) if (hay.has(t)) matchScore++;
    if (matchScore > 0) results.push({ group, matchScore });
  }
  results.sort((a, b) => b.matchScore - a.matchScore);
  return results;
}

/**
 * Juicio de un link pegado: busca la publicación por URL exacta.
 * Si no está: { found:false }.
 * Si está: la evalúa contra su historial y rankea su grupo completo, para que
 * si el link es caro, `best` apunte a la mejor opción (que será otra).
 */
function judgeLink(listings, histories, url) {
  const all = listings || [];
  const listing = all.find((l) => l.url === url);
  if (!listing) return { found: false };

  const map = histories || {};
  const evaluation = evaluate(listing, map[extractKey(listing)] || []);

  const group = groupListings(all).find((g) => g.listings.includes(listing));
  const ranking = rankListings(group ? group.listings : [listing], map);

  return {
    found: true,
    listing,
    evaluation,
    best: ranking.best,
    alternatives: ranking.alternatives,
  };
}

/**
 * Recomendación por necesidad: interpreta presupuesto y palabras, busca por
 * esas palabras y, por grupo, rankea SOLO lo que cabe en el presupuesto.
 * Si hay presupuesto y nada cabe: { need, results: [], noneWithinBudget: true }.
 */
function recommendByNeed(listings, histories, needText) {
  const need = parseNeed(needText);
  const map = histories || {};
  const found = searchByText(listings || [], need.keywords.join(' '));

  const results = [];
  for (const { group } of found) {
    let candidates = group.listings;
    if (need.budget !== null) {
      candidates = candidates.filter((l) => totalPrice(l) <= need.budget);
    }
    if (!candidates.length) continue;
    const ranking = rankListings(candidates, map);
    if (!ranking.best) continue;
    results.push({
      group,
      best: ranking.best,
      alternatives: ranking.alternatives,
      evaluation: ranking.best, // el veredicto de la mejor ya viene de rankListings
    });
  }

  return {
    need,
    results,
    noneWithinBudget: need.budget !== null && results.length === 0,
  };
}

module.exports = { parseNeed, searchByText, judgeLink, recommendByNeed };
