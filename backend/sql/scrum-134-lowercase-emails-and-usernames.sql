begin;
do $$ begin if exists (
    select 1
    from _user
    group by lower(btrim(email))
    having count(*) > 1
)
or exists (
    select 1
    from _user
    group by lower(btrim(username))
    having count(*) > 1
) then raise exception 'Case duplicates in _user: resolve them first (scrum-134-find-case-duplicates.sql)';
end if;
end $$;
update _user
set email = lower(btrim(email)),
    username = lower(btrim(username))
where email <> lower(btrim(email))
    or username <> lower(btrim(username));
alter table _user
add constraint ck_user_email_lowercase check (email = lower(btrim(email))),
    add constraint ck_user_username_lowercase check (username = lower(btrim(username)));
commit;