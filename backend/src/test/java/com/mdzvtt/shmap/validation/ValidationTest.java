package com.mdzvtt.shmap.validation;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.auth.RegisterRequest;
import com.mdzvtt.shmap.chat.dto.SendChatMessageRequest;
import com.mdzvtt.shmap.place.dto.PlaceRequest;
import com.mdzvtt.shmap.route.dto.UpdateRouteRequest;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;

class ValidationTest {

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void createValidator() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void closeValidator() {
        factory.close();
    }

    private static Map<String, String> errors(Object bean) {
        Set<ConstraintViolation<Object>> violations = validator.validate(bean);
        return violations.stream().collect(Collectors.toMap(v -> v.getPropertyPath().toString(),
                ConstraintViolation::getMessage, (a, b) -> a + " | " + b));
    }

    private static RegisterRequest register(String password) {
        return new RegisterRequest("Anna", "Nowak", "anna_n", "anna@test.shmap", password);
    }

    @Test
    void passwordsNeed8To72CharactersAndAtMost72Bytes() {
        assertThat(errors(register("1234567"))).containsEntry("password",
                "Password must be between 8 and 72 characters");
        assertThat(errors(register("12345678"))).doesNotContainKey("password");
        assertThat(errors(register("a".repeat(72)))).doesNotContainKey("password");
        assertThat(errors(register("a".repeat(73)))).containsKey("password");
        assertThat(errors(register("ż".repeat(36)))).doesNotContainKey("password");
        assertThat(errors(register("ż".repeat(37)))).containsEntry("password", "Password is too long");
    }

    @Test
    void aMessageIsTextOrAPlaceButNotBoth() {
        PlaceRequest place = new PlaceRequest(null, "Wawel", null, null, null, 50.0, 19.9);

        assertThat(errors(new SendChatMessageRequest("hi", null, null))).isEmpty();
        assertThat(errors(new SendChatMessageRequest(null, place, null))).isEmpty();
        assertThat(errors(new SendChatMessageRequest("hi", place, null)))
                .containsEntry("place", "Send either a message or a place, not both");
        assertThat(errors(new SendChatMessageRequest(null, null, null)))
                .containsEntry("text", "Send a message or a place");
    }

    @Test
    void aRouteUpdateNeedsSomethingToChange() {
        assertThat(errors(new UpdateRouteRequest(null, null))).containsEntry("name", "Send a name or a travel mode");
        assertThat(errors(new UpdateRouteRequest("New", null))).isEmpty();
    }

    @Test
    void datesUpToTodayAnywhereOnEarthAreAllowed() {
        NotInFutureValidator notInFuture = new NotInFutureValidator();
        LocalDate earliestToday = LocalDate.now(ZoneId.of("Pacific/Kiritimati"));

        assertThat(notInFuture.isValid(null, null)).isTrue();
        assertThat(notInFuture.isValid(earliestToday, null)).isTrue();
        assertThat(notInFuture.isValid(earliestToday.plusDays(1), null)).isFalse();
    }

    @Test
    void byteLimitsCountUtf8Bytes() {
        MaxUtf8BytesValidator validator = new MaxUtf8BytesValidator();
        validator.initialize(new MaxUtf8Bytes() {
            @Override
            public Class<? extends java.lang.annotation.Annotation> annotationType() {
                return MaxUtf8Bytes.class;
            }

            @Override
            public int value() {
                return 4;
            }

            @Override
            public String message() {
                return "";
            }

            @Override
            public Class<?>[] groups() {
                return new Class<?>[0];
            }

            @Override
            @SuppressWarnings("unchecked")
            public Class<? extends jakarta.validation.Payload>[] payload() {
                return new Class[0];
            }
        });

        assertThat(validator.isValid(null, null)).isTrue();
        assertThat(validator.isValid("abcd", null)).isTrue();
        assertThat(validator.isValid("ąb", null)).isTrue();
        assertThat(validator.isValid("ąbcd", null)).isFalse();
        assertThat(validator.isValid(new String(Character.toChars(0x1F600)), null)).isTrue();
    }
}
