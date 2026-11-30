-- Ofertas Verificadas — esquema base (Supabase / Postgres)
-- Núcleo interno: ninguna tabla depende de una tienda concreta;
-- cada fuente externa entra por su adaptador y llena estas tablas.

-- Tiendas fuente (Mercado Libre, Amazon MX, AliExpress, ...)
create table if not exists stores (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique,            -- 'mercadolibre', 'amazon-mx'
  name              text not null,
  base_url          text,
  affiliate_program text,                            -- nombre del programa de afiliados
  active            boolean not null default true,
  created_at        timestamptz not null default now()
);

-- Vendedores dentro de cada tienda
create table if not exists sellers (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references stores(id) on delete cascade,
  external_id text,                                  -- id del vendedor en la tienda origen
  name        text not null,
  reputation  integer check (reputation between 0 and 100),  -- null = sin dato, nunca inventado
  sales       integer,
  official    boolean not null default false,        -- tienda oficial de la marca
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (store_id, external_id)
);

-- Producto canónico: el mismo artículo agrupado entre tiendas
create table if not exists canonical_products (
  id         uuid primary key default gen_random_uuid(),
  brand      text,
  model      text,
  title      text not null,                          -- título representativo del grupo
  category   text,                                   -- 'tecnologia' | 'hogar' en la MVP
  specs      jsonb not null default '{}'::jsonb,     -- especificaciones clave (capacidad, memoria, ...)
  match_key  text not null,                          -- clave de emparejamiento (ver src/matching.js)
  certainty  text not null default 'baja' check (certainty in ('alta','baja')),
  created_at timestamptz not null default now()
);
create index if not exists idx_canonical_match_key on canonical_products (match_key);
create index if not exists idx_canonical_category  on canonical_products (category);

-- Publicación concreta de un producto en una tienda
create table if not exists listings (
  id                   uuid primary key default gen_random_uuid(),
  canonical_product_id uuid references canonical_products(id) on delete set null,
  store_id             uuid not null references stores(id) on delete cascade,
  seller_id            uuid references sellers(id) on delete set null,
  external_id          text,                          -- id de la publicación en la tienda origen
  title                text not null,
  variant              text,                          -- variante (color, capacidad) sin mezclar precios
  specs                jsonb not null default '{}'::jsonb,
  price                numeric(12,2) not null,
  shipping             numeric(12,2) not null default 0,
  import_fees          numeric(12,2) not null default 0,
  currency             text not null default 'MXN',
  stock                boolean,
  delivery_days        integer,
  returns_days         integer,
  claimed_discount_pct numeric(5,2),                  -- descuento ANUNCIADO por el vendedor (no el real)
  url                  text not null,
  affiliate_url        text,                          -- url con enlace de afiliado, cuando exista
  active               boolean not null default true, -- sin stock o caducada -> false, sale del feed
  first_seen_at        timestamptz not null default now(),
  last_seen_at         timestamptz not null default now(),
  unique (store_id, external_id)
);
create index if not exists idx_listings_canonical on listings (canonical_product_id);
create index if not exists idx_listings_active    on listings (active) where active;

-- Historial propio de precios: el activo del negocio (mediana de 30 días)
create table if not exists price_observations (
  id          bigint generated always as identity primary key,
  listing_id  uuid not null references listings(id) on delete cascade,
  price       numeric(12,2) not null,
  shipping    numeric(12,2) not null default 0,
  import_fees numeric(12,2) not null default 0,
  total_price numeric(12,2) generated always as (price + shipping + import_fees) stored,
  observed_at timestamptz not null default now()
);
create index if not exists idx_obs_listing_time on price_observations (listing_id, observed_at desc);

-- Alertas de precio objetivo por usuario
create table if not exists price_alerts (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null,
  canonical_product_id uuid not null references canonical_products(id) on delete cascade,
  target_total         numeric(12,2) not null,        -- avisar cuando el total puesto en casa baje a esto
  channel              text not null default 'whatsapp' check (channel in ('whatsapp','push','email')),
  active               boolean not null default true,
  triggered_at         timestamptz,
  created_at           timestamptz not null default now()
);
create index if not exists idx_alerts_product on price_alerts (canonical_product_id) where active;

-- Clics salientes hacia la tienda (atribución de afiliado)
create table if not exists affiliate_clicks (
  id         bigint generated always as identity primary key,
  listing_id uuid not null references listings(id) on delete cascade,
  user_id    uuid,
  referrer   text,
  clicked_at timestamptz not null default now()
);
create index if not exists idx_clicks_listing_time on affiliate_clicks (listing_id, clicked_at desc);

-- Estado de cada fuente: una tienda caída se VE, no se disimula
create table if not exists source_status (
  store_id       uuid primary key references stores(id) on delete cascade,
  status         text not null default 'pendiente' check (status in ('ok','error','pendiente','pausada')),
  last_run_at    timestamptz,
  last_success_at timestamptz,
  listings_seen  integer not null default 0,
  last_error     text,
  updated_at     timestamptz not null default now()
);
