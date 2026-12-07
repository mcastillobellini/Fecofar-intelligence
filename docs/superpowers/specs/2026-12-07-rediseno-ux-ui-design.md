# Rediseño UX/UI de FECOFAR Intelligence — diseño

Fecha: 7 de diciembre de 2026 · Rama: `feature/rediseno-ux-ui` · Estado: listo para aprobar

Documentos relacionados:
- Auditoría: [`docs/auditoria-2026-12-07.md`](../../auditoria-2026-12-07.md). Los números de hallazgo de este documento son los de la auditoría.
- Mockups aprobados (lienzo con Login, Inicio, Clientes + modal, Reportes y la barra lateral): https://claude.ai/artifact/Mnqubwkp8cN6CEN2eQQRrB
- El código de esos mockups está copiado en [`2026-12-07-rediseno-mockups/`](2026-12-07-rediseno-mockups/). Son archivos `.dc.html`: HTML con estilos inline y una clase JS con datos de ejemplo. No corren fuera del lienzo, pero son la fuente exacta de textos, medidas, colores y animaciones.

Las marcas **[mía]** señalan decisiones que tomé al diseñar y que el usuario todavía no confirmó. Todo lo demás lo dijo o lo aprobó él.

---

## 1. Intención

La app la usa la gerencia comercial de FECOFAR. Casi todos los días sube el parte diario y después mira cumplimiento de objetivos, comparativos e inactividad de clientes en las zonas 15, 16, 17, 36, 39 y 43. El ejercicio va de julio a junio.

Hoy todo vive en una sola página larga: cargas, historial, ocho KPIs iguales, gráficos y dos tablas, sin navegación. El usuario la describe como "bastante fea" y pide una UX/UI "totalmente renovada, útil, simple y fácil de usar", con:

- un **dashboard**;
- un **área de reportes**;
- la **barra lateral completa**, con la estética de Cody (el backoffice de `C:\Dev\anto-estetica\apps\admin`);
- **modales**, empezando por el alta de clientes, que hoy no existe (hallazgo 6);
- **motion graphics en todo lo que se pueda**: login, entrada de pantallas y animaciones dentro de cada una.

Dirección visual aprobada el 7/12/2026: **los colores salen de fecofar.com.ar; las animaciones, los componentes y la tipografía, de Cody.**

## 2. Objetivos, no-objetivos y anti-objetivos

### Objetivos
1. Una app navegable con barra lateral y una pantalla por tarea: Ingreso, Inicio, Clientes, Reportes, Cargas y Objetivos (sección 5).
2. Que lo que se viene a mirar (cumplimiento, alertas) esté primero, y que lo operativo (subir archivos) quede a un clic desde cualquier pantalla.
3. Alta de clientes en un modal que valida el número junto con la zona y guarda en Supabase.
4. Que el movimiento sea parte de la identidad: entradas escalonadas, contadores, barras que crecen, modales con desenfoque y un login animado. Respeta siempre `prefers-reduced-motion`.
5. Accesibilidad básica: labels reales, foco visible, estados que no dependen solo del color y contraste AA (sección 4.2).
6. Arreglar, en el mismo trabajo, los hallazgos de la auditoría que tocan las pantallas que se rehacen: 3 (fechas), 5 (build), 6 (alta de clientes) y 7 (clave de cliente). También el 1: actualizar Next.js y SheetJS como primer commit, aprobado por el usuario el 7/12.

### No-objetivos (quedan para otro trabajo)
- Cambiar el modelo de datos por usuario o compartido (hallazgo 2) y escribir la migración `005` que iguala el esquema (hallazgo 4): necesitan a Mauricio y acceso a la base real. El rediseño **no toca la base**.
- Mover los cálculos a Postgres (hallazgo 9). Los datos se siguen bajando y calculando en el navegador, como hoy.
- Ficha completa del cliente con historial. Ver sección 5.4 para lo que sí entra.
- Modo oscuro, temas o colores configurables. El selector de acento de los mockups era solo para revisar el diseño.
- Diseño pensado para celular **[mía]**: el uso es de escritorio. Se diseña para 1280–1920 px y tiene que seguir siendo usable en tablet horizontal (1024 px).

