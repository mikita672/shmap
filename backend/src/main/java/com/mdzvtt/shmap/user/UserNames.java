package com.mdzvtt.shmap.user;

import com.mdzvtt.shmap.validation.ControlCharacters;

public final class UserNames {
    public static final int MAX_LENGTH = 50;

    private UserNames() {
    }

    public static String stripAndCap(String name) {
        String stripped = ControlCharacters.cleanLine(name).strip();
        if (stripped.length() <= MAX_LENGTH) {
            return stripped;
        }
        int end = Character.isHighSurrogate(stripped.charAt(MAX_LENGTH - 1)) ? MAX_LENGTH - 1 : MAX_LENGTH;
        return stripped.substring(0, end).strip();
    }
}
