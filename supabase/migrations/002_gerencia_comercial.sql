-- =====================================================================
-- MIGRACIÓN 002: Módulos de Gerencia Comercial (FECOFAR Intelligence)
-- =====================================================================
-- Esta migración AGREGA tablas nuevas sobre el schema existente
-- (perfiles, importaciones, registros_comerciales, base_clientes,
-- listas_precios). No modifica ni borra nada de lo ya construido.
--
-- Orden de ejecución: correr DESPUÉS del schema.sql original.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1) EJERCICIOS FISCALES Y BIMESTRES
-- ---------------------------------------------------------------------
-- El ejercicio fiscal de FECOFAR corre de julio a junio, dividido en
-- 6 bimestres. Se modela como tabla en vez de hardcodear fechas en el
-- código, para poder ajustar sin tocar TypeScript.

create table if not exists public.ejercicios_fiscales (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,          -- ej: "2026-2027"
  fecha_inicio date not null,           -- 1 de julio
  fecha_fin date not null,              -- 30 de junio
  created_at timestamptz not null default now()
);

create table if not exists public.bimestres (
  id uuid primary key default gen_random_uuid(),
  ejercicio_fiscal_id uuid not null references public.ejercicios_fiscales(id) on delete cascade,
  numero smallint not null check (numero between 1 and 6),
  nombre text not null,                 -- ej: "B1 (Ago-Sep)"
  fecha_inicio date not null,
  fecha_fin date not null,
  unique (ejercicio_fiscal_id, numero)
);

create index if not exists idx_bimestres_ejercicio on public.bimestres(ejercicio_fiscal_id);


-- ---------------------------------------------------------------------
-- 2) ZONAS Y VENDEDORES
-- ---------------------------------------------------------------------

create table if not exists public.zonas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  potencial numeric(14,2),              -- potencial de venta estimado de la zona
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.vendedores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  email text,
  zona_id uuid references public.zonas(id) on delete set null,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_vendedores_zona on public.vendedores(zona_id);

-- Nota: una zona puede tener más de un vendedor asignado a lo largo del
-- tiempo; si necesitan exclusividad 1 zona = 1 vendedor activo, se agrega
-- un unique parcial más adelante (unique(zona_id) where activo).


-- ---------------------------------------------------------------------
-- 3) VADEMÉCUM (PRODUCTOS) E HISTORIAL DE PRECIOS
-- ---------------------------------------------------------------------

create table if not exists public.productos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  ean text,
  certificado text,
  pack text,
  descripcion text not null,
  principio_activo text,
  familia_terapeutica text,
  linea_comercial text,
  tipo_venta text,                      -- ej: venta libre, receta, etc.
  precio_vigente numeric(14,2),
  estado text not null default 'activo' check (estado in ('activo', 'discontinuado')),
  es_estrategico boolean not null default false,
  es_linea_cronica boolean not null default false,
  fecha_lanzamiento date,
  proximo_vencimiento date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_productos_familia on public.productos(familia_terapeutica);
create index if not exists idx_productos_linea_cronica on public.productos(es_linea_cronica) where es_linea_cronica = true;

-- Cada vez que entra una lista de precios nueva, se guarda un registro
-- por producto/período. Esto permite: detectar cambios de precio,
-- revalorizar estadística acumulada, y reindexar el Balance Comercial.
create table if not exists public.historial_precios (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references public.productos(id) on delete cascade,
  periodo text not null,                -- ej: "2026-07"
  precio numeric(14,2) not null,
  nombre_archivo_lista text,
  fecha_carga timestamptz not null default now(),
  unique (producto_id, periodo)
);

create index if not exists idx_historial_precios_periodo on public.historial_precios(periodo);


-- ---------------------------------------------------------------------
-- 4) OBJETIVOS MENSUALES
-- ---------------------------------------------------------------------
-- Cargados manualmente por Dirección. El sistema NUNCA los calcula,
-- solo los agrega (bimestral/anual) y compara contra ventas reales.

create table if not exists public.objetivos_mensuales (
  id uuid primary key default gen_random_uuid(),
  ejercicio_fiscal_id uuid not null references public.ejercicios_fiscales(id),
  bimestre_id uuid not null references public.bimestres(id),
  periodo text not null,                -- ej: "2026-08"
  zona_id uuid references public.zonas(id) on delete cascade,
  vendedor_id uuid references public.vendedores(id) on delete cascade,
  objetivo_venta numeric(14,2) not null,
  objetivo_crecimiento numeric(6,2),     -- porcentaje, opcional
  observaciones text,
  created_by uuid references public.perfiles(id),
  created_at timestamptz not null default now(),
  constraint objetivo_tiene_destino check (
    zona_id is not null or vendedor_id is not null
  )
);

