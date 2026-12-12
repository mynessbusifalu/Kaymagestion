-- Schéma Supabase (PostgreSQL), index, vues sécurisées (sans données fournisseur publiques),
-- RPC d'agrégation, Storage et politiques RLS pour Kayma (Carnet + Boutique E-Commerce & Dropshipping)
-- À exécuter dans l'éditeur SQL de Supabase si vous déployez hors AI Studio.

create extension if not exists "pgcrypto";

create table if not exists public.shop_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  shop_name text not null default 'Ma Boutique',
  slug text unique,
  whatsapp_number text,
  logo_url text,
  favicon_url text,
  shop_address text,
  shop_city text not null default 'Dakar',
  timezone text not null default 'Africa/Dakar',
  shop_language text not null default 'fr',
  primary_color text not null default '#059669',
  accent_color text not null default '#C59B27',
  heading_font text not null default 'Playfair Display',
  body_font text not null default 'Plus Jakarta Sans',
  announcement_text text not null default 'Livraison rapide, paiement à la livraison possible',
  opening_message text not null default 'Ouvert du lundi au samedi de 9h à 20h · Commandes 24h/24 en ligne.',
  hero_title text not null default 'Nos pièces mode et accessoires pensées pour vous',
  hero_subtitle text not null default 'Sélection de mode sénégalaise et accessoires soignés, livrés à Dakar et dans les régions.',
  hero_image_url text,
  about_title text not null default 'Notre maison',
  about_text text not null default 'Chaque pièce est choisie avec exigence entre nos ateliers partenaires au Sénégal et nos fournisseurs sélectionnés.',
  about_image_url text,
  instagram_url text,
  facebook_url text,
  tiktok_url text,
  free_delivery_threshold integer,
  express_enabled boolean not null default false,
  express_fee integer not null default 3500,
  express_label text not null default 'Livraison express (24h Dakar)',
  return_days integer not null default 7,
  policies_json text,
  currency text not null default 'FCFA',
  whatsapp_template text not null default 'Bonjour [Nom], petit rappel : vous avez un solde de [Montant] chez [Boutique]. Merci !',
  created_at timestamptz not null default now(),
  constraint shop_profiles_slug_format check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$')
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  whatsapp_number text not null,
  address text,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  type text not null check (type in ('cash_sale', 'sale_credit', 'payment')),
  payment_method text not null default 'especes' check (payment_method in ('especes', 'wave', 'orange_money')),
  amount integer not null check (amount > 0),
  note text,
  transaction_date date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  slug text not null,
  description text,
  image_url text,
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, slug)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  collection_id uuid references public.collections(id) on delete set null,
  slug text,
  name text not null,
  description text,
  price integer not null check (price > 0),
  image_url text,
  images_json text,
  selling_points_json text,
  product_type text not null default 'stock' check (product_type in ('stock', 'dropshipping')),
  track_stock boolean not null default false,
  stock_qty integer,
  is_available boolean not null default true,
  is_published boolean not null default false,
  supplier_name text,
  supplier_url text,
  supplier_price integer,
  supplier_delivery_days integer not null default 10,
  created_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null default 'Modèle',
  value text not null,
  price integer,
  image_url text not null,
  stock_qty integer,
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  fee integer not null default 0 check (fee >= 0),
  min_days integer not null default 1 check (min_days >= 0),
  max_days integer not null default 3 check (max_days >= min_days),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null,
  discount_type text not null default 'percentage' check (discount_type in ('percentage', 'fixed')),
  value integer not null check (value > 0),
  starts_at date not null default current_date,
  expires_at date,
  max_uses integer,
  used_count integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, code)
);

create table if not exists public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  subtotal_amount integer not null default 0,
  discount_code text,
  discount_amount integer not null default 0,
  delivery_zone_name text,
  delivery_fee integer not null default 0,
  is_express boolean not null default false,
  total_amount integer not null check (total_amount >= 0),
  supplier_total_cost integer not null default 0,
  profit_amount integer not null default 0,
  payment_method text not null default 'paiement_livraison',
  customer_name text not null,
  customer_whatsapp text not null,
  customer_city text,
  customer_quartier text,
  customer_address text,
  privacy_accepted boolean not null default false,
  notes text,
  status text not null default 'nouvelle' check (
    status in (
      'nouvelle',
      'confirmée',
      'payée',
      'commandée chez le fournisseur',
      'expédiée',
      'livrée',
      'annulée',
      'pending',
      'converted_debt',
      'converted_payment',
      'dismissed'
    )
  ),
  converted_transaction_id uuid references public.transactions(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.shop_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.shop_orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  variant_label text,
  image_url text,
  unit_price integer not null check (unit_price >= 0),
  supplier_unit_price integer not null default 0,
  quantity integer not null check (quantity > 0),
  line_total integer not null check (line_total >= 0)
);