### Anti-objetivos (sería un fracaso aunque funcione)
- **Que cambien los números.** Cada KPI y cada reporte tiene que dar lo mismo que hoy. Las únicas diferencias admitidas son las de los bugs arreglados (fechas, clave de cliente) y la de la regla de bajas que decidió el usuario (sección 5.8). Todas van documentadas en el PR con un ejemplo antes y después.
- Que una animación demore un dato: el contenido es legible desde el primer cuadro y ninguna animación de entrada dura más de 1,6 s.
- Romperle a Mauricio la base o su forma de trabajar: nada de migraciones, nada de cambiar `.env` ni el flujo de ramas.
- Mostrar datos inventados en producción. "Datos de ejemplo" solo existe en el modo demo, sin credenciales.

## 3. Restricciones
- Stack actual: Next.js 15 (App Router), React 19, TypeScript, Tailwind 3, supabase-js, Recharts 3, `xlsx` 0.18.5 y lucide-react. Node 20 (`.nvmrc`).
- Supabase compartido con Mauricio. Las tablas, columnas y políticas son las de la base real, que incluye columnas que el repo no crea (hallazgo 4). El código nuevo usa solo lo que el código actual ya usa.
- Las lecturas siguen filtradas por `user_id`, como hoy (hallazgo 2, sin cambiar).
- El modo demo sin credenciales (localStorage) tiene que seguir funcionando. Además pasa a ser **el entorno de desarrollo y verificación**: el usuario no tiene una cuenta con datos reales (sección 8). Por eso el modo demo también guarda las listas de precios en localStorage; hoy no lo hace (`lib/precios.ts:105`, `CargaListaPrecios.tsx:31`), y sin ellas Líneas y los revaluados quedan vacíos.
- Trabajo en `feature/rediseno-ux-ui` y PR a `main` para que lo revise Mauricio (README, "Trabajo en equipo").
- Los parsers de Excel (`lib/excel-parser.ts`, `lib/historical-import-parser.ts`), los precios (`lib/precios.ts`) y la analítica (`lib/analytics.ts`) se reutilizan. Se tocan solo para los arreglos de la sección 7.

## 4. Lenguaje visual

### 4.1 Lo que viene de Cody
Se porta el patrón, no los archivos: Cody es JSX con Vite y esto es TSX con Next.

- **Tipografía:** Manrope para el texto y Noto Serif para títulos y números grandes, vía `next/font/google`.
- **Forma:** tarjetas de 20–24 px de radio, bordes de 1 px y la sombra suave de Cody (`shadow-calida`, recoloreada a marino). La franja de KPIs es una sola tarjeta dividida por separadores de 1 px.
- **Barra lateral:** 264 px expandida y 84 px contraída, con transición elástica. Los ítems entran escalonados desde la izquierda. El ítem activo va relleno en marino con el ícono en azul. Los grupos tienen títulos en mayúscula chica. Abajo va la tarjeta del usuario con salida. Arriba, una tarjeta muestra el mes del ejercicio ("mes 6 de 12") con una barra de avance.
  - **Orden:**
    - Inicio
    - Operación diaria: Cargas (submenú: Parte diario, Consumo histórico, Listas de precios), Objetivos por zona
    - Comercial: Clientes (con el total de la base)
    - Análisis: Reportes, Inactividad (contador rojo), Alertas (contador ámbar)
  - **Contraída:** el logo y el botón para expandir quedan uno arriba del otro.
- **Movimiento** (curvas de Cody: `cubic-bezier(.22,1,.36,1)` para entradas, `(.34,1.45,.64,1)` para rebotes, `(.16,1,.3,1)` para modales):
  - entrada escalonada de bloques (`subir`, `entrarIzq`);
  - contadores que suben al valor final en unos 1,5 s, con easing out-quart;
  - barras que crecen desde cero (`crecerX` y `crecerY`), anillo de progreso que se dibuja y línea de gráfico que se traza;
  - brillo al pasar sobre botones principales (`barrido`), punto de notificación con `ping` y resplandor que late en la tarjeta principal;
  - modales con fondo desenfocado y entrada de 10 px con opacidad; error con sacudida (`temblor`), éxito con ✓ que rebota (`pop`) y fila nueva con destello;
  - login: letras de FECOFAR que entran con rotación y rebote, una ola periódica, destellos que titilan en el lugar, cápsulas y cruces flotando, y una mini curva en loop.
