-- Ejecutar en Supabase > SQL Editor

create table negocio (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  slug text not null unique,
  nombre text not null,
  descripcion text,
  precio text,
  ubicacion text,
  logo_url text,
  fotos text[] not null default '{}',
  color_primario text not null default '#2563eb',
  whatsapp text not null,                       -- solo dígitos, con código de país
  plantilla_mensaje text not null default 'Hola, quiero reservar {turno}. Soy {nombre}.',
  duracion_min int not null default 60,
  texto_boton text not null default 'Reservar',
  vocabulario text not null default 'turno',
  creado_el timestamptz not null default now()
);

create table regla_semanal (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references negocio(id) on delete cascade,
  dia smallint not null check (dia between 0 and 6),  -- 0 = domingo
  hora_desde time not null,
  hora_hasta time not null check (hora_hasta > hora_desde)
);

create table excepcion (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references negocio(id) on delete cascade,
  fecha date not null,
  tipo text not null check (tipo in ('bloqueo', 'extra')),
  hora_desde time,                               -- null en bloqueo = día completo
  hora_hasta time
);

create table reserva (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references negocio(id) on delete cascade,
  inicio timestamptz not null,
  fin timestamptz not null,
  cliente_nombre text not null,
  cliente_telefono text,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'confirmada', 'cancelada')),
  creada_el timestamptz not null default now()
);

-- Evita la doble reserva a nivel base de datos
create unique index reserva_turno_unico
  on reserva (negocio_id, inicio) where estado in ('pendiente', 'confirmada');

create index on regla_semanal (negocio_id);
create index on excepcion (negocio_id, fecha);
create index on reserva (negocio_id, inicio);

-- RLS
alter table negocio enable row level security;
alter table regla_semanal enable row level security;
alter table excepcion enable row level security;
alter table reserva enable row level security;

create policy negocio_publico on negocio for select using (true);
create policy negocio_dueno on negocio for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy regla_publica on regla_semanal for select using (true);
create policy regla_dueno on regla_semanal for all
  using (negocio_id in (select id from negocio where owner_id = auth.uid()))
  with check (negocio_id in (select id from negocio where owner_id = auth.uid()));

create policy excepcion_publica on excepcion for select using (true);
create policy excepcion_dueno on excepcion for all
  using (negocio_id in (select id from negocio where owner_id = auth.uid()))
  with check (negocio_id in (select id from negocio where owner_id = auth.uid()));

-- Las reservas solo las ve el dueño; el público usa las funciones de abajo
create policy reserva_dueno on reserva for all
  using (negocio_id in (select id from negocio where owner_id = auth.uid()))
  with check (negocio_id in (select id from negocio where owner_id = auth.uid()));

-- Turnos ocupados (sin datos personales)
create function turnos_ocupados(p_slug text, p_desde timestamptz, p_hasta timestamptz)
returns table (inicio timestamptz, fin timestamptz)
language sql security definer set search_path = public as $$
  select r.inicio, r.fin from reserva r
  join negocio n on n.id = r.negocio_id
  where n.slug = p_slug and r.estado in ('pendiente', 'confirmada')
    and r.inicio >= p_desde and r.inicio < p_hasta;
$$;

-- Crea la reserva "pendiente" al tocar Reservar
create function crear_reserva(p_slug text, p_inicio timestamptz, p_nombre text, p_telefono text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_negocio negocio%rowtype;
  v_id uuid;
begin
  select * into v_negocio from negocio where slug = p_slug;
  if not found then raise exception 'negocio no existe'; end if;
  if p_inicio < now() then raise exception 'turno en el pasado'; end if;
  if length(trim(p_nombre)) = 0 then raise exception 'nombre requerido'; end if;

  insert into reserva (negocio_id, inicio, fin, cliente_nombre, cliente_telefono)
  values (v_negocio.id, p_inicio, p_inicio + make_interval(mins => v_negocio.duracion_min),
          trim(p_nombre), nullif(trim(p_telefono), ''))
  returning id into v_id;
  return v_id;
end $$;

grant execute on function turnos_ocupados(text, timestamptz, timestamptz) to anon, authenticated;
grant execute on function crear_reserva(text, timestamptz, text, text) to anon, authenticated;

-- Permisos de tabla (RLS filtra qué filas se ven)
grant select on negocio, regla_semanal, excepcion to anon, authenticated;
grant insert, update, delete on negocio, regla_semanal, excepcion to authenticated;
grant select, insert, update, delete on reserva to authenticated;
