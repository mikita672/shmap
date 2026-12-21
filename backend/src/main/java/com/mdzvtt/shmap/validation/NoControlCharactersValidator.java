package com.mdzvtt.shmap.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

import java.util.regex.Pattern;

public class NoControlCharactersValidator implements ConstraintValidator<NoControlCharacters, String> {
    private static final Pattern SINGLE_LINE = Pattern.compile("[\\p{Cc}\\u202A-\\u202E\\u2066-\\u2069]");
    private static final Pattern MULTILINE = Pattern
            .compile("[\\p{Cc}\\u202A-\\u202E\\u2066-\\u2069&&[^\\t\\n\\r]]");

    private Pattern disallowed;

    @Override
    public void initialize(NoControlCharacters constraint) {
        disallowed = constraint.multiline() ? MULTILINE : SINGLE_LINE;
    }

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        return value == null || !disallowed.matcher(value).find();
    }
}