- **Componentes de Cody que se portan a TSX** (rutas dentro de `apps/admin/src`):

  | Componente | Ruta en Cody |
  |---|---|
  | `Aparecer` (entrada escalonada) | `components/admin/reportes/ui/movimiento.jsx` |
  | `Numero` (contador) | `components/admin/reportes/ui/Numero.jsx` |
  | `IndicadorDeslizante` (pestañas con indicador que se desliza) | `components/admin/reportes/ui/IndicadorDeslizante.jsx` |
  | `ProgressRing` | `components/admin/ui/ProgressRing.jsx` |
  | `useFlipRows` (reordenar filas animado) | `hooks/useFlipRows.js` |

  La animación del login y del layout de Cody está en `pages/admin/AdminLogin.jsx` y `pages/admin/AdminLayout.jsx`.
- **Librerías de movimiento [mía]:** keyframes de CSS en `app/globals.css` para todo lo repetible, más **anime.js** (la misma librería que usa Cody; se instaló la v5, la vigente al implementar; se usan `animate`, `stagger` y `spring`) para lo secuenciado: la ola del login y el resorte de la barra lateral. Los contadores van con `requestAnimationFrame`, como `Numero`. Ojo: anime.js 4 cambió nombres respecto de la v3 (`easing` pasó a `ease` y `complete` a `onComplete`). Todo el movimiento se apaga con `prefers-reduced-motion: reduce`.

### 4.2 Lo que viene de FECOFAR (fecofar.com.ar, variables `:root` del sitio)

| Token | Hex | Uso |
|---|---|---|
| `marino` | `#0f214e` | Texto principal, botones principales, ítem activo, chips de zona, tarjeta principal del Inicio, panel izquierdo del login |
| `marinoMedio` | `#2b3b64` | Texto secundario |
| `azul` | `#0082c2` | Acento **solo gráfico**: líneas, barras, celdas de actividad, ícono activo. Con texto blanco da 4,2:1, así que nunca va detrás de texto |
| `azulTexto` | `#006da3` | Etiquetas en mayúscula, foco, links (5,6:1 sobre blanco) |
| `azulOscuro` | `#005b8a` | Etiquetas sobre fondos suaves |
| `celeste` | `#67afe4` | Decoración y anillo sobre marino |
| `lavanda` | `#eaeefb` | Fondos de sección y controles segmentados |
| `periwinkle` | `#778fdf` | Resplandor del login y chip de prospecto |
| `fondo` | `#f5f7fb` | Fondo de la app (el sitio usa `#f7f7f7`; se le dio un toque azul **[mía]**) |
| `linea` / `control` | `#e3e8f2` / `#d2d9e7` | Bordes y bordes de inputs |
| `tenue` | `#56627e` | Texto apagado (6,1:1 sobre blanco) |

Estados (no los define el sitio; los armé **[mía]** con contraste comprobado de 4,5:1 o más):

| Estado | Fondo / texto |
|---|---|
| Éxito | `#e4f4ec` / `#0f6a48`, sólido `#15805a` |
| Crítico | `#fdeceb` / `#a8322a`, punto `#d2453a` |
| Alto (ámbar) | `#fdf3dc` / `#8a5a00` |
| Atención (neutro) | `#edf1f8` / `#2b3b64` |
| Prospecto | `#eceffc` / `#4257b2` |
| Baja | `#eef0f3` / `#4a5468` |

Los tokens van en `tailwind.config.ts`, con nombres en castellano como en Cody, y los mismos valores se exportan de un `paleta.ts` para los SVG. Los mockups son la referencia visual exacta: medidas, espaciados y textos.

## 5. Pantallas

Los cuatro primeros apartados están en los mockups. Cargas y Objetivos no tienen mockup: siguen el mismo lenguaje.

