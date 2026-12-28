package com.mdzvtt.shmap.validation;

public final class WholeCharacters {
    private WholeCharacters() {
    }

    public static String cut(String text, int max) {
        if (text == null || text.length() <= max) {
            return text;
        }
        int end = Character.isHighSurrogate(text.charAt(max - 1)) ? max - 1 : max;
        return text.substring(0, end).stripTrailing();
    }
}
