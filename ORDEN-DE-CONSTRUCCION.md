# Orden de construcción — interno primero, dependencias externas al final

Ordenado por Luis el 2026-11-30: «puedes avanzar dejando al final las dependencias externas».
La Fase 0 (alta de afiliado) deja de ser puerta de entrada: corre en paralelo como trámite de Luis y solo se conecta al final.

## Principio

Todo lo que es nuestro se construye y se prueba sin esperar a nadie.
Cada tienda externa entra por un **adaptador** con un contrato único; la app no sabe ni le importa de qué tienda viene un producto. Conectar una tienda al final = escribir su adaptador, sin tocar el resto.

## Contrato único de adaptador (por tienda)

Toda fuente entrega el mismo formato, o no entra:

- producto: título, marca, modelo, especificaciones clave, variante
- publicación: tienda, vendedor, reputación, URL, stock
- precio: precio, envío, moneda, fecha de observación
- entrega: días estimados, devolución (sí/no y plazo)

Si un dato no existe en la fuente, va vacío y el veredicto lo declara («sin dato de devolución»), nunca lo rellena.

## Lo que se construye ahora (interno, sin dependencias)

1. **Base de datos** (Supabase): productos canónicos, publicaciones por tienda, observaciones de precio (historial), vendedores, alertas, clics. Según el modelo del plan.
2. **Motor de emparejamiento:** agrupa el mismo producto entre tiendas por marca + modelo + especificaciones; variantes separadas; emparejamiento dudoso se marca, no se fusiona.
3. **Motor de veredicto:** las reglas deterministas del plan (Compra ahora / Espera / No conviene contra mediana de 30 días, precio total puesto en casa, detector de descuento falso y de vendedor riesgoso) + puntuación «La mejor compra» con desglose.
4. **Buscador:** las 3 entradas (texto, link pegado, necesidad en palabras → especificaciones y presupuesto) sobre los datos ya guardados.
5. **Pantallas:** inicio, resultado con tarjeta de veredicto, ficha con gráfica de historial, mis alertas.
6. **Alertas internas:** el motor detecta «bajó a tu precio objetivo» y deja el aviso listo; el canal de salida es dependencia externa (punto final).
7. **Panel de fuentes:** pantalla interna que muestra qué tiendas están conectadas, cuándo se actualizó cada una y con qué datos — para que una fuente caída se vea, no se disimule.

## Batería interna (prueba del mecanismo, no del mercado)

El veredicto y el emparejamiento se prueban con **datos de prueba declarados como tales** (historiales fabricados para el examen: un descuento real, uno falso, un vendedor riesgoso, un producto duplicado en 3 tiendas). Esto prueba que el mecanismo calcula bien; **no** se presenta como ofertas reales ni va a la app pública. El juicio del mercado sigue siendo el de 5 puntos del plan, en vivo y con fuentes reales, cuando los adaptadores se conecten.

## Dependencias externas — TODAS al final, en este orden

1. **Alta de afiliado en Mercado Libre** (trámite de Luis, en curso en paralelo) → adaptador Mercado Libre + generador de enlaces de afiliado.
2. **WhatsApp Business API** (número + aprobación de Meta) → salida de las alertas ya construidas.
3. **Amazon Associates y AliExpress Affiliate** (altas posteriores) → un adaptador por tienda, sin tocar el núcleo.

## Regla de cierre

La MVP se declara construida cuando la batería interna pasa completa.
Se declara **funcionando** solo tras el juicio en vivo del plan (fuentes reales conectadas). Una cosa no se vende como la otra.