create unique index if not exists uq_objetivo_zona_periodo
  on public.objetivos_mensuales(zona_id, periodo) where zona_id is not null;
create unique index if not exists uq_objetivo_vendedor_periodo
  on public.objetivos_mensuales(vendedor_id, periodo) where vendedor_id is not null;
create index if not exists idx_objetivos_periodo on public.objetivos_mensuales(periodo);


-- ---------------------------------------------------------------------
-- 5) BALANCE COMERCIAL
-- ---------------------------------------------------------------------
-- Regla FECOFAR:
--   - Si no se cumple el objetivo del mes -> se genera deuda, que se
--     acumula y se reindexa cada vez que sube la lista de precios.
--   - Si se supera el objetivo -> saldo positivo, que NO se reindexa
--     y solo se usa para el cálculo del resultado bimestral.
-- Se mantiene una fila por zona/vendedor y período (snapshot mensual),
-- de forma que el histórico completo quede trazable.

create table if not exists public.balance_comercial (
  id uuid primary key default gen_random_uuid(),
  zona_id uuid references public.zonas(id) on delete cascade,
  vendedor_id uuid references public.vendedores(id) on delete cascade,
  periodo text not null,
  objetivo_venta numeric(14,2) not null,
  venta_real numeric(14,2) not null default 0,
  saldo_deuda numeric(14,2) not null default 0,      -- se reindexa con listas de precios
  saldo_positivo numeric(14,2) not null default 0,    -- fijo, no se reindexa
  ultima_lista_aplicada text,            -- referencia a la lista usada para reindexar
  updated_at timestamptz not null default now(),
  constraint balance_tiene_destino check (
    zona_id is not null or vendedor_id is not null
  )
);

create unique index if not exists uq_balance_zona_periodo
  on public.balance_comercial(zona_id, periodo) where zona_id is not null;
create unique index if not exists uq_balance_vendedor_periodo
  on public.balance_comercial(vendedor_id, periodo) where vendedor_id is not null;


-- ---------------------------------------------------------------------
-- 6) CAMPAÑAS COMERCIALES
-- ---------------------------------------------------------------------

create table if not exists public.campanas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  tipo text not null check (tipo in (
    'lanzamiento', 'promocion', 'proximo_vencimiento',
    'reactivacion', 'estacional'
  )),
  fecha_inicio date not null,
  fecha_fin date not null,
  objetivo_venta numeric(14,2),
  objetivo_cobertura numeric(6,2),       -- porcentaje de clientes objetivo a alcanzar
  created_at timestamptz not null default now()
);

-- Tablas de asociación (una campaña puede tocar varios productos,
-- clientes y zonas a la vez)
create table if not exists public.campana_productos (
  campana_id uuid not null references public.campanas(id) on delete cascade,
  producto_id uuid not null references public.productos(id) on delete cascade,
  primary key (campana_id, producto_id)
);

create table if not exists public.campana_zonas (
  campana_id uuid not null references public.campanas(id) on delete cascade,
  zona_id uuid not null references public.zonas(id) on delete cascade,
  primary key (campana_id, zona_id)
);

create table if not exists public.campana_clientes (
  campana_id uuid not null references public.campanas(id) on delete cascade,
  base_cliente_id uuid not null references public.base_clientes(id) on delete cascade,
  primary key (campana_id, base_cliente_id)
);


-- ---------------------------------------------------------------------
-- 7) EXTENSIÓN DE TABLAS EXISTENTES
-- ---------------------------------------------------------------------
-- Se agregan columnas de relación SIN borrar las columnas de texto
-- actuales (zona, referencia, codigo), para poder migrar los datos
-- de a poco sin romper el importador ni el dashboard actual.

alter table public.base_clientes
  add column if not exists zona_id uuid references public.zonas(id) on delete set null,
  add column if not exists vendedor_id uuid references public.vendedores(id) on delete set null;

create index if not exists idx_base_clientes_zona_id on public.base_clientes(zona_id);
create index if not exists idx_base_clientes_vendedor_id on public.base_clientes(vendedor_id);

alter table public.registros_comerciales
  add column if not exists producto_id uuid references public.productos(id) on delete set null;

create index if not exists idx_registros_producto_id on public.registros_comerciales(producto_id);


-- ---------------------------------------------------------------------
-- 8) ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
-- Zonas, vendedores, productos, objetivos, balance y campañas son datos
-- de la organización (no por usuario), siguiendo el mismo patrón que
-- "importaciones ven todos los autenticados" del schema original.

alter table public.ejercicios_fiscales enable row level security;
alter table public.bimestres enable row level security;
alter table public.zonas enable row level security;
alter table public.vendedores enable row level security;
alter table public.productos enable row level security;
alter table public.historial_precios enable row level security;
alter table public.objetivos_mensuales enable row level security;
alter table public.balance_comercial enable row level security;
alter table public.campanas enable row level security;
alter table public.campana_productos enable row level security;
alter table public.campana_zonas enable row level security;
alter table public.campana_clientes enable row level security;

