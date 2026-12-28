package com.mdzvtt.shmap.validation;

import java.util.regex.Pattern;

public final class ControlCharacters {
    static final Pattern SINGLE_LINE = Pattern.compile("[\\p{Cc}\\u202A-\\u202E\\u2066-\\u2069]");
    static final Pattern MULTILINE = Pattern.compile("[\\p{Cc}\\u202A-\\u202E\\u2066-\\u2069&&[^\\t\\n\\r]]");

    private static final Pattern BREAKS_AND_TABS = Pattern.compile("[\\t\\n\\x0B\\f\\r\\x85]+");

    private ControlCharacters() {
    }

    public static String cleanLine(String text) {
        if (text == null) {
            return null;
        }
        String singleLine = BREAKS_AND_TABS.matcher(text).replaceAll(" ");
        return SINGLE_LINE.matcher(singleLine).replaceAll("");
    }

    public static String cleanLineToNull(String text) {
        if (text == null) {
            return null;
        }
        String cleaned = cleanLine(text).strip();
        return cleaned.isEmpty() ? null : cleaned;
    }
}
