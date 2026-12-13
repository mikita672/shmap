begin;
do $$
declare target record;
old_name text;
begin for target in
select *
from (
        values ('email', 'uk_user_email'),
            ('username', 'uk_user_username')
    ) as t(column_name, constraint_name) loop for old_name in
select c.conname
from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid
    and a.attname = target.column_name
where c.conrelid = '_user'::regclass
    and c.contype = 'u'
    and c.conkey = array [a.attnum]
    and c.conname <> target.constraint_name loop if exists (
        select 1
        from pg_constraint
        where conrelid = '_user'::regclass
            and conname = target.constraint_name
    ) then execute format('alter table _user drop constraint %I', old_name);
else execute format(
    'alter table _user rename constraint %I to %I',
    old_name,
    target.constraint_name
);
end if;
end loop;
end loop;
end $$;
commit;