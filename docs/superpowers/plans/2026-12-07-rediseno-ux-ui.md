# Rediseño UX/UI de FECOFAR Intelligence — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar la página única de `DashboardClient` por una app navegable (Ingreso, Inicio, Clientes, Reportes, Cargas, Objetivos) con la paleta de fecofar.com.ar y el movimiento de Cody, sin cambiar los números salvo los arreglos documentados.

**Architecture:** Next.js App Router con un grupo `(app)` cuyo layout de cliente monta la barra lateral, la guardia de sesión y `DatosComercialesProvider`. Toda la lectura/escritura de Supabase y localStorage se mueve tal cual a `lib/persistencia.ts` y al proveedor; los cálculos derivados son funciones puras en `lib/` con pruebas Vitest. Componentes visuales en `components/ui/`, pantallas en `components/<pantalla>/`.

**Tech Stack:** Next.js 15.1.12, React 19.0.9, TypeScript, Tailwind 3.4, supabase-js 2, Recharts 3, `xlsx` 0.20.3 (CDN de SheetJS), anime.js 4, lucide-react, Vitest + Testing Library + jsdom.

**Spec:** [`docs/superpowers/specs/2026-12-07-rediseno-ux-ui-design.md`](../specs/2026-12-07-rediseno-ux-ui-design.md) (mockups en `../specs/2026-12-07-rediseno-mockups/`).

## Global Constraints

- No tocar la base: sin migraciones, sin columnas nuevas, mismas tablas, consultas y claves de conflicto que el código actual (`base_clientes` → `user_id,zona,nro_cliente`; `objetivos_zona` → `user_id,zona,periodo`; `registros_comerciales.hash_unico`).
- `importKey` (`hash_unico`) y `fileHash` (`file_hash`) de los dos parsers deben salir **byte a byte iguales** a los de hoy para los mismos archivos. La normalización de zona solo vive en claves de cruce en memoria: nunca reescribe `row.zona`, la clave de objetivos `${zona}::${periodo}` ni nada que alimente `importKey`.
- Claves de localStorage sin cambios (`drogueria_rows`, `drogueria_imports`, `drogueria_client_base`, `drogueria_objetivos_zona`); se agrega `drogueria_listas_precios` (solo demo) y `fecofar_sidebar_contraida`.
- Nada que dependa de `new Date()` o de localStorage se renderiza antes del montaje (evita errores de hidratación).
- `useSearchParams` siempre dentro de `<Suspense>`.
- `next build` chequea tipos de todo `.ts/.tsx` (pruebas y config incluidas): todo tiene que tipar.
- `TZ=America/Argentina/Buenos_Aires` se fija dentro de `vitest.config.ts` (no en el script npm: no funciona en Windows).
- Tokens de color (spec 4.2) con nombres en castellano en `tailwind.config.ts` y exportados en `lib/paleta.ts`. `azul` `#0082c2` nunca va detrás de texto.
- Curvas: entradas `cubic-bezier(.22,1,.36,1)`, rebotes `(.34,1.45,.64,1)`, modales `(.16,1,.3,1)`. Ninguna entrada dura más de 1,6 s. Todo se apaga con `prefers-reduced-motion: reduce`.
- Copias en castellano rioplatense, frases cortas. Marca "FECOFAR Intelligence".
- Commits terminan con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Nunca se sube `.env.local`. Push solo a `DEMO`.

## Review Focus

1. **Recarga en demo con el set completo:** el set de ejemplo cabe en localStorage; después de recargar, la cantidad de filas es la misma que en memoria (`safeSetItem` traga el error de cuota). Prueba en Task 1 (tamaño del JSON < 3 MB) y chequeo en la verificación.
2. **Fecha solo-día que viene de la base** (`fecha`/`fecha_carga` como `"2026-12-01"`): no puede caer en noviembre en Argentina. Prueba en Task 3.
3. **"ALTA 1" en dos zonas y el mismo número escrito "05"/"5"/"Z5":** no se pierden prospectos, una compra en otra zona cuenta como actividad para clientes reales y no para prospectos. Prueba en Task 3.
4. **Alta duplicada (23505) y parte diario con filas que fallan:** mensaje claro, no queda nada a medias en pantalla. Pruebas con cliente Supabase simulado en Task 5.
5. **Mes sin objetivo o sin ventas:** Inicio muestra "Sin objetivo"/estado vacío, nunca `NaN` ni `Infinity`. Prueba en Task 4.

