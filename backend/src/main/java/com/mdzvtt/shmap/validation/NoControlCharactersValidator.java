package com.mdzvtt.shmap.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

import java.util.regex.Pattern;

public class NoControlCharactersValidator implements ConstraintValidator<NoControlCharacters, String> {
    private Pattern disallowed;

    @Override
    public void initialize(NoControlCharacters constraint) {
        disallowed = constraint.multiline() ? ControlCharacters.MULTILINE : ControlCharacters.SINGLE_LINE;
    }

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        return value == null || !disallowed.matcher(value).find();
    }
}
