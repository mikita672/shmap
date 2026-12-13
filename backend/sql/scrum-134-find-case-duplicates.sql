select 'email' as field,
    lower(btrim(email)) as value,
    array_agg(
        id
        order by id
    ) as user_ids
from _user
group by lower(btrim(email))
having count(*) > 1
union all
select 'username',
    lower(btrim(username)),
    array_agg(
        id
        order by id
    )
from _user
group by lower(btrim(username))
having count(*) > 1
order by field,
    value;