---

### Task 1: Set de datos de ejemplo y línea de base de números

**Files:**
- Create: `scripts/generar-datos-ejemplo.mjs`, `public/datos-ejemplo/*.xlsx`, `public/datos-ejemplo/objetivos.json`, `public/datos-ejemplo/manifiesto.json`
- Create: `vitest.config.ts`, `tests/helpers/archivos.ts`, `tests/linea-base.test.ts`, `tests/__snapshots__/linea-base.json`
- Modify: `package.json` (scripts `test`, `datos:ejemplo`; devDeps `vitest`, `jsdom`, `@testing-library/react`, `@vitejs/plugin-react`)

**Interfaces:**
- Produces: `cargarLibro(nombre: string): { file: File; workbook: XLSX.WorkBook }` en `tests/helpers/archivos.ts` (lee de `public/datos-ejemplo/`); `manifiesto.json` = `{ partesDiarios: {archivo, zona, fechaCarga}[]; historicos: {archivo, zona, ejercicio}[]; base: string; precios: {archivo, categoria, periodo}[] }`.

- [ ] Script determinista (semilla fija) que escribe con la `xlsx` instalada: 6 zonas (15, 16, 17, 36, 39, 43); consumo histórico por zona para 2025-2026 completo y jul–nov 2026 (columna "Mes" como celda fecha día 1; la zona 43 con texto "Ago-25" para ejercitar `parseMesEspanol`); partes diarios con hojas `PEDIDO n` (A7, C7, L7 fecha como celda fecha, O7 zona, I13 cuenta droguería en algunas, renglones desde fila 23 en ambos bloques) para 1, 2, 3, 4 y 7 de diciembre de 2026, uno por zona y día; base de clientes con "ALTA 1"/"ALTA 2" repetidos entre zonas, zona escrita "05"/"Z5" en alguna fila, clientes `activo = NO`, y clientes que dejan de comprar 2, 3–5 y 6+ meses; listas Estuchados (con encabezados de las 4 líneas terapéuticas) y Hospitalarios de diciembre 2026; objetivos por zona para jul 2026–jun 2027. Total de renglones ≤ 3500.
- [ ] Prueba `linea-base.test.ts`: corre `parseCommercialWorkbook`, `parseHistoricalConsumptionWorkbook`, `parseClientBaseWorkbook`, `parseListaPrecios`, `buildInactiveClients`, `summarizeInactiveByMonth`, `buildSemesterAlerts`, `summarizeRows` sobre el set y compara con `toMatchFileSnapshot('__snapshots__/linea-base.json')`: por archivo, cantidad de renglones, `fileHash`, lista ordenada de `importKey`, conjunto de `periodo`, `fecha` de cada hoja; KPIs; inactividad por cliente. Otra prueba: `JSON.stringify(todasLasFilas).length < 3_000_000`.
- [ ] Generar el snapshot con el código actual (`npx vitest run -u`), revisar que tenga datos, commit.

### Task 2: SheetJS 0.20.3 desde el CDN

**Files:** Modify: `package.json`, `package-lock.json`, spec §7 (nota: Next 15.1.12 ya lo subió Mauricio).

- [ ] `npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`.
- [ ] `npx vitest run`: la línea de base debe pasar **sin** `-u`. Si cambia una fecha (`cellDates`), ajustar la lectura para reproducir exactamente la salida de 0.18.5 y documentarlo.
- [ ] `npm audit --omit=dev`: sin críticos. `npm run build` pasa. Commit.

### Task 3: Arreglos de `lib/` (hallazgos 3, 5, 7 y regla de bajas)

**Files:**
- Create: `lib/fechas.ts`, `lib/clientes.ts`; Test: `tests/fechas.test.ts`, `tests/clientes.test.ts`
- Modify: `lib/utils.ts` (`monthKey`, `dayKey`), `lib/excel-parser.ts` (dedupe e `id` de la base), `lib/analytics.ts` (`buildInactiveClients`, `summarizeInactiveByMonth`), `lib/types.ts`

