alter table public.messages add column if not exists cc_ids uuid[] not null default '{}';
alter table public.messages add column if not exists cc_names text[] not null default '{}';
alter table public.drafts add column if not exists cc_text text not null default '';
alter table public.drafts add column if not exists bcc_text text not null default '';

create table if not exists public.message_bcc (
  message_id uuid primary key references public.messages(id) on delete cascade,
  class_code text not null,
  bcc_ids uuid[] not null default '{}',
  bcc_names text[] not null default '{}'
);

alter table public.message_bcc enable row level security;

create index if not exists messages_cc_ids_idx on public.messages using gin (cc_ids);
create index if not exists message_bcc_class_idx on public.message_bcc (class_code);

drop policy if exists message_bcc_select on public.message_bcc;
create policy message_bcc_select on public.message_bcc
for select to authenticated
using (
  public.is_member(class_code)
  and (
    public.is_teacher(class_code)
    or exists (
      select 1
      from public.messages m
      where m.id = message_id
        and m.class_code = class_code
        and m.from_id = auth.uid()
    )
  )
);

drop policy if exists message_bcc_insert on public.message_bcc;
create policy message_bcc_insert on public.message_bcc
for insert to authenticated
with check (
  public.is_member(class_code)
  and exists (
    select 1
    from public.messages m
    where m.id = message_id
      and m.class_code = class_code
      and m.from_id = auth.uid()
  )
);

revoke all on public.message_bcc from anon, authenticated;
grant select, insert on public.message_bcc to authenticated;
