-- マゾ豚密輸ゲーム — オンライン対戦のスキーマ
--
-- 【CLAUDE.md §1.10】サーバ権威型。
-- クライアントはこのテーブルを **直接読めない**。密輸額が査察官に漏れるため。
-- 読み書きはすべて Edge Function（supabase/functions/game）経由で行い、
-- 秘匿処理（redact）を通した結果だけを返す。

create schema if not exists mazobuta;

-- ---------------------------------------------------------------------------
-- ルーム（権威ある盤面。密輸額 case_amount を含むため直接公開しない）
-- ---------------------------------------------------------------------------
create table if not exists mazobuta.rooms (
  code              text primary key,
  host_seat         text not null default 'P1' check (host_seat in ('P1', 'P2')),
  started           boolean not null default false,
  -- core の GameState をそのまま保持する（判定は Edge Function 上の core が行う）
  game              jsonb,
  -- 尋問は演出のみ。判定に影響しない（CLAUDE.md §1.9）
  interrogation     jsonb not null default
    '{"stage":"idle","questionId":null,"answerId":null,"used":false,"log":[]}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on column mazobuta.rooms.game is
  'core の GameState。caseAmount を含むため、クライアントへは redact 後のみ返す';

-- ---------------------------------------------------------------------------
-- 参加者（席）
-- ---------------------------------------------------------------------------
create table if not exists mazobuta.room_players (
  code        text not null references mazobuta.rooms(code) on delete cascade,
  seat        text not null check (seat in ('P1', 'P2')),
  name        text not null,
  -- 再接続用。クライアントは自分のトークンしか知らない
  token       uuid not null default gen_random_uuid(),
  connected   boolean not null default true,
  joined_at   timestamptz not null default now(),
  primary key (code, seat)
);

create index if not exists room_players_token_idx on mazobuta.room_players (token);

-- ---------------------------------------------------------------------------
-- 変更通知（Realtime 用）
--
-- クライアントはこのテーブルの INSERT を購読し、通知を受けたら
-- Edge Function の `state` アクションで **自分向けに秘匿された** 盤面を取り直す。
-- 通知そのものには盤面を含めない（含めると秘匿が破れる）。
-- ---------------------------------------------------------------------------
create table if not exists mazobuta.room_events (
  id          bigserial primary key,
  code        text not null references mazobuta.rooms(code) on delete cascade,
  -- 'state' / 'player-joined' / 'player-left' など。盤面データは入れない
  kind        text not null,
  created_at  timestamptz not null default now()
);

create index if not exists room_events_code_idx on mazobuta.room_events (code, id desc);

-- ---------------------------------------------------------------------------
-- RLS: クライアント（anon / authenticated）からの直接アクセスを全面的に禁止する
--
-- Edge Function は service_role キーで接続するため RLS を迂回できる。
-- ポリシーを1つも作らないことで「デフォルト拒否」になる。
-- ---------------------------------------------------------------------------
alter table mazobuta.rooms          enable row level security;
alter table mazobuta.room_players   enable row level security;
alter table mazobuta.room_events    enable row level security;

revoke all on all tables in schema mazobuta from anon, authenticated;
revoke all on schema mazobuta from anon, authenticated;

-- room_events だけは Realtime の購読に必要な最小権限を与える。
-- 盤面を含まないため、読まれても秘匿は破れない。
grant usage on schema mazobuta to anon, authenticated;
grant select on mazobuta.room_events to anon, authenticated;

create policy "read room events" on mazobuta.room_events
  for select to anon, authenticated
  using (true);

-- Realtime の publication に追加する
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'mazobuta'
      and tablename = 'room_events'
  ) then
    alter publication supabase_realtime add table mazobuta.room_events;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 掃除: 誰も繋いでいない古いルームを消す
-- ---------------------------------------------------------------------------
create or replace function mazobuta.sweep_rooms(max_age interval default '1 hour')
returns integer
language plpgsql
security definer
set search_path = mazobuta, public
as $$
declare
  removed integer;
begin
  with dead as (
    delete from mazobuta.rooms r
    where r.updated_at < now() - max_age
      and not exists (
        select 1 from mazobuta.room_players p
        where p.code = r.code and p.connected
      )
    returning 1
  )
  select count(*) into removed from dead;
  return removed;
end $$;

revoke all on function mazobuta.sweep_rooms(interval) from anon, authenticated;