**Interfaces:**
- Produces (`lib/fechas.ts`): `ZONA_HORARIA = 'America/Argentina/Buenos_Aires'`; `hoyAR(ahora?: Date): string` → `'YYYY-MM-DD'`; `periodoAR(ahora?: Date): string` → `'YYYY-MM'`; `partesFechaAR(texto: string): {y:number;m:number;d:number} | null`; `diasHabiles(periodo: string): number`; `diasHabilesTranscurridos(periodo: string, hoy: string): number` (lun–vie, incluye hoy si es hábil).
- `monthKey`/`dayKey`: texto `YYYY-MM-DD` → se corta como texto; timestamp → fecha local de Argentina vía `Intl.DateTimeFormat`.
- Produces (`lib/clientes.ts`): `normalizarZona(z: string): string` ("05", "5", "Z5", "z 5" → "5"); `esProspecto(nro: string): boolean` (`/^ALTA\b/i`); `claveCliente(c: {nroCliente: string; zona: string}): string` (prospecto → `${normalizarZona(zona)}::${NRO EN MAYÚSCULA}`, real → `nro.trim()`); `validarNuevoCliente(borrador: BorradorCliente, base: ClientBaseRow[]): { errores: Partial<Record<'nroCliente'|'zona'|'razonSocial', string>>; aviso: string | null }`; `type BorradorCliente = Omit<ClientBaseRow,'id'|'importedAt'|'sourceFile'|'manualUpdatedAt'>`.
- `ClientInactivityRow` suma `id: string` y `exclusion: 'baja_manual' | 'inactivo_base' | null`.

- [ ] Pruebas que fallan: `monthKey('2026-12-01') === '2026-12'`, `dayKey('2026-12-07') === '2026-12-07'`, `monthKey('2026-12-01T03:00:00.000Z') === '2026-12'`, `hoyAR(new Date('2026-12-08T01:30:00Z')) === '2026-12-07'`, `diasHabiles('2026-12') === 23`, `diasHabilesTranscurridos('2026-12','2026-12-07') === 5`, `diasHabilesTranscurridos('2026-12','2026-12-06') === 4`.
- [ ] Pruebas que fallan: base con "ALTA 1" en zonas 15 y 16 del mismo archivo → 2 filas con `id` distintos; `claveCliente` igual para `{ALTA 1, '05'}` y `{alta 1, 'Z5'}`; compra de cliente real "1234" cargada con zona "16" cuenta para el cliente "1234" de la base en zona "15"; compra de "ALTA 1" zona 16 **no** cuenta para "ALTA 1" zona 15; cliente con `manualState: 'inactivo'` y cliente `activo: false` → `currentMonthInactive: false`, `statusLevel: 'ok'`, `autoNotice: null`, `exclusion` correcta.
- [ ] Implementar. `id` de la base: `hashKey([normalizarZona(zona), nroCliente, file.name])`. `npx tsc --noEmit` limpio (hallazgo 5).
- [ ] Actualizar el snapshot y revisar que **solo** cambian: `id`/cantidad de la base (prospectos), y la inactividad de bajas, `activo=false` y prospectos. `importKey`, `fileHash`, `periodo` y KPIs de ventas idénticos. Commit.

### Task 4: Cálculos puros de las pantallas

**Files:**
- Create: `lib/ejercicio.ts`, `lib/formato.ts`, `lib/inicio.ts`, `lib/comparativos.ts`; Test: `tests/inicio.test.ts`, `tests/comparativos.test.ts`, `tests/formato.test.ts`

