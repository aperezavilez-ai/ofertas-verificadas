# Ofertas Verificadas — núcleo interno

El corazón de la app, en Node puro (sin dependencias, CommonJS): adaptador de
fuentes, motor de emparejamiento, motor de veredicto y buscador. Sin tiendas conectadas
todavía — las dependencias externas (altas de afiliado, APIs, WhatsApp) entran
al final, por adaptador, sin tocar este núcleo.

Plan: `~/workspace/goals/app-de-ofertas-verificadas-con-veredicto-de-compra/files/plan-mvp.md`

## Piezas

- `schema.sql` — Esquema Supabase/Postgres: `stores`, `sellers`,
  `canonical_products`, `listings`, `price_observations` (el historial propio,
  activo del negocio), `price_alerts`, `affiliate_clicks`, `source_status`.
- `src/adapter.js` — `validateListing(raw)`: normaliza cualquier publicación
  externa al formato interno único. Dato ausente = `null`, jamás inventado.
  Lanza error con la lista de obligatorios faltantes (store, title, price, url).
- `src/matching.js` — `normalizeText`, `extractKey`, `groupListings`: agrupa el
  mismo producto entre tiendas (brand+model = certeza alta), separa variantes
  (64gb ≠ 128gb) y nunca fusiona en silencio un emparejamiento débil (baja).
- `src/verdict.js` — `median`, `totalPrice`, `evaluate`, `rankListings`:
  veredicto determinista (COMPRA_AHORA / ESPERA / NO_CONVIENE / SIN_HISTORIAL)
  contra la mediana del historial propio de 30 días y el precio total puesto en
  casa, con detector de descuento falso, vendedor riesgoso y sospecha de clon,
  más la puntuación «La mejor compra» (0–100) con desglose visible.
- `src/search.js` — `parseNeed`, `searchByText`, `judgeLink`,
  `recommendByNeed`: el buscador de 3 entradas del plan (sección 3). Texto:
  agrupa y ordena grupos por tokens coincidentes. Link pegado: lo evalúa y
  rankea su grupo, así si es caro la mejor compra apunta a otra publicación.
  Necesidad en palabras: extrae presupuesto («máximo $8,000», «hasta X pesos»…)
  y palabras clave, y solo recomienda lo que cabe en el presupuesto — si nada
  cabe, lo declara (`noneWithinBudget`), no rellena.
- `scripts/demo.js` — genera `demo.html` corriendo los motores reales sobre un
  set fabricado: búsqueda por texto con su tarjeta de veredicto, juicio de un
  link caro y recomendación por necesidad. La página lleva arriba el aviso
  «DATOS DE PRUEBA — mecanismo en demostración, no son ofertas reales» y todos
  sus números salen de los motores, ninguno está escrito a mano.

## Correr las baterías y el demo

```bash
node test/bateria.js    # núcleo: emparejamiento + veredicto (9 casos)
node test/busqueda.js   # buscador: texto, link y necesidad (6 casos)
node scripts/demo.js    # regenera demo.html
```

Imprimen PASS/FAIL por caso y un resumen X/X; salen con código 1 si algo falla.

## Nota honesta

Las baterías y el demo usan **datos fabricados, declarados como tales** en el
encabezado de cada archivo. Prueban que el mecanismo (agrupar, calcular, juzgar, buscar) funciona;
**no** prueba el mercado. La app solo se declara «funcionando» tras el juicio en
vivo con fuentes reales conectadas (los 5 puntos del plan).

## Alertas, fuentes y pantallas (2026-11-30)

- `src/alerts.js` — alertas internas: detecta la bajada al precio objetivo y deja el aviso `LISTA_PARA_ENVIAR` con entrega `PENDIENTE_CANAL_EXTERNO` (WhatsApp es dependencia externa, al final). Anti-duplicado: no repite al mismo precio; sí si baja más.
- `src/sources.js` — panel de fuentes: clasifica cada tienda AL_DIA (<6 h), RETRASADA (<24 h), CAIDA (>=24 h o error) o SIN_DATOS. Una fuente caída se ve, no se disimula.
- `scripts/app-demo.js` → `app.html` — pantallas de la MVP (Inicio, Resultado, Juicio de link, Ficha con historial, Mis alertas, Fuentes) generadas corriendo los motores reales sobre datos fabricados declarados.
- Baterías: `node test/bateria.js` (9) · `node test/busqueda.js` (6) · `node test/alertas.js` (5).
