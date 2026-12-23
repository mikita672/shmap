alter table route
alter column chat_id drop not null,
    drop constraint fk437rb3bsb5kcpirbjy3ihe5mi,
    add constraint fk_route_chat foreign key (chat_id) references chat (id) on delete
set null,
    add constraint ck_route_chat check (
        chat_id is not null
        or finished_on is not null
    );