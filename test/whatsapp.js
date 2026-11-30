'use strict';

// BATERÍA DEL CANAL WHATSAPP — Ofertas Verificadas
// Sin credenciales reales: el envío se prueba con un fetch inyectado
// (fabricado) que imita la respuesta de la Cloud API de Meta. Ningún
// mensaje real sale de esta batería. La conexión viva se prueba cuando
// exista el número emisor y el token de WhatsApp Business.

const assert = require('assert');
const wa = require('../src/whatsapp');
const { createAlert, checkAlerts } = require('../src/alerts');
const { validateListing } = require('../src/adapter');
const { extractKey } = require('../src/matching');

function makeTriggered() {
  const listing = validateListing({
    store: 'Mercado Libre',
    title: 'Freidora de aire Ninja AF101 5 litros',
    price: 1199, shipping: 0,
    url: 'https://articulo.mercadolibre.com.mx/MLM-1-_JM?matt_tool=98446603&matt_word=banuelosromina20230122234530',
    seller: { name: 'Ninja México', reputation: 95, official: true },
    deliveryDays: 3, returnsDays: 30,
    specs: { brand: 'Ninja', model: 'AF101' }, brand: 'Ninja', model: 'AF101',
  });
  const alert = createAlert({ productKey: extractKey(listing), targetTotal: 1300 });
  const out = checkAlerts([alert], [listing]);
  assert.strictEqual(out.length, 1);
  return out[0];
}

const tests = [
  ['arma el mensaje de plantilla con producto, total, objetivo y link firmado', () => {
    const t = makeTriggered();
    const msg = wa.buildTemplateMessage(t, '+52 1 555 123 4567');
    assert.strictEqual(msg.messaging_product, 'whatsapp');
    assert.strictEqual(msg.to, '5215551234567');
    assert.strictEqual(msg.template.name, 'alerta_de_precio');
    const params = msg.template.components[0].parameters.map((p) => p.text);
    assert.strictEqual(params[0], 'Freidora de aire Ninja AF101 5 litros');
    assert.strictEqual(params[1], '$1,199');
    assert.strictEqual(params[2], '$1,300');
    assert.ok(params[3].indexOf('matt_word=banuelosromina20230122234530') !== -1);
  }],
  ['sin credenciales se niega con SIN_CANAL declarado', async () => {
    const t = makeTriggered();
    await wa.sendAlert(t, { to: '5215551234567' }).then(
      () => { throw new Error('debió rechazar sin canal'); },
      (e) => { assert.strictEqual(e.code, 'SIN_CANAL'); }
    );
  }],
  ['con credenciales (fetch inyectado) envía y devuelve el id del mensaje', async () => {
    const t = makeTriggered();
    const fakeFetch = async (url, opts) => {
      assert.ok(url.indexOf('graph.facebook.com') !== -1);
      assert.ok(url.indexOf('/521234567890/messages') !== -1 || url.indexOf('/messages') !== -1);
      assert.strictEqual(opts.headers.Authorization, 'Bearer TOKEN_DE_PRUEBA');
      const body = JSON.parse(opts.body);
      assert.strictEqual(body.type, 'template');
      return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.PRUEBA123' }] }) };
    };
    const out = await wa.sendAlert(t, {
      accessToken: 'TOKEN_DE_PRUEBA', phoneNumberId: '521234567890',
      to: '5215551234567', fetchImpl: fakeFetch,
    });
    assert.strictEqual(out.sent, true);
    assert.strictEqual(out.messageId, 'wamid.PRUEBA123');
    assert.strictEqual(out.delivery, 'ENVIADO_WHATSAPP');
  }],
  ['si la API responde error, NO se marca enviado (API_ERROR con status)', async () => {
    const t = makeTriggered();
    const fakeFetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
    await wa.sendAlert(t, {
      accessToken: 'TOKEN_MALO', phoneNumberId: '521234567890',
      to: '5215551234567', fetchImpl: fakeFetch,
    }).then(
      () => { throw new Error('debió rechazar con API_ERROR'); },
      (e) => { assert.strictEqual(e.code, 'API_ERROR'); assert.strictEqual(e.status, 401); }
    );
  }],
  ['sin número destino se niega con SIN_DESTINO', async () => {
    const t = makeTriggered();
    await wa.sendAlert(t, { accessToken: 'X', phoneNumberId: 'Y' }).then(
      () => { throw new Error('debió rechazar sin destino'); },
      (e) => { assert.strictEqual(e.code, 'SIN_DESTINO'); }
    );
  }],
];

(async () => {
  let pass = 0;
  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('PASS  ' + name); }
    catch (e) { console.log('FAIL  ' + name + ' -> ' + e.message); process.exitCode = 1; }
  }
  console.log('\nBatería WhatsApp: ' + pass + '/' + tests.length + ' PASS');
})();
