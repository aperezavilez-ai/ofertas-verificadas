'use strict';

// Almacén de observaciones — Ofertas Verificadas
// El corazón del veredicto es el HISTORIAL PROPIO: cada vez que una
// fuente trae una publicación, su precio total puesto en casa se guarda
// como observación del día. Con los días acumulados se construye la
// ventana de 30 días que consume src/verdict.js.
//
// Esta es la implementación en memoria + archivo JSON con la misma
// forma que el schema de Supabase (schema.sql: listings,
// price_observations). Al conectar Supabase, esta interfaz se mantiene
// y solo cambia el respaldo.

const fs = require('fs');
const { extractKey } = require('./matching');
const { totalPrice } = require('./verdict');

function dayString(date) {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
}

function daysBetween(a, b) {
  const ms = 24 * 60 * 60 * 1000;
  const da = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate());
  const db = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
  return Math.round((db - da) / ms);
}

function createStore(initial) {
  const state = initial || { listings: {}, observations: [] };
  // listings: { [claveInterna]: listing } — claveInterna = store + '::' + key
  // observations: [{ listingKey, total, date: 'YYYY-MM-DD' }]

  function listingKeyOf(listing) {
    return listing.store + '::' + extractKey(listing);
  }

  return {
    state,

    // Guarda las publicaciones vistas y una observación por publicación
    // y día (si el mismo día ya se observó esa publicación, se actualiza
    // su total al más reciente del día; no se duplica).
    recordListings(listings, now) {
      const when = now || new Date();
      const date = dayString(when);
      let added = 0;
      for ( const listing of listings || []) {
        const lk = listingKeyOf(listing);
        state.listings[lk] = listing;
        const total = totalPrice(listing);
        const existing = state.observations.find((o) => o.listingKey === lk && o.date === date);
        if (existing) existing.total = total;
        else { state.observations.push({ listingKey: lk, total, date }); added++; }
      }
      return added;
    },

    // Historial en el formato de verdict.evaluate: [{ total, day }]
    // day = días atrás desde `now`. Solo observaciones de ESA publicación.
    historyFor(listing, now) {
      const when = now || new Date();
      const lk = listingKeyOf(listing);
      return state.observations
        .filter((o) => o.listingKey === lk)
        .map((o) => ({ total: o.total, day: daysBetween(new Date(o.date + 'T00:00:00Z'), when) }))
        .filter((h) => h.day >= 0)
        .sort((a, b) => b.day - a.day);
    },

    // Historiales por clave de producto (para verdict.rankListings):
    // { [key]: [{ total, day }] } combinando las publicaciones del mismo
    // producto canónico dentro de la misma tienda... NO: el historial es
    // POR PUBLICACIÓN. rankListings indexa por extractKey(listing); aquí
    // se entrega, por clave canónica, el historial de la publicación más
    // observada de ese producto (la referencia más sólida disponible).
    historiesByProductKey(now) {
      const when = now || new Date();
      const byKey = {};
      for (const lk of Object.keys(state.listings)) {
        const listing = state.listings[lk];
        const key = extractKey(listing);
        const hist = this.historyFor(listing, when);
        if (!byKey[key] || hist.length > byKey[key].length) byKey[key] = hist;
      }
      return byKey;
    },

    saveToFile(path) {
      fs.writeFileSync(path, JSON.stringify(state, null, 2), 'utf8');
    },
  };
}

function loadStoreFromFile(path) {
  const raw = fs.readFileSync(path, 'utf8');
  return createStore(JSON.parse(raw));
}

module.exports = { createStore, loadStoreFromFile, dayString, daysBetween };