### 5.1 Ingreso (`/login`)
- **Panel izquierdo marino:** la marca animada, "Intelligence", la frase "Ventas, objetivos e inactividad de cada zona, del parte diario al cierre del ejercicio.", y los chips "Ejercicio vs. anterior" (mini curva) y "Zonas" (15 · 16 · 17 · 36 · 39 · 43).
- **Panel derecho:** formulario con labels, "Recordarme" y "¿Olvidaste la contraseña?".
- **El botón** pasa por tres estados: Ingresar, Verificando… (spinner) y ✓ Listo. Después redirige a Inicio.
- **Login real** con Supabase `signInWithPassword`, como hoy. Desaparecen "V3.1" y la explicación del modo demo.
- **Errores** inline bajo el formulario.
- **"¿Olvidaste la contraseña?" [mía]:** no hay flujo de recuperación (necesitaría SMTP en Supabase y una ruta para la clave nueva). El link muestra "Pedí una clave nueva a la gerencia comercial".

### 5.2 Inicio (`/dashboard`, se mantiene la ruta)
- **Encabezado:** fecha, saludo, buscador, campana con alertas y botón "Cargar parte diario" (abre el modal de 5.5).
- **Tarjeta principal marino:** anillo con el cumplimiento total del mes, "$ vendido de $ objetivo" y el ritmo esperado al día de hoy.
- **Franja de 4 KPIs:** venta neta del mes, clientes con compra en el mes (sobre el total de la base), inactivos de 2 meses o más (con los críticos de 6+) y acumulado del ejercicio.
  - **Comparación de la venta del mes [mía]:** el mockup dice "vs. mismos días 2025", pero el consumo histórico es mensual (fecha día 1), así que no hay datos por día del año anterior. Se compara contra el mismo mes del ejercicio anterior prorrateado por días hábiles transcurridos, y el texto lo dice: "vs. mismo mes 2025–26, prorrateado".
- **Cumplimiento por zona:** seis tarjetas con %, monto vendido sobre objetivo, barra con la marca del ritmo esperado, proyección al cierre y chip de estado.
  - Ritmo esperado = días hábiles transcurridos / días hábiles del mes. **Días hábiles [mía]:** lunes a viernes, sin feriados.
  - Proyección = % / ritmo. Estado: Adelantada si la proyección es 105 % o más, En ritmo entre 95 y 105 %, Atrasada debajo de 95 %.
  - Una zona sin objetivo cargado muestra "Sin objetivo" y un link a Objetivos.
- **Ejercicio actual vs. anterior:** línea mensual julio–junio contra el ejercicio anterior punteado, con la proyección del mes en curso.
- **Últimas cargas:** las 4 más recientes de `importaciones` (parte diario y consumo histórico), con "+ Nueva carga" **[mía]**. Las listas de precios y la base de clientes no dejan historial; no se agrega una lectura nueva para mostrarlas.
- **Alertas para hoy:** críticos (6+ meses), caídas semestrales de 30 % o más, altos (3–5 meses) y atención (2 meses). Muestra hasta 4 y un link a la lista completa.
- **Líneas de seguimiento:** participación de las 4 líneas terapéuticas en el ejercicio a la fecha, con el mes en curso incluido como hoy, y su variación. Donde el mockup dice "jul–nov", el texto dice "julio a hoy".

### 5.3 Reportes (`/reportes?tab=…`)
Pestañas con indicador deslizante. La pestaña va en la URL para que funcionen el link y el botón Atrás.

- **Zona vs. ejercicio anterior:** chips de zona y tres tarjetas:
  - acumulado del ejercicio;
  - comparación real con los mismos meses de ambos ejercicios;
  - revaluado a lista vigente, que ya existe en `VentasPorZonaComparativo`.

  Abajo, barras mensuales de los dos ejercicios.
- **Líneas terapéuticas:** las 4 líneas, cada una con su participación, la variación en puntos, una mini serie mensual y el monto revaluado.
- **Inactividad:**
  - mapa de calor de compras mes a mes por cliente;
  - tarjetas por nivel (crítico, alto, atención);
  - el gráfico actual "Clientes inactivos por mes" (activos contra inactivos), restilizado;
  - "Exportar inactivos (CSV)". `exportInactiveCsv` ya existe y hoy no se usa.
