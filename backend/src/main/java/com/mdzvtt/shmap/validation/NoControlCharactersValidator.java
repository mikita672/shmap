package com.mdzvtt.shmap.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

import java.util.regex.Pattern;

public class NoControlCharactersValidator implements ConstraintValidator<NoControlCharacters, String> {
    private static final Pattern DISALLOWED = Pattern.compile("[\\p{Cc}\\u202A-\\u202E\\u2066-\\u2069]");

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        return value == null || !DISALLOWED.matcher(value).find();
    }
}
