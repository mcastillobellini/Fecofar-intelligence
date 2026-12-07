-- =====================================================================
-- MIGRACIÓN 003: Vendedor y origen en registros_comerciales
-- =====================================================================
-- Necesaria para la carga de consumos históricos por zona, que trae
-- vendedor por línea (a diferencia del Parte Diario, que no lo traía).
-- Se agrega también "origen" para poder distinguir en el dashboard
-- entre datos del Parte Diario y datos de carga histórica.
-- =====================================================================

alter table public.registros_comerciales
  add column if not exists vendedor text,
  add column if not exists origen text not null default 'parte_diario'
    check (origen in ('parte_diario', 'consumo_historico'));

create index if not exists idx_registros_origen on public.registros_comerciales(origen);
create index if not exists idx_registros_vendedor on public.registros_comerciales(vendedor);