- **Detalle de ventas:** tabla con filtros (búsqueda, período, zona y fecha de carga), el total neto sin IVA de lo filtrado y "Exportar CSV". Se pagina de a 50 filas en vez de cortar en 300 sin avisar (hallazgo 13).
- **Alertas [mía]:** una quinta pestaña con la lista completa del bloque del Inicio. A ella llevan "Alertas" de la barra lateral y la campana.

"Inactividad" en la barra lateral lleva a `/reportes?tab=inactividad`.

### 5.4 Clientes (`/clientes`)
- **Encabezado:** "Importar base" (el flujo actual de `ClientModule`, dentro de un modal) y "Nuevo cliente".
- **Filtros:**
  - segmentos con contador: Todos, Con compra en el mes, Inactivos 2+ meses, Baja manual y Prospectos (número que empieza con "ALTA");
  - chips de zona;
  - búsqueda por número, razón social, CUIT o localidad.
- **Tabla:** N°, cliente y localidad, zona, vendedor, actividad de los últimos 12 meses (una barrita por mes), última compra, estado y una acción.
  - Paginada de a 50, con "Ver más".
  - Las tablas se arman con grilla CSS y roles ARIA de tabla. Encabezado y filas comparten las mismas columnas, todas en px o `minmax(0, Nfr)`.
- **Encabezado de la tabla:** "Base activa: N" (los activos sin baja manual), el dato que hoy muestra "Base activa controlada".
- **Modal "Nuevo cliente":** los campos de `ClientBaseRow`. Son obligatorios N°, zona y razón social; el vendedor se propone según la zona; el estado es un switch Activo/Inactivo.
  - **Validación previa:** si falta un obligatorio, o si ya existe la combinación zona + número en lo cargado, se muestra el error con sacudida.
  - **Mismo número en otra zona [mía]:** la base lo permite. Se avisa "Ese número ya existe en la zona X", sin bloquear.
  - **Guardado:** `insert` en `base_clientes` con `user_id`. La base tiene `unique (user_id, zona, nro_cliente)`, así que un error 23505 se muestra como "Ya existe el cliente N en la zona Z".
  - **Éxito:** ✓ animado, la fila nueva arriba con destello y el contador actualizado.
  - En modo demo guarda en localStorage.
- **Acción de la fila [mía]:** abre un panel lateral (como `PanelLateral` de Cody) con los datos del cliente y un botón "Dar de baja" / "Reactivar".
  - Usa `updateClientManualState`, que pasa a buscar por el `id` de la fila (hallazgo 7). Hoy esa función no tiene pantalla.
  - La ficha completa queda fuera (sección 2).

### 5.5 Cargas (`/cargas`) [mía]
- **Arriba, tres tarjetas** que abren el mismo patrón de modal del mockup de Inicio: Parte diario, Consumo histórico y Listas de precios.
  - El modal tiene zona para arrastrar y soltar, "Elegir archivo", progreso por pasos (hojas leídas, duplicados, renglones, monto y zona), fecha de carga y observaciones.
  - Botón "Importar N renglones", toast al terminar y errores dentro del modal.
- **Franja de hoy:** archivos del día y neto del día, con el selector de fecha de carga actual. Son los KPIs "Archivos del día" y "Neto del día" que hoy están en la página única.
- **El gráfico "Resumen diario de importaciones"**, restilizado.
- **Abajo, el historial de cargas actual:** por zona, la última carga y las anteriores, con borrar. El borrado usa un modal de confirmación en vez de `window.confirm` y conserva el control actual: si Supabase borra 0 filas, se avisa que falta la política DELETE y no se toca la pantalla.
- **Submenú de la barra lateral:** "Parte diario", "Consumo histórico" y "Listas de precios" abren directamente el modal de cada uno desde cualquier pantalla.

### 5.6 Objetivos por zona (`/objetivos`) [mía]
- Tabla de zonas por meses del ejercicio, con el objetivo editable en cada celda y el cumplimiento al lado.
- Guarda al salir de la celda o tras 600 ms sin teclear, en vez de una escritura por tecla (hallazgo 11). Un indicador "Guardado ✓" se desvanece.