**Interfaces:**
- `lib/ejercicio.ts`: `ZONAS = ['15','16','17','36','39','43']`; `periodosEjercicio(hoy: string): string[]` (12, jul–jun); `etiquetaPeriodo(p: string): string` ("Diciembre 2026"); `MES_CORTO`; `periodoAnioAnterior(p: string): string`; `mesDelEjercicio(hoy: string): number` (1–12); `ordenarZonas(a,b)`.
- `lib/formato.ts`: `formatoMillones(v: number): string` ("$ 11,9 M"; < 1 M → "$ 845 mil"); `formatoPesos(v: number): string` (sin centavos); `formatoPorcentaje(v: number, dec = 1): string` ("98,4 %").
- `lib/inicio.ts`: `cumplimientoZona(rows, objetivos, zona, periodo, hoy): { zona; vendido; objetivo: number | null; porcentaje: number | null; ritmo: number; proyeccion: number | null; estado: 'adelantada' | 'en_ritmo' | 'atrasada' | 'sin_objetivo' }` (mes por `dayKey(operationDate)`); `estadoPorProyeccion(p: number)` (≥105 adelantada, ≥95 en ritmo, si no atrasada); `resumenInicio(rows, clientBase, inactivos: ClientInactivityRow[], objetivos, hoy): { ventaMes; ventaMesAnteriorProrrateada: number | null; clientesConCompra; baseActiva; inactivos2: number; criticos: number; acumuladoEjercicio; totalObjetivo; totalVendido }`; `serieEjercicio(rows, periodos): {mes; periodo; actual: number | null; anterior: number}[]` (por `periodo`, futuros `null`); `alertasPriorizadas(inactivos, alertasSemestrales): Alerta[]` con `type Alerta = { id; nivel: 'critico'|'caida'|'alto'|'atencion'; titulo; detalle; zona? }`.
- `lib/comparativos.ts`: `comparativoZona(rows, zona, periodos, precios: Map<string,number>, periodoHoy)` y `comparativoLinea(rows, codigos: Set<string>, zona: string, periodos, precios, periodoHoy)`: misma lógica y mismos campos que hoy calculan `VentasPorZonaComparativo` y `VentasPorGrupoTerapeutico` (más `promedioMensual`), extraída sin cambios. `GRUPOS_SEGUIMIENTO` se mueve acá.

- [ ] Pruebas: zona con objetivo 1.000.000, vendido 300.000 al 2026-12-07 → `porcentaje 30`, `ritmo ≈ 21,74` (5/23), `proyeccion ≈ 138` → `adelantada`; sin objetivo → `sin_objetivo` y `porcentaje null`; sin ventas → 0 sin `NaN`. `comparativoZona` sobre el set de ejemplo da los mismos totales que la fórmula actual (copiada en la prueba). `formatoMillones(11_900_000) === '$ 11,9 M'`.
- [ ] Implementar, pasar, commit.

### Task 5: Persistencia y proveedor de datos

**Files:**
- Create: `lib/persistencia.ts`, `components/datos/DatosComerciales.tsx`; Test: `tests/persistencia.test.ts`
- Modify: `lib/precios.ts`, `lib/storage.ts`, `lib/persist-historical-import.ts` (sin cambios de lógica)

**Interfaces:**
- `lib/persistencia.ts` (movido verbatim de `DashboardClient`): `fetchAllFromSupabase(userId)`, `persistObjetivoZona`, `persistClientBase`; nuevo `persistParteDiario(summary, rows)` (arreglo 8: insert de `importaciones`, upsert de filas; si fallan, borra la importación verificando filas borradas y, si borró 0, tira `Error` que explica que quedó una carga incompleta para borrar desde Cargas); `insertarCliente(row): Promise<ClientBaseRow>` (23505 → `Error('Ya existe el cliente N en la zona Z')`); `borrarImportacion(fileHash)` (control de 0 filas actual). Todas reciben el cliente con `getSupabaseBrowserClient()`.
- `lib/precios.ts`: en demo, `persistListaPrecios` guarda en `drogueria_listas_precios` y `fetchPreciosVigentes`/`fetchGruposTerapeuticos` leen la última lista de ahí.
- `useDatos()` devuelve `{ listo, sesion: {email; demo}, rows, imports, clientBase, objetivos, precios, grupos, inactivos, hoy, periodoActual, cargando, importarParteDiario(file, {fechaCarga, notas}), importarHistorico(file, opciones), importarPrecios(file, categoria, periodo), importarBase(file), crearCliente(borrador), cambiarEstadoCliente(id, estado, motivo?), guardarObjetivo(zona, periodo, valor), borrarCarga(item), cargarDatosEjemplo(), salir() }`; acciones devuelven `Promise<{ mensaje: string }>` y tiran `Error` con texto para el usuario.
- `hoy` = `hoyAR()` calculado después del montaje.

- [ ] Pruebas con cliente simulado: `insertarCliente` con error `{code:'23505'}` → mensaje "Ya existe el cliente 1234 en la zona 15"; `persistParteDiario` con fallo de filas y borrado de 0 filas → error que menciona "carga incompleta"; con borrado OK → error original y no queda importación.
- [ ] Implementar el proveedor moviendo la lógica de sesión (filtro `SIGNED_IN`/`INITIAL_SESSION`), caché local y modo demo sin cambiar consultas. Commit.