-- Lectura abierta a autenticados (mismo criterio que el resto del sistema)
create policy "autenticados ven ejercicios_fiscales" on public.ejercicios_fiscales for select using (auth.role() = 'authenticated');
create policy "autenticados ven bimestres" on public.bimestres for select using (auth.role() = 'authenticated');
create policy "autenticados ven zonas" on public.zonas for select using (auth.role() = 'authenticated');
create policy "autenticados ven vendedores" on public.vendedores for select using (auth.role() = 'authenticated');
create policy "autenticados ven productos" on public.productos for select using (auth.role() = 'authenticated');
create policy "autenticados ven historial_precios" on public.historial_precios for select using (auth.role() = 'authenticated');
create policy "autenticados ven objetivos_mensuales" on public.objetivos_mensuales for select using (auth.role() = 'authenticated');
create policy "autenticados ven balance_comercial" on public.balance_comercial for select using (auth.role() = 'authenticated');
create policy "autenticados ven campanas" on public.campanas for select using (auth.role() = 'authenticated');
create policy "autenticados ven campana_productos" on public.campana_productos for select using (auth.role() = 'authenticated');
create policy "autenticados ven campana_zonas" on public.campana_zonas for select using (auth.role() = 'authenticated');
create policy "autenticados ven campana_clientes" on public.campana_clientes for select using (auth.role() = 'authenticated');

-- Escritura abierta a autenticados. Si más adelante quieren restringir
-- la carga de objetivos solo a un rol "gerente", conviene agregar una
-- columna de rol específico en perfiles y condicionar el insert acá.
create policy "autenticados escriben ejercicios_fiscales" on public.ejercicios_fiscales for insert with check (auth.role() = 'authenticated');
create policy "autenticados escriben bimestres" on public.bimestres for insert with check (auth.role() = 'authenticated');
create policy "autenticados escriben zonas" on public.zonas for insert with check (auth.role() = 'authenticated');
create policy "autenticados actualizan zonas" on public.zonas for update using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "autenticados escriben vendedores" on public.vendedores for insert with check (auth.role() = 'authenticated');
create policy "autenticados actualizan vendedores" on public.vendedores for update using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "autenticados escriben productos" on public.productos for insert with check (auth.role() = 'authenticated');
create policy "autenticados actualizan productos" on public.productos for update using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "autenticados escriben historial_precios" on public.historial_precios for insert with check (auth.role() = 'authenticated');
create policy "autenticados escriben objetivos_mensuales" on public.objetivos_mensuales for insert with check (auth.role() = 'authenticated');
create policy "autenticados actualizan objetivos_mensuales" on public.objetivos_mensuales for update using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "autenticados escriben balance_comercial" on public.balance_comercial for insert with check (auth.role() = 'authenticated');
create policy "autenticados actualizan balance_comercial" on public.balance_comercial for update using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "autenticados escriben campanas" on public.campanas for insert with check (auth.role() = 'authenticated');
create policy "autenticados actualizan campanas" on public.campanas for update using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "autenticados escriben campana_productos" on public.campana_productos for insert with check (auth.role() = 'authenticated');
create policy "autenticados escriben campana_zonas" on public.campana_zonas for insert with check (auth.role() = 'authenticated');
create policy "autenticados escriben campana_clientes" on public.campana_clientes for insert with check (auth.role() = 'authenticated');


-- ---------------------------------------------------------------------
-- 9) VISTA DE APOYO: cumplimiento mensual (objetivo vs. venta real)
-- ---------------------------------------------------------------------
-- Cruza objetivos cargados manualmente con ventas reales ya existentes
-- en registros_comerciales, agrupando por zona (vía base_clientes).

create or replace view public.cumplimiento_mensual_zona as
select
  o.zona_id,
  z.nombre as zona_nombre,
  o.periodo,
  o.objetivo_venta,
  coalesce(sum(rc.importe_neto_sin_iva), 0) as venta_real,
  case when o.objetivo_venta > 0
    then round((coalesce(sum(rc.importe_neto_sin_iva), 0) / o.objetivo_venta) * 100, 2)
    else null
  end as porcentaje_cumplimiento
from public.objetivos_mensuales o
join public.zonas z on z.id = o.zona_id
left join public.base_clientes bc on bc.zona_id = o.zona_id
left join public.registros_comerciales rc
  on rc.nro_cliente = bc.nro_cliente
  and rc.periodo = o.periodo
where o.zona_id is not null
group by o.zona_id, z.nombre, o.periodo, o.objetivo_venta;
