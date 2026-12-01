package com.mdzvtt.shmap.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import jakarta.validation.constraints.Size;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Documented
@Constraint(validatedBy = {})
@Target({ ElementType.FIELD, ElementType.METHOD, ElementType.PARAMETER, ElementType.ANNOTATION_TYPE,
        ElementType.TYPE_USE })
@Retention(RetentionPolicy.RUNTIME)
@Size(min = 8, max = 72, message = "Password must be between 8 and 72 characters")
@MaxUtf8Bytes(value = 72, message = "Password is too long")
public @interface PasswordLength {
    String message() default "Invalid password length";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
