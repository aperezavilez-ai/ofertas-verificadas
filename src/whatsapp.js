'use strict';

// Canal de salida por WhatsApp — Ofertas Verificadas
// Envía las alertas que el motor interno (src/alerts.js) deja en estado
// LISTA_PARA_ENVIAR, usando la WhatsApp Business Platform (Cloud API
// de Meta). Estado: LISTO PARA CREDENCIALES. Sin token o sin número
// emisor configurado, se niega con el error declarado SIN_CANAL —
// jamás marca como enviado algo que no salió.
//
// Plantilla de mensaje requerida en Meta (a crear cuando se conecte):
//   Nombre: alerta_de_precio (es_MX, categoría UTILIDAD)
//   Cuerpo: «Bajó a tu precio: {{1}} está en {{2}} puesto en casa
//            (tu objetivo: {{3}}). Ver: {{4}}»
//   {{1}} título del producto · {{2}} total con $ · {{3}} objetivo con $
//   {{4}} enlace de la publicación (ya firmado con la etiqueta de afiliado)

const GRAPH_BASE = 'https://graph.facebook.com/v21.0';

function money(n) {
  return '$' + Number(n).toLocaleString('es-MX');
}

function noChannelError() {
  const e = new Error('SIN_CANAL: falta el access token o el phone_number_id de WhatsApp Business (canal externo aún no conectado).');
  e.code = 'SIN_CANAL';
  return e;
}

/**
 * Arma el cuerpo de la petición a la Cloud API para una alerta disparada.
 * triggered: objeto de checkAlerts() en src/alerts.js.
 * to: número destino con código de país, solo dígitos (ej. 5215500000000).
 */
function buildTemplateMessage(triggered, to) {
  const listing = triggered.listing || {};
  return {
    messaging_product: 'whatsapp',
    to: String(to).replace(/\D/g, ''),
    type: 'template',
    template: {
      name: 'alerta_de_precio',
      language: { code: 'es_MX' },
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: String(listing.title || 'tu producto') },
            { type: 'text', text: money(triggered.total) },
            { type: 'text', text: money(triggered.alert.targetTotal) },
            { type: 'text', text: String(listing.url || '') },
          ],
        },
      ],
    },
  };
}

/**
 * Envía una alerta disparada por WhatsApp.
 * options: { accessToken, phoneNumberId, to, fetchImpl }
 * Devuelve { sent: true, messageId, delivery: 'ENVIADO_WHATSAPP' }.
 * Sin credenciales lanza Error .code='SIN_CANAL'; si la API responde
 * error, lanza Error .code='API_ERROR' con .status — el aviso NO se da
 * por enviado en ningún otro caso.
 */
async function sendAlert(triggered, options) {
  const opts = options || {};
  if (!opts.accessToken || !opts.phoneNumberId) throw noChannelError();
  if (!opts.to) {
    const e = new Error('Falta el número destino (to) para enviar la alerta.');
    e.code = 'SIN_DESTINO';
    throw e;
  }
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    const e = new Error('Sin implementación de fetch disponible (se requiere Node 18+).');
    e.code = 'SIN_FETCH';
    throw e;
  }
  const url = GRAPH_BASE + '/' + opts.phoneNumberId + '/messages';
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + opts.accessToken,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(buildTemplateMessage(triggered, opts.to)),
  });
  if (!res || !res.ok) {
    const status = res ? res.status : null;
    const e = new Error('La API de WhatsApp respondió ' + status + ' al enviar la alerta.');
    e.code = 'API_ERROR';
    e.status = status;
    throw e;
  }
  const data = await res.json();
  const messageId = (data && Array.isArray(data.messages) && data.messages[0] && data.messages[0].id) || null;
  return { sent: true, messageId, delivery: 'ENVIADO_WHATSAPP' };
}

module.exports = { buildTemplateMessage, sendAlert };
