'use strict';

// Cazador Universal — Ofertas Verificadas
// El modo automático aprobado por Luis (2026-12-07): la plataforma
// trabaja sola. En cada ronda:
//   1. Pregunta lo mismo a TODAS las fuentes conectadas (adaptadores
//      de tiendas oficiales y el lector de web pública envuelto como
//      fuente), cada una por su vía legal.
//   2. Junta además las publicaciones sueltas (links que los usuarios
//      pegaron de redes sociales o de la web).
//   3. Guarda cada precio en el historial propio (src/store.js).
//   4. Agrupa el mismo producto venga de donde venga y lo juzga con el
//      motor de veredicto contra su historial de 30 días.
//   5. Publica las «ofertas del día»: solo grupos cuya mejor compra el
//      motor marca COMPRA_AHORA. Nada entra por la puerta de atrás.
//
// Una fuente que falla NO tumba la ronda: queda declarada con su error
// (SIN_CREDENCIALES, FUENTE_BLOQUEADA, ROBOTS_NO_PERMITE...) en el
// reporte de fuentes. El cazador nunca inventa una fuente sana.

const { groupListings } = require('./matching');
const { rankListings } = require('./verdict');

/**
 * Envuelve el lector de web pública como una fuente más del cazador:
 * caza los productos de una lista de páginas públicas vigiladas.
 * urlsByQuery: { [consulta]: [url, ...] }
 */
function webSource(readPublicProduct, urlsByQuery) {
  return {
    name: 'Web pública',
    async search(query) {
      const urls = (urlsByQuery && urlsByQuery[query]) || [];
      const out = [];
      for (const url of urls) out.push(await readPublicProduct(url));
      return out;
    },
  };
}

/**
 * Corre una ronda de caza.
 * input: {
 *   sources: [{ name, search(query) -> Promise<listing[]> }],
 *   queries: [string],
 *   store:   almacén de src/store.js,
 *   extraListings: [listing],   // links pegados por usuarios, ya validados
 *   now: Date
 * }
 * returns: {
 *   ofertasDelDia: [{ key, certainty, best, alternatives }],
 *   grupos: número de grupos formados,
 *   observados: número de publicaciones guardadas en el historial,
 *   fuentes: [{ name, estado, detalle }]  // estado 'OK' o el código del error
 * }
 */
async function runSweep(input) {
  const sources = (input && input.sources) || [];
  const queries = (input && input.queries) || [];
  const store = input && input.store;
  const now = (input && input.now) || new Date();
  if (!store) throw new Error('runSweep necesita el almacén (src/store.js).');

  const collected = [];
  const fuentes = [];
  for (const source of sources) {
    let estado = 'OK';
    let detalle = null;
    for (const query of queries) {
      try {
        const listings = await source.search(query);
        for (const l of listings || []) collected.push(l);
      } catch (e) {
        estado = e.code || 'ERROR';
        detalle = e.message;
        break; // la fuente se declara con su error; la ronda sigue con las demás
      }
    }
    fuentes.push({ name: source.name, estado, detalle });
  }
  for (const l of (input && input.extraListings) || []) collected.push(l);

  const observados = store.recordListings(collected, now);
  const histories = store.historiesByProductKey(now);

  const ofertasDelDia = [];
  const groups = groupListings(collected);
  for (const group of groups) {
    const ranked = rankListings(group.listings, histories);
    if (ranked.best && ranked.best.verdict === 'COMPRA_AHORA') {
      ofertasDelDia.push({
        key: group.key,
        certainty: group.certainty,
        best: ranked.best,
        alternatives: ranked.alternatives,
      });
    }
  }
  // Las mejores primero: mayor score manda.
  ofertasDelDia.sort((a, b) => b.best.score - a.best.score);

  return { ofertasDelDia, grupos: groups.length, observados, fuentes };
}

module.exports = { runSweep, webSource };
