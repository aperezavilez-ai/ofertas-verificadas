'use strict';

// Panel de fuentes — Ofertas Verificadas (orden de construcción, punto 7)
// Una fuente caída se VE, no se disimula: este módulo clasifica la salud de
// cada tienda desde su último registro de sincronización (tabla source_status).
// Umbrales declarados: al día < 6 h, retrasada < 24 h, caída >= 24 h o error.

const HOUR = 3600 * 1000;

/**
 * statuses: [{ store, lastSyncAt (ISO), lastStatus ('ok'|'error'), lastError, products }]
 * now: Date o ISO (parámetro para que la clasificación sea determinista).
 * Devuelve { rows: [{store, health, hoursAgo, lastStatus, lastError, products}], summary }
 * health: 'AL_DIA' | 'RETRASADA' | 'CAIDA' | 'SIN_DATOS'
 */
function sourceHealth(statuses, now) {
  const nowMs = now ? new Date(now).getTime() : Date.now();
  const rows = (statuses || []).map((s) => {
    if (!s.lastSyncAt) {
      return { store: s.store, health: 'SIN_DATOS', hoursAgo: null,
               lastStatus: s.lastStatus || null, lastError: s.lastError || null,
               products: s.products || 0 };
    }
    const hoursAgo = Math.max(0, (nowMs - new Date(s.lastSyncAt).getTime()) / HOUR);
    let health;
    if (s.lastStatus === 'error' || hoursAgo >= 24) health = 'CAIDA';
    else if (hoursAgo >= 6) health = 'RETRASADA';
    else health = 'AL_DIA';
    return { store: s.store, health, hoursAgo: Math.round(hoursAgo * 10) / 10,
             lastStatus: s.lastStatus || null, lastError: s.lastError || null,
             products: s.products || 0 };
  });
  const summary = { total: rows.length, alDia: 0, retrasadas: 0, caidas: 0, sinDatos: 0 };
  for (const r of rows) {
    if (r.health === 'AL_DIA') summary.alDia++;
    else if (r.health === 'RETRASADA') summary.retrasadas++;
    else if (r.health === 'CAIDA') summary.caidas++;
    else summary.sinDatos++;
  }
  return { rows, summary };
}

module.exports = { sourceHealth };
