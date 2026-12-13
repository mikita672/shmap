begin;
create or replace function pg_temp.jwt_exp(jwt text) returns timestamptz language sql strict as $$
select to_timestamp(
        (
            convert_from(
                decode(
                    rpad(
                        translate(split_part(jwt, '.', 2), '-_', '+/'),
                        (length(split_part(jwt, '.', 2)) + 3) / 4 * 4,
                        '='
                    ),
                    'base64'
                ),
                'UTF8'
            )::json->>'exp'
        )::bigint
    ) $$;
update token
set expires_at = pg_temp.jwt_exp(token)
where expires_at is null;
alter table token
alter column expires_at
set not null;
commit;