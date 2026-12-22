package com.mdzvtt.shmap.user;

import com.mdzvtt.shmap.validation.ControlCharacters;
import com.mdzvtt.shmap.validation.WholeCharacters;

public final class UserNames {
    public static final int MAX_LENGTH = 50;

    private UserNames() {
    }

    public static String stripAndCap(String name) {
        return WholeCharacters.cut(ControlCharacters.cleanLine(name).strip(), MAX_LENGTH);
    }
}
