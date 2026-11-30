# Plan cerrado de la MVP — App de ofertas verificadas con veredicto de compra

Aprobado por Luis el 2026-11-29. Buscador y veredicto son el corazón del producto (corrección del mismo día: no es un feed de ofertas).

## 1. Posicionamiento (una sola recomendación, sin menú)

No competimos como otra tienda ni como dropshipping clásico con cobro propio.
Competimos como **el experto que decide por el usuario**: «No busques ofertas. Pregunta qué comprar.»

- Sin inventario, sin tocar el dinero del cliente: la compra se cierra en la tienda real.
- Ingreso: comisión de afiliado por venta atribuida.
- Diferencia defendible: Mercado Libre o Amazon jamás dirán «no me compres hoy; está mejor en otra tienda o mañana baja». Nosotros sí, porque ganamos igual en cualquier tienda.

## 2. Modelo legal y de fuentes

- **Fuentes de la MVP:** Mercado Libre México (arranque). Preparadas desde el día uno: Amazon México (Amazon Associates) y AliExpress Affiliate; entran en cuanto salga cada alta de afiliado a nombre de Luis.
- **Trámite previo real (Fase 0):** alta y aprobación en cada programa de afiliados. Sin aprobación no hay comisión, aunque el enlace funcione. Esto va antes de construir la ingesta automática de cada tienda.
- **Aviso en la app:** «Precio sujeto a cambio en la tienda; la compra, el envío y la garantía son del vendedor». Divulgación de enlace de afiliado visible.

## 3. El buscador (corazón, parte 1)

Tres entradas, una sola salida:

1. **Texto exacto:** «freidora de aire 5 litros», «iPhone 13 128».
2. **Link pegado:** el usuario pega un enlace de Mercado Libre/Amazon y la app lo juzga y busca el mismo producto en las demás tiendas.
3. **Necesidad en palabras:** «laptop para secundaria, máximo $8,000» → la app interpreta uso y presupuesto, los convierte en especificaciones mínimas y recomienda el modelo concreto.

Comportamiento obligatorio:

- Busca el mismo producto en **todas las tiendas conectadas a la vez**.
- **Agrupa duplicados:** el mismo artículo con títulos distintos es un solo producto; las variantes (capacidad, color, memoria) se separan, nunca se mezclan en el precio.
- Emparejamiento por marca + modelo + especificaciones clave (y código/GTIN cuando la tienda lo dé); si la certeza del emparejamiento es baja, el producto se muestra aparte y marcado, nunca fusionado en silencio.
- La salida **no** es una lista de 40 resultados: es **una recomendada («La mejor compra») + máximo 2 alternativas**, cada una con su motivo en una frase («la más barata, pero tarda 18 días y el vendedor es nuevo»).

## 4. El veredicto (corazón, parte 2)

Todo veredicto sale de datos guardados por la propia app, nunca de texto generado sin respaldo:

- **Historial propio:** cada precio observado se guarda con fecha; la referencia es la **mediana de los últimos 30 días** de ese producto (con menos de 7 días de historial, el veredicto se declara «historial insuficiente» y solo compara entre tiendas — no se inventa descuento).
- **Precio real puesto en casa:** precio + envío (+ importación si aplica), con fecha estimada de entrega al código postal del usuario.
- **Descuento real:** contra la mediana de 30 días, **no** contra el precio tachado del vendedor.

Reglas del veredicto (deterministas, auditables):

- **COMPRA AHORA:** precio total ≤ mediana 30 días − 10 %, vendedor confiable y entrega aceptable.
- **ESPERA:** precio total por encima de la mediana, o el historial del propio producto muestra caídas repetidas en ventas especiales cercanas; se dice el motivo y, si el historial lo respalda, el ahorro observado en caídas anteriores (sin prometer fecha ni monto futuro).
- **NO CONVIENE:** descuento anunciado falso (el real contra mediana es menor al 5 %), vendedor riesgoso, señales de clon o especificaciones que no coinciden con el modelo real.

Puntuación «La mejor compra» (0–100, visible con su desglose):

- Precio total puesto en casa: 35
- Descuento real contra mediana: 25
- Reputación del vendedor / tienda oficial: 20
- Tiempo de entrega: 10
- Facilidad de devolución: 10

Detector de engaños activo en cada ficha: descuento inflado, clon, vendedor nuevo sin historial vendiendo muy por debajo del mercado, y especificaciones inconsistentes.

## 5. Pantallas de la MVP

1. **Inicio:** buscador protagonista + ofertas verificadas del día (solo las que pasan el veredicto COMPRA AHORA).
2. **Resultado de búsqueda:** tarjeta de veredicto arriba, La mejor compra, 2 alternativas, gráfica de historial de precio.
3. **Ficha de producto:** historial 30 días, comparación entre tiendas, desglose de la puntuación, botón Comprar (checkout oficial con enlace de afiliado).
4. **Mis alertas:** precio objetivo por producto; aviso por notificación y WhatsApp cuando baja.
5. **Categorías de entrada:** tecnología y hogar (donde más varía el precio y más descuentos falsos hay). El resto se abre después con la misma máquina.

## 6. Datos e ingesta

- Next.js + Supabase + Vercel (la pila que Luis ya usa).
- Proceso automático de actualización de precios varias veces al día; oferta caducada o sin stock sale sola del feed.
- Tablas base: productos (canónicos), publicaciones por tienda, observaciones de precio (historial), vendedores, alertas de usuario, clics de afiliado.
- La base de historial es el activo del negocio: crece a diario y no se puede copiar de un día para otro.

## 7. Crecimiento

- Cada oferta COMPRA AHORA verificada se convierte en contenido corto (TikTok/Shorts) generado desde los datos reales de la detección: producto, descuento real e historial. Sin datos, no hay video.
- Canal de alertas por WhatsApp desde la MVP (es donde se mueve la compra en México).

## 8. Juicio en vivo de la MVP (así se cierra, no con la suite)

1. Buscar un producto real y ver La mejor compra con su desglose.
2. Pegar un link caro y que el veredicto lo detecte y encuentre la mejor opción.
3. Un descuento falso conocido queda marcado NO CONVIENE con su motivo.
4. Una alerta de precio objetivo llega por WhatsApp al bajar el precio.
5. Un clic en Comprar aterriza en el checkout oficial con el enlace de afiliado.

## 9. Fuera de alcance de la MVP

- Cobro propio / dropshipping con pedido al proveedor (responsabilidad legal del vendedor: descartado por decisión del 2026-11-29).
- Categorías fuera de tecnología y hogar.
- App nativa de tienda: arranca web/PWA.
