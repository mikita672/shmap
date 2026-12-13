package com.mdzvtt.shmap.user;

import java.util.Locale;

public final class UserIdentifiers {
    private UserIdentifiers() {
    }

    public static String normalizeEmail(String email) {
        return normalize(email);
    }

    public static String normalizeUsername(String username) {
        return normalize(username);
    }

    private static String normalize(String value) {
        return value == null ? null : value.strip().toLowerCase(Locale.ROOT);
    }
}
