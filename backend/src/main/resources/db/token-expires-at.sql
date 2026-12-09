alter table if exists token
add column if not exists expires_at timestamp(6) with time zone;