### 5.7 Comunes
- **Barra lateral** en todas las pantallas salvo el ingreso. Recuerda si está contraída (localStorage).
- **Guardia de sesión del lado del cliente [mía]:** el layout de la app redirige a `/login` si no hay sesión. Middleware de servidor, `@supabase/ssr` y quitar `auth-helpers` quedan fuera: requieren pasar la sesión a cookies, que es otro trabajo.
- **Estados vacíos útiles:**
  - sin base de clientes: "Importá la base para ver inactividad";
  - sin objetivo: "Cargá el objetivo de la zona";
  - sin ventas del mes: "Todavía no hay partes diarios de diciembre".
- **Formato:** `es-AR`, millones con un decimal en KPIs ("$ 11,9 M") y pesos sin centavos en tablas.
- **Marca:** "FECOFAR Intelligence" en título, metadata y paquete (hallazgo 15).

### 5.8 Reglas de cálculo [mía]
Para que no cambien los números, cada cálculo conserva la fecha que usa hoy. El código mezcla tres:

| Cálculo | Fecha que decide el mes | De dónde sale hoy |
|---|---|---|
| Cumplimiento por zona, tarjeta principal, venta neta del mes, clientes con compra en el mes, Objetivos, Cargas | **Fecha de carga** (`operationDate`) | El cumplimiento actual (`DashboardClient.tsx:555`) |
| Comparativos de Reportes (zona y líneas), línea del ejercicio | **`periodo`** (fecha del pedido, celda L7) | `VentasPorZonaComparativo`, `VentasPorGrupoTerapeutico` |
| Inactividad y alertas semestrales | **`fecha`** | `lib/analytics.ts` |

- **Diferencia esperada:** los primeros días del mes, la venta neta del mes del Inicio (fecha de carga) puede no coincidir con el punto del mes en la línea (`periodo`). Es la misma diferencia que existe hoy entre cumplimiento y comparativos. La línea lo aclara con "por fecha de pedido" en la leyenda.
- **Mes en curso:** los comparativos lo siguen incluyendo hasta hoy (`periodo <= periodoHoy`).
- **El "mes actual" de inactividad** sigue siendo el último mes con datos, como hoy.
- **Bajas fuera de inactividad** (decisión del usuario, 7/12):
  - Un cliente dado de baja a mano no cuenta como inactivo, ni como crítico, ni genera alerta. Solo aparece en el segmento "Baja manual" de Clientes.
  - Lo mismo para los clientes que la base marca `activo = false`, con el chip "Inactivo (base)" **[mía]**. Es el criterio que ya usa `summarizeInactiveByMonth` (`analytics.ts:155`).
  - `buildInactiveClients` hoy los marca inactivos todos los meses, así que el número de inactivos va a bajar respecto de la app actual. El PR lo documenta con un ejemplo.
- **KPIs de la página actual que no están en el mockup:**

  | KPI actual | Dónde queda |
  |---|---|
  | Archivos del día y Neto del día | Cargas, franja de hoy |
  | Total neto sin IVA | Reportes, Detalle, total de lo filtrado |
  | Promedio mensual | Reportes, Zona, en la tarjeta de acumulado ("promedio mensual $ X M") |
  | Bajas manuales | Clientes, segmento "Baja manual" |
  | Base activa controlada | Clientes, encabezado de la tabla |
  | Gráfico "Resumen diario de importaciones" | Cargas |
  | Gráfico "Clientes inactivos por mes" | Reportes, Inactividad |

  Nada se pierde.

## 6. Arquitectura

### 6.1 Enfoques considerados

| Enfoque | Qué implica | Resultado |
|---|---|---|
| **A. Rehacer la interfaz dentro del Next.js actual** | Layout con barra lateral, una ruta por pantalla, `DashboardClient` partido y `lib/` reutilizado | **Elegido [mía]**: conserva lo que usan la base, el deploy y Mauricio, y reaprovecha parsers y analítica que funcionan |
| B. Llevar la app al stack de Cody (Vite, React 18, react-router) | Copiar la base técnica de Cody | Descartado: obliga a rehacer auth, rutas y build, y cambia el flujo de Mauricio sin ganar nada visible |
| C. Solo reestilizar la página actual | Cambiar CSS sin tocar la estructura | Descartado: no resuelve la página infinita, la navegación, los modales ni el alta de clientes |

