# Verificación contra main (7/12/2026)

Los mismos datos de ejemplo (`npm run datos:ejemplo`: 6 zonas, ejercicio 2025–26 completo, 2026–27 hasta hoy, base con prospectos y bajas manuales, objetivos por zona) se cargaron en modo demo en dos copias:

- main (`origin/main`, 7c74f17);
- esta rama.

Comparé pantalla por pantalla. Además corrí la analítica de main (`lib/` de 7c74f17) y la de la rama sobre el mismo `localStorage` exportado, para encontrar cliente por cliente de dónde sale cada diferencia.

## Números iguales

| Dato | main (página única) | Rama (dónde está ahora) | Valor |
|---|---|---|---|
| Archivos del día (7/12) | KPI | Cargas, franja del día | 18 |
| Neto del día (7/12) | KPI | Cargas, franja del día | $ 2.266.570 |
| Total neto / renglones | KPI | Reportes › Detalle | $ 323.915.487 · 2.647 renglones |
| Clientes en la base | KPI | Clientes | 96 |
| Bajas manuales | KPI | Clientes › Baja manual | 6 |
| Promedio mensual | KPI | Reportes › Zona, tarjeta del acumulado | $ 17.995.304,83 ($ 18,0 M) |
| Cumplimiento diciembre, Zona 15 | Tabla | Inicio y Objetivos | $ 3.235.877 · 25,0 % |
| Cumplimiento diciembre, Zona 16 | Tabla | Inicio y Objetivos | $ 1.567.274 · 21,8 % |
| Cumplimiento diciembre, Zona 17 | Tabla | Inicio y Objetivos | $ 1.412.089 · 17,4 % |
| Cumplimiento diciembre, Zona 36 | Tabla | Inicio y Objetivos | $ 2.660.262 · 23,2 % |
| Cumplimiento diciembre, Zona 39 | Tabla | Inicio y Objetivos | $ 1.058.893 · 19,6 % |
| Cumplimiento diciembre, Zona 43 | Tabla | Inicio y Objetivos | $ 1.403.087 · sin objetivo |
| Zona 15, acumulado del ejercicio | Comparativo | Reportes › Zona | $ 20.736.317 vs $ 39.311.720 (−47,3 %) |
| Zona 15, comparación real | Comparativo | Reportes › Zona | $ 20.736.317 vs $ 18.955.313 (+9,4 %) |

`summarizeRows` devuelve exactamente el mismo objeto en las dos versiones. La rama solo usa de ahí el promedio mensual: los clientes con ventas se cuentan con la clave de la regla 3.

## Números que cambian, y por qué

Todas las diferencias salen de tres reglas. Ninguna sale de un error de cálculo.

### 1. Bajas manuales fuera de inactividad (decisión del usuario, spec 5.8)

Los 6 clientes "FARMACIA ALEM" (15012, 16012, 17012, 36012, 39012, 43012, motivo "Cerró el local"):

- main: "crítico, 18 meses, último activo: –";
- rama: fuera de inactividad y alertas. Solo aparecen en Clientes › Baja manual.

### 2. Clientes con `activo = NO` en la base (spec 5.8, mismo criterio que ya usaba `summarizeInactiveByMonth`)

Los 6 clientes "FARMACIA SARMIENTO" (15013 … 43013):

- main los marcaba críticos, 18 meses;
- tres de ellos aparecían además en las caídas semestrales: Zona 39 −43,0 %, Zona 36 −39,8 %, Zona 43 −32,3 %;
- rama: chip "Inactivo (base)", sin inactividad ni alertas.

### 3. Clave de cliente con zona para los prospectos "ALTA n" (hallazgo 7)

main cruzaba ventas y base solo por número. Una compra de "ALTA 2" en la Zona 15 contaba como actividad para "ALTA 2" en todas las zonas. En los datos de ejemplo:

| Prospecto | Compras reales | main | Rama |
|---|---|---|---|
| ALTA 2 (FARMACIA PROSPECTO) en zonas 16, 17, 39 y 43 | ninguna | al día | crítico, 18 meses |
| ALTA 1 (FARMACIA NUEVA) en zonas 17 y 39 | última el 1/11 | al día | inactivo este mes (1 mes) |

### Cómo se combinan en cada número

| Número | main | Rama | Cuenta |
|---|---|---|---|
| Clientes con ventas (main: KPI; rama: Reportes › Detalle) | 86 | 92 | 86 − 2 números "ALTA" + 8 prospectos con compras (ALTA 1 en 6 zonas, ALTA 2 en 2) |
| Inactivos en el mes actual | 57 | 51 | 57 − 6 bajas − 6 inactivos de base + 6 prospectos |
| Críticos (6+ meses) | 18 | 10 | 18 − 6 − 6 + 4 prospectos ALTA 2 |
| Caídas semestrales de 30 % o más | 11 | 8 | 11 − 3 SARMIENTO |
| Activos de noviembre (sobre 84) | 60 | 56 | − 4 ALTA 2 |
| Activos de diciembre (sobre 84) | 39 | 33 | − 4 ALTA 2 − 2 ALTA 1 |

Los niveles 2 meses (9) y 3–5 meses (6) no cambian.

La rama genera 33 alertas: 10 críticas, 8 caídas, 6 altas y 9 de atención. main tenía 33 avisos automáticos con otra composición, pero en pantalla mostraba solo 6 avisos y 4 caídas.

### Inicio muestra otro indicador

main mostraba "Inactivos mes actual" (57). Inicio muestra "Inactivos 2+ meses", como pide la spec 5.2: 25 = 10 críticos + 6 altos + 9 de atención. El total del mes actual (51) sigue en Reportes › Inactividad.

## Lo que no se pudo comparar

Revaluado a precios vigentes y Líneas de seguimiento: el modo demo de main no guarda listas de precios, así que no hay contra qué comparar. En la rama se probaron con la lista de ejemplo y con pruebas unitarias (`tests/reportes.test.ts`).

## Dependencias

- `npm audit` con Next.js 15.5.29: sin críticos.
- Quedan 2 avisos, 1 alto y 1 moderado, los dos por la copia de PostCSS 8.4.31 que Next trae adentro:
  - solo procesa en el build el CSS propio de la app;
  - se arregla recién con Next.js 16, un cambio de versión mayor que queda fuera de este trabajo;
  - el PostCSS del proyecto ya está en 8.5.34.

## Pregunta abierta para Mauricio

Un prospecto que nunca compró cuenta como crítico de 18 meses. Es la regla de siempre para los clientes de la base sin compras; antes quedaba tapada por el cruce solo por número.

Si conviene que los prospectos sin ninguna compra no generen alerta, es un cambio chico en `buildInactiveClients`. No lo hice porque cambia una regla de negocio que nadie pidió cambiar.