### Task 6: Sistema visual y armazón

**Files:**
- Modify: `tailwind.config.ts`, `app/globals.css`, `app/layout.tsx`, `package.json` (`name: "fecofar-intelligence"`, dep `animejs`)
- Create: `lib/paleta.ts`, `components/ui/{Modal,PanelLateral,Pestanas,Numero,Aparecer,ProgressRing,Chip,TablaGrilla,Toast,EstadoVacio,ZonaArchivo}.tsx`, `components/shell/{Sidebar,Encabezado,GuardiaSesion}.tsx`, `app/(app)/layout.tsx`
- Delete: `app/dashboard/page.tsx` (cuando exista `app/(app)/dashboard/page.tsx`)
- Test: `tests/sidebar.test.tsx`

- [ ] Tokens y keyframes del spec 4 (`subir`, `entrarIzq`, `crecerX`, `crecerY`, `anillo`, `trazo`, `barrido`, `ping`, `latido`, `temblor`, `pop`, `destello`, `titilar`, `flotar`), Manrope + Noto Serif con `next/font/google`.
- [ ] `Modal`: portal, Escape, foco atrapado, `aria-modal`, fondo `rgba(8,18,44,.55)` con blur. `Numero`: rAF ~1,5 s out-quart, respeta reduce. `Pestanas` con indicador deslizante.
- [ ] Barra lateral (spec 4.1): 264/84 px, resorte con anime.js, grupos y orden del spec, contadores, tarjeta "mes N de 12", contraída recordada en localStorage, submenú de Cargas abre el modal con `?subir=parte|historico|precios`.
- [ ] Prueba: contraer cambia `aria-expanded` y persiste; el ítem de la ruta actual tiene `aria-current="page"`. Commit.

### Task 7: Pantallas

**Files:** `app/(auth)/login/page.tsx` + `components/login/*`; `app/(app)/{dashboard,clientes,reportes,cargas,objetivos}/page.tsx` + `components/{inicio,clientes,reportes,cargas,objetivos}/*`; Test: `tests/modal-nuevo-cliente.test.tsx`. Delete al final: `components/DashboardClient.tsx`, `ClientModule.tsx`, `ClientTable.tsx`, `HistoricalImportModule.tsx`, `CargaListaPrecios.tsx`, `VentasPorZonaComparativo.tsx`, `VentasPorGrupoTerapeutico.tsx`.

- [ ] Login + Inicio + armazón primero; `npm run build` y revisión en el navegador antes de seguir.
- [ ] Clientes: segmentos, chips, búsqueda, grilla de 50 con "Ver más", "Base activa: N", modal de alta (spec 5.4), panel lateral con Dar de baja / Reactivar, modal "Importar base". Prueba del modal: falta razón social → error visible; zona+número repetido → error; número en otra zona → aviso sin bloquear; éxito llama `crearCliente`.
- [ ] Reportes con `?tab=zona|lineas|inactividad|detalle|alertas` (Suspense), contenido del spec 5.3.
- [ ] Cargas (spec 5.5) con modal de carga reutilizable y confirmación de borrado; botón "Cargar datos de ejemplo" solo en demo. Objetivos (spec 5.6) con guardado a 600 ms o al salir y "Guardado ✓".
- [ ] Borrar los componentes viejos, `npm run build` y `npx vitest run` limpios. Commit por pantalla.

### Task 8: Verificación y entrega

- [ ] `git worktree add ../fecofar-main origin/main`, demo en el puerto 3001; inyectar en su localStorage las mismas filas, importaciones, base y objetivos que cargó la rama nueva; comparar cumplimiento por zona, KPIs de la tabla 5.8 y reportes. Anotar diferencias esperadas (arreglos 3 y 7, regla de bajas) en `docs/superpowers/plans/verificacion-2026-12-07.md`.
- [ ] Recorrer cada pantalla en la rama nueva, incluido el alta de clientes y una recarga (misma cantidad de filas).
- [ ] `git fetch`; si `DEMO` se movió, rebase y repetir build + pruebas. `git push origin feature/rediseno-ux-ui:DEMO` sin forzar.
