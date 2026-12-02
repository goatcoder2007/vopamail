create or replace function public.section_members(code text)
returns setof public.members
language sql
stable
security definer
set search_path = public, extensions
as $$
  select m.*
  from public.members m
  where public.is_member(code)
    and (
      m.class_code = code
      or (
        m.role = 'teacher'
        and exists (
          select 1
          from public.teacher_sections ts
          where ts.teacher_id = m.id and ts.class_code = code
        )
      )
    );
$$;

revoke all on function public.section_members(text) from public, anon;
grant execute on function public.section_members(text) to authenticated;
