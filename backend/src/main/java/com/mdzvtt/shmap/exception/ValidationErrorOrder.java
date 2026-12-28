package com.mdzvtt.shmap.exception;

import com.mdzvtt.shmap.validation.MaxUtf8Bytes;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.context.MessageSourceResolvable;

import java.util.Comparator;
import java.util.Map;

final class ValidationErrorOrder {

    private static final int REQUIRED = 0;
    private static final int LENGTH = 1;
    private static final int BYTES = 2;
    private static final int OTHER = 3;

    private static final Map<String, Integer> RANKS = Map.of(
            NotNull.class.getSimpleName(), REQUIRED,
            NotBlank.class.getSimpleName(), REQUIRED,
            NotEmpty.class.getSimpleName(), REQUIRED,
            Size.class.getSimpleName(), LENGTH,
            MaxUtf8Bytes.class.getSimpleName(), BYTES);

    static final Comparator<MessageSourceResolvable> BY_RULE = Comparator
            .comparingInt(ValidationErrorOrder::rank)
            .thenComparing(error -> error.getDefaultMessage(),
                    Comparator.nullsLast(Comparator.naturalOrder()));

    private ValidationErrorOrder() {
    }

    private static int rank(MessageSourceResolvable error) {
        String[] codes = error.getCodes();
        if (codes == null || codes.length == 0) {
            return OTHER;
        }
        return RANKS.getOrDefault(codes[codes.length - 1], OTHER);
    }
}
