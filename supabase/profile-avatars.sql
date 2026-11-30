alter table public.members add column if not exists avatar_url text;

drop policy if exists members_update_avatar on public.members;
create policy members_update_avatar on public.members
for update to authenticated
using (id = auth.uid() and public.is_member(class_code))
with check (id = auth.uid() and public.is_member(class_code));

grant update (avatar_url) on public.members to authenticated;
