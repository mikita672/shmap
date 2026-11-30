begin;

update _user u
set email = 'dup' || u.id || '-' || lower(btrim(u.email))
where exists (select 1
              from _user older
              where lower(btrim(older.email)) = lower(btrim(u.email))
                and older.id < u.id);

update _user u
set username = lower(btrim(u.username)) || '_' || u.id
where exists (select 1
              from _user older
              where lower(btrim(older.username)) = lower(btrim(u.username))
                and older.id < u.id);

update _user
set email = lower(btrim(email)),
    username = lower(btrim(username))
where email <> lower(btrim(email))
   or username <> lower(btrim(username));

alter table _user
    add constraint ck_user_email_lowercase check (email = lower(btrim(email))),
    add constraint ck_user_username_lowercase check (username = lower(btrim(username)));

commit;