-- Index sur user_id, collection_id, customer_id, created_at et transaction_date
create index if not exists shop_profiles_slug_idx on public.shop_profiles(slug);
create index if not exists customers_user_id_idx on public.customers(user_id);
create index if not exists customers_created_at_idx on public.customers(created_at);
create index if not exists transactions_user_id_idx on public.transactions(user_id);
create index if not exists transactions_customer_id_idx on public.transactions(customer_id);
create index if not exists transactions_created_at_idx on public.transactions(created_at);
create index if not exists transactions_date_idx on public.transactions(transaction_date);
create index if not exists collections_user_id_idx on public.collections(user_id);
create index if not exists products_user_id_idx on public.products(user_id);
create index if not exists products_collection_id_idx on public.products(collection_id);
create index if not exists products_created_at_idx on public.products(created_at);
create index if not exists product_variants_user_id_idx on public.product_variants(user_id);
create index if not exists product_variants_product_id_idx on public.product_variants(product_id);
create index if not exists delivery_zones_user_id_idx on public.delivery_zones(user_id);
create index if not exists discount_codes_user_id_idx on public.discount_codes(user_id);
create index if not exists shop_orders_user_id_idx on public.shop_orders(user_id);
create index if not exists shop_orders_created_at_idx on public.shop_orders(created_at);
create index if not exists shop_order_items_order_id_idx on public.shop_order_items(order_id);

alter table public.shop_profiles enable row level security;
alter table public.customers enable row level security;
alter table public.transactions enable row level security;
alter table public.collections enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.discount_codes enable row level security;
alter table public.shop_orders enable row level security;
alter table public.shop_order_items enable row level security;

-- Profils boutique
drop policy if exists "Les propriétaires gèrent leur profil" on public.shop_profiles;
create policy "Les propriétaires gèrent leur profil"
  on public.shop_profiles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Lecture publique des boutiques actives" on public.shop_profiles;
create policy "Lecture publique des boutiques actives"
  on public.shop_profiles for select
  using (slug is not null);

-- Clients & Transactions
drop policy if exists "Les propriétaires gèrent leurs clients" on public.customers;
create policy "Les propriétaires gèrent leurs clients"
  on public.customers for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Les propriétaires gèrent leurs transactions" on public.transactions;
create policy "Les propriétaires gèrent leurs transactions"
  on public.transactions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Collections
drop policy if exists "Les propriétaires gèrent leurs collections" on public.collections;
create policy "Les propriétaires gèrent leurs collections"
  on public.collections for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Lecture publique des collections publiées" on public.collections;
create policy "Lecture publique des collections publiées"
  on public.collections for select
  using (
    is_published = true
    and exists (
      select 1 from public.shop_profiles sp
      where sp.user_id = collections.user_id and sp.slug is not null
    )
  );

-- Produits (les champs fournisseur sont exclus via public_products_view)
drop policy if exists "Les propriétaires gèrent leurs produits" on public.products;
create policy "Les propriétaires gèrent leurs produits"
  on public.products for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Lecture publique des produits publiés" on public.products;
create policy "Lecture publique des produits publiés"
  on public.products for select
  using (
    is_available = true
    and is_published = true
    and exists (
      select 1 from public.shop_profiles sp
      where sp.user_id = products.user_id and sp.slug is not null
    )
  );

-- Variantes
drop policy if exists "Les propriétaires gèrent leurs variantes" on public.product_variants;
create policy "Les propriétaires gèrent leurs variantes"
  on public.product_variants for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Lecture publique des variantes disponibles" on public.product_variants;
create policy "Lecture publique des variantes disponibles"
  on public.product_variants for select
  using (
    is_available = true
    and exists (
      select 1 from public.products p
      where p.id = product_variants.product_id
        and p.is_available = true
        and p.is_published = true
    )
  );

-- Zones de livraison
drop policy if exists "Les propriétaires gèrent leurs zones" on public.delivery_zones;
create policy "Les propriétaires gèrent leurs zones"
  on public.delivery_zones for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Lecture publique des zones actives" on public.delivery_zones;
create policy "Lecture publique des zones actives"
  on public.delivery_zones for select
  using (
    is_active = true
    and exists (
      select 1 from public.shop_profiles sp
      where sp.user_id = delivery_zones.user_id and sp.slug is not null
    )
  );

-- Codes promo (privés au propriétaire ; validation via Edge/API)
drop policy if exists "Les propriétaires gèrent leurs codes promo" on public.discount_codes;
create policy "Les propriétaires gèrent leurs codes promo"
  on public.discount_codes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Commandes boutique & lignes de commande
