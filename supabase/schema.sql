create extension if not exists pgcrypto;

create table if not exists public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  nombre text,
  rol text not null default 'admin' check (rol in ('admin', 'usuario')),
  created_at timestamptz not null default now()
);

create table if not exists public.importaciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles(id) on delete restrict,
  nombre_archivo text not null,
  file_hash text not null unique,
  periodo text not null,
  fecha_operacion date not null,
  fecha_importacion timestamptz not null default now(),
  frecuencia_carga text not null default 'daily' check (frecuencia_carga in ('daily', 'monthly')),
  observaciones text,
  estado text not null default 'ok',
  cantidad_registros integer not null default 0,
  cantidad_errores integer not null default 0,
  detalle_error text
);

create table if not exists public.registros_comerciales (
  id uuid primary key default gen_random_uuid(),
  importacion_id uuid not null references public.importaciones(id) on delete cascade,
  periodo text not null,
  fecha date not null,
  fecha_carga date not null,
  nro_cliente text not null,
  razon_social text not null,
  zona text,
  fac numeric(14,2) not null,
  referencia text not null,
  precio_total_renglon numeric(14,2) not null,
  nro_cta_drog text,
  descuento_drogueria_7 numeric(14,2) not null default 0,
  importe_neto_sin_iva numeric(14,2) not null,
  codigo text,
  hash_unico text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.base_clientes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles(id) on delete cascade,
  nro_cliente text not null,
  razon_social text not null,
  zona text,
  activo boolean not null default true,
  manual_estado text check (manual_estado in ('activo', 'inactivo')),
  motivo_inactividad text,
  source_file text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, nro_cliente)
);

create table if not exists public.listas_precios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles(id) on delete restrict,
  periodo text not null,
  nombre_archivo text not null,
  fecha_carga timestamptz not null default now(),
  datos jsonb not null,
  unique (periodo, nombre_archivo)
);

create index if not exists idx_importaciones_user_periodo on public.importaciones(user_id, periodo);
create index if not exists idx_importaciones_fecha_operacion on public.importaciones(fecha_operacion);
create index if not exists idx_registros_periodo on public.registros_comerciales(periodo);
create index if not exists idx_registros_cliente on public.registros_comerciales(nro_cliente);
create index if not exists idx_registros_referencia on public.registros_comerciales(referencia);
create index if not exists idx_registros_fecha on public.registros_comerciales(fecha);
create index if not exists idx_registros_fecha_carga on public.registros_comerciales(fecha_carga);
create index if not exists idx_base_clientes_user_cliente on public.base_clientes(user_id, nro_cliente);

create or replace view public.metricas_mensuales as
select
  periodo,
  nro_cliente,
  razon_social,
  referencia,
  sum(fac) as fac_total,
  sum(precio_total_renglon) as bruto_total,
  sum(descuento_drogueria_7) as descuento_total,
  sum(importe_neto_sin_iva) as neto_total
from public.registros_comerciales
group by periodo, nro_cliente, razon_social, referencia;

create or replace view public.metricas_diarias as
select
  fecha_carga,
  count(distinct importacion_id) as archivos,
  count(*) as renglones,
  sum(importe_neto_sin_iva) as neto_total,
  sum(descuento_drogueria_7) as descuento_total
from public.registros_comerciales
group by fecha_carga;

alter table public.perfiles enable row level security;
alter table public.importaciones enable row level security;
alter table public.registros_comerciales enable row level security;
alter table public.base_clientes enable row level security;
alter table public.listas_precios enable row level security;

create policy "perfil propio" on public.perfiles
for select using (auth.uid() = id);

create policy "insertar perfil propio" on public.perfiles
for insert with check (auth.uid() = id);

create policy "usuarios autenticados ven importaciones" on public.importaciones
for select using (auth.role() = 'authenticated');

create policy "usuarios autenticados insertan importaciones" on public.importaciones
for insert with check (auth.uid() = user_id);

create policy "usuarios autenticados ven registros" on public.registros_comerciales
for select using (auth.role() = 'authenticated');

create policy "usuarios autenticados insertan registros" on public.registros_comerciales
for insert with check (
  exists (
    select 1 from public.importaciones i
    where i.id = importacion_id and i.user_id = auth.uid()
  )
);

create policy "usuarios autenticados ven base_clientes" on public.base_clientes
for select using (auth.role() = 'authenticated');

create policy "usuarios autenticados insertan base_clientes" on public.base_clientes
for insert with check (auth.uid() = user_id);

create policy "usuarios autenticados actualizan base_clientes" on public.base_clientes
for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "usuarios autenticados ven listas" on public.listas_precios
for select using (auth.role() = 'authenticated');

create policy "usuarios autenticados insertan listas" on public.listas_precios
for insert with check (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
begin
  insert into public.perfiles (id, email, nombre)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'nombre', new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();
