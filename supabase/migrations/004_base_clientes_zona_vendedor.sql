-- =====================================================================
-- MIGRACIÓN 004: Clave compuesta zona+cliente en base_clientes
-- =====================================================================
-- La restricción unique(user_id, nro_cliente) original no contempla que
-- existan prospectos sin número asignado (código "ALTA 1", "ALTA 2"...)
-- que se repiten en distintas zonas. Sin esta corrección, al cargar la
-- base de más de una zona un prospecto pisa al de otra zona en Supabase.
-- También se agrega la columna "vendedor", que hasta ahora se leía del
-- archivo pero no se guardaba.
-- =====================================================================

alter table public.base_clientes
  add column if not exists vendedor text;

-- Elimina la restricción vieja (el nombre por defecto de Postgres para
-- unique(user_id, nro_cliente) es "base_clientes_user_id_nro_cliente_key").
alter table public.base_clientes
  drop constraint if exists base_clientes_user_id_nro_cliente_key;

alter table public.base_clientes
  add constraint base_clientes_user_zona_nro_key unique (user_id, zona, nro_cliente);

create index if not exists idx_base_clientes_vendedor on public.base_clientes(vendedor);