drop policy if exists "Les propriétaires gèrent leurs commandes boutique" on public.shop_orders;
create policy "Les propriétaires gèrent leurs commandes boutique"
  on public.shop_orders for select
  using (auth.uid() = user_id);

drop policy if exists "Les propriétaires mettent à jour leurs commandes" on public.shop_orders;
create policy "Les propriétaires mettent à jour leurs commandes"
  on public.shop_orders for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Les visiteurs enregistrent une commande" on public.shop_orders;
create policy "Les visiteurs enregistrent une commande"
  on public.shop_orders for insert
  with check (
    exists (
      select 1 from public.shop_profiles sp
      where sp.user_id = shop_orders.user_id and sp.slug is not null
    )
  );

drop policy if exists "Les propriétaires lisent les lignes de commandes" on public.shop_order_items;
create policy "Les propriétaires lisent les lignes de commandes"
  on public.shop_order_items for select
  using (
    exists (
      select 1 from public.shop_orders so
      where so.id = shop_order_items.order_id and so.user_id = auth.uid()
    )
  );

drop policy if exists "Les visiteurs ajoutent des lignes à leur commande" on public.shop_order_items;
create policy "Les visiteurs ajoutent des lignes à leur commande"
  on public.shop_order_items for insert
  with check (
    exists (
      select 1 from public.shop_orders so
      join public.shop_profiles sp on sp.user_id = so.user_id
      where so.id = shop_order_items.order_id and sp.slug is not null
    )
  );

-- Vue publique stricte : n'expose JAMAIS supplier_name, supplier_url, supplier_price
create or replace view public.public_products_view as
select
  p.id,
  p.user_id,
  p.collection_id,
  p.slug,
  p.name,
  p.description,
  p.price,
  p.image_url,
  p.images_json,
  p.selling_points_json,
  p.product_type,
  p.track_stock,
  p.stock_qty,
  p.supplier_delivery_days,
  p.created_at
from public.products p
where p.is_available = true and p.is_published = true;

-- Bucket Storage Supabase pour les photos produits, variantes et logos
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "Images produits lisibles publiquement" on storage.objects;
create policy "Images produits lisibles publiquement"
  on storage.objects for select
  using (bucket_id = 'product-images');

drop policy if exists "Les propriétaires ajoutent leurs images produits" on storage.objects;
create policy "Les propriétaires ajoutent leurs images produits"
  on storage.objects for insert
  with check (
    bucket_id = 'product-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Les propriétaires modifient leurs images produits" on storage.objects;
create policy "Les propriétaires modifient leurs images produits"
  on storage.objects for update
  using (
    bucket_id = 'product-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Les propriétaires suppriment leurs images produits" on storage.objects;
create policy "Les propriétaires suppriment leurs images produits"
  on storage.objects for delete
  using (
    bucket_id = 'product-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Vue sécurisée (security_invoker = true respecte la RLS de l'utilisateur connecté)
create or replace view public.customer_balances_summary
with (security_invoker = true) as
select
  c.id,
  c.user_id,
  c.name,
  c.whatsapp_number,
  coalesce(sum(case when t.type = 'sale_credit' then t.amount else 0 end), 0)::bigint as total_debt,
  coalesce(sum(case when t.type = 'payment' then t.amount else 0 end), 0)::bigint as total_paid,
  coalesce(sum(case when t.type = 'sale_credit' then t.amount else -t.amount end), 0)::bigint as balance,
  max(t.transaction_date) as last_transaction_date
from public.customers c
left join public.transactions t
  on t.customer_id = c.id and t.user_id = c.user_id
group by c.id, c.user_id, c.name, c.whatsapp_number;

-- Fonction RPC pour les flux quotidiens ou mensuels (respecte RLS via SECURITY INVOKER)
create or replace function public.get_kayma_cashflow(
  p_start date,
  p_end date,
  p_granularity text default 'day'
)
returns table (
  bucket text,
  revenue bigint,
  debts bigint,
  payments bigint
)
language sql
security invoker
as $$
  select
    case
      when p_granularity = 'month' then to_char(t.transaction_date, 'YYYY-MM')
      else to_char(t.transaction_date, 'YYYY-MM-DD')
    end as bucket,
    coalesce(sum(case when t.type in ('cash_sale', 'sale_credit') then t.amount else 0 end), 0)::bigint as revenue,
    coalesce(sum(case when t.type = 'sale_credit' then t.amount else 0 end), 0)::bigint as debts,
    coalesce(sum(case when t.type = 'payment' then t.amount else 0 end), 0)::bigint as payments
  from public.transactions t
  where t.user_id = auth.uid()
    and t.transaction_date >= p_start
    and t.transaction_date <= p_end
  group by 1
  order by 1 asc;
$$;
