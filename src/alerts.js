'use strict';

// Alertas internas — Ofertas Verificadas (plan MVP, secciones 5 y 6)
// Este motor SOLO detecta y prepara el aviso: «bajó a tu precio objetivo».
// El canal de salida (WhatsApp API / push) es dependencia externa y va al
// final: aquí el aviso queda en estado LISTA_PARA_ENVIAR con su texto listo.
// Nunca se marca como enviado algo que no salió.

const { extractKey } = require('./matching');
const { totalPrice } = require('./verdict');

let nextId = 1;

/**
 * Crea una alerta en memoria (la persistencia vive en price_alerts, schema.sql).
 * targetTotal: precio total puesto en casa al que el usuario quiere ser avisado.
 */
function createAlert({ productKey, targetTotal, channel }) {
  if (!productKey) throw new Error('createAlert: falta productKey');
  if (typeof targetTotal !== 'number' || !(targetTotal > 0)) {
    throw new Error('createAlert: targetTotal debe ser un número positivo');
  }
  return {
    id: nextId++,
    productKey,
    targetTotal,
    channel: channel || 'whatsapp', // canal deseado; su conexión es externa
    status: 'ACTIVA',
    notifiedTotal: null,
    notifiedAt: null,
  };
}

/**
 * Revisa las alertas contra las publicaciones actuales.
 * Dispara cuando alguna publicación del producto (misma clave de
 * emparejamiento) tiene total puesto en casa <= targetTotal.
 * Anti-duplicado: si ya se avisó a un total igual o menor, no se repite;
 * solo vuelve a disparar si el precio baja AÚN MÁS que el último aviso.
 * Devuelve [{ alert, listing, total, message, delivery }] donde delivery
 * queda 'PENDIENTE_CANAL_EXTERNO' — honesto: el aviso está listo, no enviado.
 */
function checkAlerts(alerts, listings) {
  const triggered = [];
  for (const alert of alerts || []) {
    if (alert.status !== 'ACTIVA') continue;
    let best = null;
    for (const listing of listings || []) {
      if (extractKey(listing) !== alert.productKey) continue;
      const total = totalPrice(listing);
      if (total <= alert.targetTotal && (!best || total < best.total)) {
        best = { listing, total };
      }
    }
    if (!best) continue;
    if (alert.notifiedTotal !== null && alert.notifiedTotal <= best.total) continue;

    alert.notifiedTotal = best.total;
    alert.notifiedAt = new Date().toISOString();
    triggered.push({
      alert,
      listing: best.listing,
      total: best.total,
      message:
        'Bajó a tu precio: ' + (best.listing.title || 'tu producto') +
        ' está en $' + best.total.toLocaleString('es-MX') +
        ' puesto en casa (tu objetivo: $' + alert.targetTotal.toLocaleString('es-MX') + ').',
      delivery: 'PENDIENTE_CANAL_EXTERNO',
      status: 'LISTA_PARA_ENVIAR',
    });
  }
  return triggered;
}

module.exports = { createAlert, checkAlerts };