El usuario habló de resultados y delegó el cómo. Anuncié el enfoque A el 7/12 ("sigo en el Next.js que ya tiene el proyecto") y aprobó seguir.

### 6.2 Forma
- `app/(app)/layout.tsx`: componente de cliente con la barra lateral, la guardia de sesión y el proveedor de datos.
- `app/(app)/dashboard`, `clientes`, `reportes`, `cargas`, `objetivos`: una página por pantalla. `app/(auth)/login` sigue aparte.
- **Proveedor de datos** (`DatosComercialesProvider`, contexto de React):
  - mueve fuera de `DashboardClient` la sesión, `fetchAllFromSupabase`, los `persist*`, el cache de localStorage y el modo demo, sin cambiar qué consulta;
  - expone filas, importaciones, base de clientes, objetivos, precios y grupos, más acciones (`importarParteDiario`, `crearCliente`, `cambiarEstadoCliente`, `guardarObjetivo`, `borrarCarga`…);
  - las pantallas solo leen y llaman acciones.
- **Cálculos derivados** (KPIs por zona, ritmo, proyección, alertas): funciones puras en `lib/`, no dentro de componentes, para poder probarlas.
- **`DashboardClient.tsx` se elimina al final**, cuando todas las pantallas lo reemplazan (hallazgo 10). `VentasPorZonaComparativo` y `VentasPorGrupoTerapeutico` se reescriben como las pestañas de Reportes y conservan su lógica de cálculo.
- **Componentes de interfaz** en `components/ui/`: `Modal` (portal, Escape, foco atrapado, `aria-modal`), `PanelLateral`, `Pestanas` con `IndicadorDeslizante`, `Numero`, `Aparecer`, `ProgressRing`, `Chip`, `TablaGrilla` y `Toast`.
- **Gráficos [mía]:**
  - Recharts para la línea del ejercicio y las barras mensuales, con colores, tooltip y leyenda propios;
  - SVG o HTML propio para las piezas chicas: anillo, tira de actividad, mapa de calor y barras de progreso.

## 7. Arreglos de la auditoría incluidos
Cada arreglo lleva una prueba que falla antes y pasa después (sección 8).

- **1. Dependencias** (primer commit, aprobado el 7/12):
  - Next.js a la última 15.x con el parche de CVE-2025-66478, con React y `eslint-config-next` compatibles. La versión exacta se resuelve al planificar.
    - Resuelto al implementar: main ya traía 15.1.12, con ese parche. Se subió a 15.5.29, la última 15.x, con React 19.0.9; el proyecto no usa `eslint-config-next`. El resultado de `npm audit` está en `docs/superpowers/plans/verificacion-2026-12-07.md`.
  - `xlsx` a la versión que distribuye SheetJS desde su CDN.
  - Antes de seguir: `npm audit` sin críticos y comprobar que los archivos de ejemplo (sección 8) se leen igual que con la versión anterior, con fechas, montos y cantidad de renglones idénticos.
- **3. Fechas:**
  - `monthKey`, `dayKey` y `today` dejan de usar `new Date(texto)` y UTC;
  - las fechas solo-día (`YYYY-MM-DD`) se tratan como texto o como fecha local;
  - `today` sale de la hora local de Argentina;
  - se revisa cada uso en `lib/` y en los componentes que se reescriben.
