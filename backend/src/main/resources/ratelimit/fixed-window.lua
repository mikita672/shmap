local mode = ARGV[1]
local wait = 0

if mode ~= 'hit' then
  for i, key in ipairs(KEYS) do
    local limit = tonumber(ARGV[i * 2])
    local used = tonumber(redis.call('GET', key) or '0')
    if used >= limit then
      wait = math.max(wait, redis.call('PTTL', key))
    end
  end
end

if mode == 'check' or wait > 0 then
  return wait
end

for i, key in ipairs(KEYS) do
  if redis.call('INCR', key) == 1 then
    redis.call('PEXPIRE', key, ARGV[i * 2 + 1])
  end
end

return 0
