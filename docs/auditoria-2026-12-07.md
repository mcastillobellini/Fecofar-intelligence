# Auditoría FECOFAR Intelligence — 7 de diciembre de 2026

Revisión completa del repositorio (`main` @ `3579956`): ~4.000 líneas de TypeScript/SQL en 2 commits.

## Para qué sirve la app

Herramienta de **gerencia comercial** de FECOFAR para seguir las ventas por zona (15, 16, 17, 36, 39, 43) a lo largo del ejercicio fiscal julio–junio:

| Flujo | Qué hace hoy | Dónde |
|---|---|---|
| Parte diario | Sube el Excel de pedidos del día (hojas `PEDIDO n`), bloquea duplicados por contenido | `DashboardClient.tsx`, `lib/excel-parser.ts` |
| Consumo histórico | Importa consumos de ejercicios anteriores para comparar | `HistoricalImportModule.tsx`, `lib/historical-import-parser.ts` |
| Listas de precios | Estuchados / Hospitalarios por mes; revalúa ventas a precio vigente y da la línea terapéutica | `CargaListaPrecios.tsx`, `lib/precios.ts` |
| Base de clientes | Maestro por zona y vendedor, con bajas manuales | `ClientModule.tsx`, `parseClientBaseWorkbook` |
| Objetivos | Objetivo mensual por zona y % de cumplimiento | `DashboardClient.tsx` (historial de cargas) |
| Reportes | Zona vs. ejercicio anterior, 4 líneas terapéuticas, inactividad 2/3/6 meses, caídas semestrales ≥30 %, detalle exportable a CSV | `VentasPorZonaComparativo.tsx`, `VentasPorGrupoTerapeutico.tsx`, `lib/analytics.ts` |

Quien la usa es la gerencia comercial: carga archivos casi todos los días y mira cumplimiento, comparativos e inactividad.

## Hallazgos de código (por gravedad)

### Críticos

1. **Next.js 15.1.6 con vulnerabilidad crítica** (CVE-2025-66478, ejecución remota vía React Server Components). `npm audit` marca 10 vulnerabilidades; `xlsx@0.18.5` no tiene arreglo en npm (SheetJS se distribuye desde su CDN). Hay que actualizar antes de publicar en cualquier lado.
2. **Una segunda persona no va a ver nada.** Todas las lecturas filtran por usuario: `fetchAllFromSupabase` pide `importaciones` y `registros_comerciales` con `user_id` = el usuario logueado, igual que base de clientes, objetivos y listas de precios (`lib/precios.ts`). Pero `importaciones.file_hash` es único en toda la base. Resultado: quien entre con otra cuenta ve el dashboard vacío y, si sube el mismo archivo, la app le dice "ya fue cargado". El README habla de una base compartida; el código hoy es una base por usuario. Hay que decidir cuál es el modelo antes de sumar gente.
3. **Las fechas leídas de Supabase se corren un día hacia atrás** (comprobado con la zona horaria de Argentina). Las columnas `fecha` y `fecha_carga` vuelven como `'2026-08-01'`; `new Date('2026-08-01')` es medianoche UTC, o sea 31/07 a las 21 h en Argentina, y `monthKey`/`dayKey` (`lib/utils.ts`) las cuentan en el mes anterior. Lo recién importado en la sesión no tiene el problema (se arma con hora local); aparece al recargar.
   - **Objetivos:** "Vendido" por zona agrupa por `dayKey(operationDate)`. El consumo histórico usa el día 1 de cada mes como fecha de carga (`historical-import-parser.ts`), así que **todo** el histórico se cuenta un mes antes, y del parte diario lo cargado un día 1.
   - **Inactividad, alertas semestrales y promedio mensual** usan `monthKey(fecha)`: mismo corrimiento. Los comparativos por zona y por línea usan el campo de texto `periodo` y están bien.
   - `today` usa UTC: después de las 21 h la app cree que ya es mañana.
