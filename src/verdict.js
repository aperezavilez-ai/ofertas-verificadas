'use strict';

// Motor de veredicto — Ofertas Verificadas
// Reglas deterministas y auditables (plan MVP, sección 4):
// el veredicto sale SOLO de datos guardados: historial propio de precios,
// precio total puesto en casa y reputación del vendedor.
// Nunca contra el precio tachado del vendedor.

const { extractKey } = require('./matching');

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function median(values) {
  if (!values || values.length === 0) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Precio real puesto en casa: precio + envío + importación (ausente = 0 en la suma).
function totalPrice(listing) {
  return (listing.price || 0) + (listing.shipping || 0) + (listing.importFees || 0);
}

/**
 * Evalúa una publicación contra su historial.
 * history: [{ total, day }] — day = días atrás (entero). Se usa la ventana de 30 días.
 * Devuelve { verdict, score, breakdown, realDiscountPct, median30, total,
 *            reasons[], flags[], missingData[] }.
 */
function evaluate(listing, history) {
  const total = totalPrice(listing);
  const seller = listing.seller || {};
  const reputation = (seller.reputation === undefined) ? null : seller.reputation;
  const deliveryDays = (listing.deliveryDays === undefined) ? null : listing.deliveryDays;
  const returnsDays = (listing.returnsDays === undefined) ? null : listing.returnsDays;
  const claimed = (listing.claimedDiscountPct === undefined) ? null : listing.claimedDiscountPct;

  const reasons = [];
  const flags = [];
  const missingData = [];

  const window = (history || []).filter((h) => h && typeof h.total === 'number' && h.day <= 30);
  const distinctDays = new Set(window.map((h) => h.day)).size;
  const hasHistory = distinctDays >= 7;
  const median30 = hasHistory ? median(window.map((h) => h.total)) : null;
  const realDiscountPct = (hasHistory && median30)
    ? round2(((median30 - total) / median30) * 100)
    : null;

  // --- Desglose de puntuación (0-100), visible con sus partes ---
  let precioPts;
  if (median30) {
    precioPts = clamp(35 * (median30 / total), 0, 35);
  } else {
    // Sin mediana no hay referencia de mercado: se otorga la mitad neutral
    // (17.5/35) SOLO como punto de partida declarado, no como dato real.
    precioPts = 35 * 0.5;
  }
  const descuentoPts = realDiscountPct !== null ? clamp(realDiscountPct, 0, 25) : 0;

  let vendedorPts;
  if (reputation !== null) vendedorPts = (reputation / 100) * 20;
  else { vendedorPts = 0; missingData.push('vendedor'); }

  let entregaPts;
  if (deliveryDays === null) { entregaPts = 0; missingData.push('entrega'); }
  else if (deliveryDays <= 2) entregaPts = 10;
  else if (deliveryDays <= 5) entregaPts = 8;
  else if (deliveryDays <= 10) entregaPts = 6;
  else if (deliveryDays <= 20) entregaPts = 3;
  else entregaPts = 0;

  let devolucionPts;
  if (returnsDays === null) { devolucionPts = 0; missingData.push('devolucion'); }
  else if (returnsDays >= 30) devolucionPts = 10;
  else if (returnsDays > 0) devolucionPts = 7;
  else devolucionPts = 0;

  const breakdown = {
    precio: round2(precioPts),
    descuento: round2(descuentoPts),
    vendedor: round2(vendedorPts),
    entrega: entregaPts,
    devolucion: devolucionPts,
  };
  const score = round2(breakdown.precio + breakdown.descuento + breakdown.vendedor +
                       breakdown.entrega + breakdown.devolucion);

  // --- Veredicto ---
  let verdict;
  if (!hasHistory) {
    verdict = 'SIN_HISTORIAL';
    flags.push('sin_historial');
    reasons.push('Historial insuficiente: solo hay ' + distinctDays +
      ' días de precios guardados (mínimo 7); no se declara descuento, solo comparación entre tiendas.');
    if (reputation !== null && reputation < 40) {
      flags.push('vendedor_riesgoso');
      reasons.push('Además, el vendedor tiene reputación baja (' + reputation + '/100).');
    }
  } else {
    // NO CONVIENE: cualquiera de las tres causas basta.
    if (claimed !== null && claimed >= 20 && realDiscountPct < 5) {
      flags.push('descuento_falso');
      reasons.push('Descuento falso: anuncia ' + claimed + '% pero el descuento real contra su mediana de 30 días es ' +
        realDiscountPct + '%.');
    }
    if (reputation !== null && reputation < 40) {
      flags.push('vendedor_riesgoso');
      reasons.push('Vendedor riesgoso: reputación de ' + reputation + '/100, por debajo del mínimo aceptable de 40.');
    }
    if (total < median30 * 0.5 && reputation !== null && reputation < 70) {
      flags.push('sospecha_clon');
      reasons.push('Precio sospechosamente bajo (menos de la mitad de su mediana) con un vendedor sin respaldo suficiente: posible clon.');
    }

    if (flags.includes('descuento_falso') || flags.includes('vendedor_riesgoso') || flags.includes('sospecha_clon')) {
      verdict = 'NO_CONVIENE';
    } else if (total <= median30 * 0.90 &&
               (reputation === null || reputation >= 70) &&
               (deliveryDays === null || deliveryDays <= 10)) {
      verdict = 'COMPRA_AHORA';
      reasons.push('Buen precio real: su total puesto en casa (' + total +
        ') está ' + realDiscountPct + '% por debajo de su mediana de 30 días (' + median30 + ').');
    } else {
      verdict = 'ESPERA';
      reasons.push('Su total puesto en casa (' + total +
        ') no está al menos 10% por debajo de su mediana de 30 días (' + median30 +
        '); conviene esperar una caída.');
    }
  }

  return { verdict, score, breakdown, realDiscountPct, median30, total, reasons, flags, missingData };
}

/**
 * Evalúa y ordena las publicaciones de un mismo producto.
 * historiesByKey: { [claveDeEmparejamiento]: history[] }.
 * Devuelve { best, alternatives (máx 2, con why), evaluated[] } ordenado por score.
 */
function rankListings(listings, historiesByKey) {
  const histories = historiesByKey || {};
  const evaluated = (listings || []).map((listing) => {
    const key = extractKey(listing);
    const ev = evaluate(listing, histories[key] || []);
    return Object.assign({ listing, key }, ev);
  });
  evaluated.sort((a, b) => b.score - a.score);

  const best = evaluated.length ? evaluated[0] : null;
  const rest = evaluated.slice(1);
  const alternatives = [];
  const used = new Set();

  // La más barata (por total puesto en casa), si no es la mejor.
  if (rest.length) {
    let cheapest = rest[0];
    for (const e of rest) if (e.total < cheapest.total) cheapest = e;
    alternatives.push(Object.assign({}, cheapest, { why: 'La más barata' }));
    used.add(cheapest);
  }
  // La que llega antes (menor deliveryDays con dato), si queda lugar y es otra.
  if (rest.length && alternatives.length < 2) {
    let fastest = null;
    for (const e of rest) {
      if (used.has(e)) continue;
      if (e.listing.deliveryDays === null || e.listing.deliveryDays === undefined) continue;
      if (!fastest || e.listing.deliveryDays < fastest.listing.deliveryDays) fastest = e;
    }
    if (fastest) {
      alternatives.push(Object.assign({}, fastest, { why: 'La que llega antes' }));
      used.add(fastest);
    }
  }
  // Relleno con otra opción si aún hay candidatas.
  if (rest.length && alternatives.length < 2) {
    for (const e of rest) {
      if (alternatives.length >= 2) break;
      if (!used.has(e)) {
        alternatives.push(Object.assign({}, e, { why: 'Otra opción' }));
        used.add(e);
      }
    }
  }

  return { best, alternatives, evaluated };
}

module.exports = { median, totalPrice, evaluate, rankListings };