- **5. Build:** el `as const` de `lib/analytics.ts:110` y lo que aparezca después. `npm run build` tiene que pasar sin errores.
- **6. Alta de clientes:** sección 5.4.
- **7. Clave de cliente [mía]:** la zona viene distinta según la fuente:
  - el parte diario la lee de la celda O7;
  - la base, de una columna o del nombre del archivo;
  - el histórico, del nombre del archivo ("05") o de la que tipea el usuario.

  Por eso la regla es: **zona + número solo para los prospectos "ALTA n"**, con la zona normalizada (sin ceros adelante ni "Z", así "05", "5" y "Z5" son "5"). Los números de cliente reales se cruzan solo por número, como ya asume el parser del histórico (`historical-import-parser.ts:222-228`).

  Se aplica en tres lugares:
  - `parseClientBaseWorkbook` (deduplicación): deja de perder prospectos;
  - `buildInactiveClients`: una compra en otra zona sigue contando como actividad;
  - `updateClientManualState`: pasa a buscar por el `id` de la fila.

  Una prueba cubre "ALTA 1" en dos zonas y el mismo cliente con la zona escrita de dos formas.
- **8. Parte diario: pantalla antes que base [mía]:** primero se guarda y después se muestra. Si fallan las filas, se borra la `importaciones` recién creada, con el mismo control de "0 filas afectadas" que usa el borrado actual (`DashboardClient.tsx:729-739`). Si la base no deja borrar, el error lo dice con claridad: quedó una carga incompleta que hay que borrar desde Cargas, y por qué. No se toca la base.
- **11.** Guardado diferido de objetivos (sección 5.6). **13.** Paginación del detalle (sección 5.3). **15.** Marca.

## 8. Pruebas [mía]
El repo no tiene tests ni ESLint (hallazgo 14).

- Se suman **Vitest** y Testing Library, solo como dependencias de desarrollo.
- **Pruebas unitarias de las funciones puras:**
  - fechas en la zona horaria de Argentina (`TZ=America/Argentina/Buenos_Aires` en el script de test);
  - clave zona + número;
  - ritmo, proyección y estado por zona;
  - KPIs del Inicio contra un set de filas de ejemplo;
  - validación del alta de clientes.
- **Algunas pruebas de componentes:** el modal de alta (errores y éxito) y la barra lateral (contraer y ítem activo).
- **Set de datos de ejemplo** (el usuario no tiene una cuenta con datos reales, 7/12):
  - un script genera archivos Excel en los formatos que aceptan los parsers actuales: partes diarios con hojas `PEDIDO n`, consumo histórico, base de clientes y listas Estuchados y Hospitalarios;
  - cubre las 6 zonas, el ejercicio anterior completo y el actual hasta hoy, objetivos de cada zona, prospectos "ALTA n" repetidos entre zonas, bajas manuales y clientes en cada nivel de inactividad;
  - se usa de dos formas: como datos de las pruebas unitarias y subiéndolo por la interfaz;
  - los archivos y el script quedan en el repo, sin datos reales.
- **Verificación final en el navegador, en modo demo:**
  - subir el mismo set en `main` (modo demo) y en la rama nueva;
  - recorrer cada pantalla, incluido el alta de clientes;
  - comparar con `main` todo lo que ya existe: cumplimiento por zona, los KPIs de la tabla de 5.8 y los reportes. Las listas de precios no se guardan en el demo de `main`, así que Líneas y los revaluados se revisan contra un cálculo a mano con el set;
  - revisar contra las reglas de 5.8 los KPIs nuevos, que no existen en `main`;
  - anotar en el PR las diferencias que explican los arreglos 3 y 7 y la regla de bajas.
- **Contra la base real:** lo verifica Mauricio en la revisión del PR, con su cuenta. El PR le deja una lista corta de qué comparar.
- No se suman pruebas de punta a punta.

## 9. Decisiones del usuario (7/12/2026)
- Dirección visual: colores de fecofar.com.ar; movimiento, componentes y tipografía de Cody. Mockups aprobados.
- Bajas manuales e inactivos de la base: fuera de inactividad y alertas (sección 5.8).
- Hallazgo 1 (Next.js y SheetJS): se actualiza como primer commit (sección 7).
- No hay una cuenta con datos reales: se desarrolla y verifica en modo demo con un set de ejemplo (sección 8).

## 10. Queda para quien implemente
- Cómo partir cada pantalla en componentes, los nombres internos y el orden de los commits.
- Duraciones y retardos exactos de cada animación, dentro de lo de la sección 4.1 y los mockups.
- Textos de estados vacíos y errores que no estén acá, en el tono de los mockups: castellano rioplatense, frases cortas y sin jerga técnica.