4. **El esquema del repo no coincide con la base real.** El código usa las tablas `objetivos_zona` y `lista_precios_productos` y las columnas `domicilio`, `codigo_postal`, `localidad`, `provincia`, `telefono` y `cuit` de `base_clientes`; ninguna migración las crea. Tampoco está la política DELETE de `importaciones` que el borrado necesita. A la inversa, la migración 002 crea `zonas`, `vendedores`, `productos`, `objetivos_mensuales`, `balance_comercial` y `campanas`, que el código no usa todavía. El README dice que una base nueva se arma con las 4 migraciones: hoy no funcionaría.

### Altos

5. **`npm run build` falla** por tipos (`lib/analytics.ts:110`, `manualState` queda como `string`). Sin build no hay deploy. Se arregla con un `as const`.
6. **Crear cliente no existe.** El botón "Nuevo Cliente" muestra "En el próximo paso construiremos el formulario completo". `agregarCliente()` está escrito pero no se usa en ningún lado y además no guardaría en Supabase.
7. **Clave de cliente incompleta en tres lugares.** La migración 004 hizo la clave zona + número por los prospectos "ALTA 1", "ALTA 2"… que se repiten entre zonas, pero:
   - `parseClientBaseWorkbook` deduplica el archivo solo por número: un archivo con varias zonas pierde prospectos.
   - `updateClientManualState` (baja manual, hoy sin pantalla) busca solo por número.
   - `buildInactiveClients` cruza la actividad solo por número.
8. **Parte diario: pantalla antes que base.** `handleCommercialFile` muestra los datos y después intenta guardar; si Supabase falla, la pantalla miente. Y si fallan las filas, queda una `importaciones` huérfana (el histórico sí se deshace, el diario no).

### Medios

9. **Todo se baja al navegador.** Al iniciar sesión se traen *todas* las ventas paginando de a 1.000 y se guardan en `localStorage` (límite 5–10 MB). Los cálculos se hacen en el cliente. Con un par de ejercicios cargados va a ser lento; conviene mover agregados a vistas/RPC de Postgres.
10. **Un componente de 1.044 líneas** (`DashboardClient.tsx`) con login, datos, cargas, KPIs, tablas y gráficos; ~25 `useState`, varios sin uso (`chartSeries`, filtros de inactividad, `exportInactiveCsv`, `showNewClientForm`).
11. **Objetivo: una escritura por tecla.** El input de objetivo hace `upsert` a Supabase en cada pulsación, sin debounce.
12. **Sin protección de rutas.** `/login` y `/dashboard` renderizan el mismo componente; no hay middleware. `@supabase/auth-helpers-nextjs` está instalado, deprecado y sin usar.
13. **La tabla de detalle corta en 300 filas sin avisar.**

### Bajos

14. Sin tests, sin ESLint configurado (`next lint` no tiene config), `window.confirm` para borrar.
15. Marca inconsistente: "Droguería Analytics V3.1", "Dashboard comercial V3.1", paquete `drogueria-analytics-app`, README "FECOFAR Intelligence".
16. Histórico: el duplicado local se chequea por nombre de archivo, no por contenido.

## Hallazgos de UX/UI

- **Una sola página infinita.** Cargas, historial, KPIs, gráficos, alertas y dos tablas, todo apilado sin navegación. Lo operativo (subir archivos) está arriba y lo que se viene a mirar (cumplimiento, alertas) queda abajo.
- **8 KPIs iguales**, sin jerarquía ni tendencia; montos con centavos que no aportan.
- **4 formas distintas de subir archivos**, sin arrastrar y soltar, sin progreso, con mensajes de error lejos del botón.
- **Clientes**: tabla plana sin estado, sin ficha del cliente, sin alta, sin baja visible.
- **Gráficos de Recharts sin estilo**, leyendas genéricas, sin estados vacíos útiles.
- **Accesibilidad**: inputs sin `<label>` (solo placeholder), semáforo solo por color, sin foco visible.
- **Login genérico**, muestra "V3.1" y explica el modo demo al usuario final.

## Qué se recomienda arreglar junto con el rediseño

Los puntos 1, 3, 5, 6 y 7 tocan pantallas que se van a rehacer igual, así que conviene resolverlos en el mismo trabajo. Los puntos 2 (base por usuario o compartida) y 4 (esquema) necesitan una decisión y acceso a la base real para escribir la migración `005` que la iguale: hay que coordinarlo con Mauricio, porque cualquier cambio en la base les afecta a los dos.
