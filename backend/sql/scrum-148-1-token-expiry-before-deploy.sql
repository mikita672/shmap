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
alter table token
add column if not exists expires_at timestamp(6) with time zone;
delete from token
where revoked
    or expired;
update token
set expires_at = pg_temp.jwt_exp(token)
where expires_at is null;
delete from token
where expires_at < now();
commit;