package com.mdzvtt.shmap.ratelimit;

import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;

@Component
@RequiredArgsConstructor
public class RateLimiter {
    private static final RedisScript<Long> FIXED_WINDOW = RedisScript
            .of(new ClassPathResource("ratelimit/fixed-window.lua"), Long.class);

    private final StringRedisTemplate redis;

    public record Window(String key, int limit, Duration length) {
    }

    public long acquire(List<Window> windows) {
        return run("acquire", windows);
    }

    public long blockedFor(List<Window> windows) {
        return run("check", windows);
    }

    public void hit(List<Window> windows) {
        run("hit", windows);
    }

    public void clear(String key) {
        redis.delete(key);
    }

    public static String hash(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private long run(String mode, List<Window> windows) {
        List<String> keys = new ArrayList<>();
        List<String> args = new ArrayList<>();
        args.add(mode);
        for (Window window : windows) {
            keys.add(window.key());
            args.add(String.valueOf(window.limit()));
            args.add(String.valueOf(window.length().toMillis()));
        }
        Long waitMillis = redis.execute(FIXED_WINDOW, keys, args.toArray());
        return waitMillis == null || waitMillis <= 0 ? 0 : Math.ceilDiv(waitMillis, 1000);
    }
}
