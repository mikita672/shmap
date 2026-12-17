create sequence route_request_key_seq start with 1 increment by 50;

create table route_request_key (
    id bigint not null,
    client_id uuid not null,
    created_at timestamp(6) with time zone not null,
    kind varchar(20) not null,
    route_id bigint,
    user_id integer not null,
    constraint route_request_key_pkey primary key (id),
    constraint route_request_key_kind_check check (kind in ('CREATE_ROUTE', 'ADD_STOP')),
    constraint uk_route_request_key unique (user_id, client_id),
    constraint fkamje8lcm2yiueqf5bfu0vowwp foreign key (user_id) references _user (id) on delete cascade,
    constraint fki7g843ytnu7mqspub6v4ormup foreign key (route_id) references route (id) on delete set null
);
