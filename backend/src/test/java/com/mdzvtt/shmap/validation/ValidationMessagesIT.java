package com.mdzvtt.shmap.validation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.LinkedHashSet;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

/**
 * A value that breaks several constraints of one field gets one message in {@code fieldErrors}. The same request
 * must always get the same message, otherwise the app shows a different error each time. Fails today: SCRUM-178.
 */
class ValidationMessagesIT extends IntegrationTest {

    private static final int ATTEMPTS = 30;

    @FunctionalInterface
    interface Call {
        ResultActions send() throws Exception;
    }

    private Set<String> messagesOf(String field, Call call) throws Exception {
        Set<String> messages = new LinkedHashSet<>();
        for (int i = 0; i < ATTEMPTS; i++) {
            messages.add(read(call.send().andExpect(status().isBadRequest()), "$.fieldErrors." + field));
        }
        return messages;
    }

    @Test
    void aBlankPushTokenAlwaysGetsTheSameMessage() throws Exception {
        TestUser user = register();

        Set<String> messages = messagesOf("token", () -> put(user, "/api/v1/push-tokens", json("token", "  ")));

        assertThat(messages).as("distinct messages for the same request").hasSize(1);
    }

    @Test
    void aBlankUsernameAlwaysGetsTheSameMessage() throws Exception {
        Set<String> messages = messagesOf("username", () -> post(null, "/api/v1/auth/register", json(
                "firstname", "Anna", "lastname", "Nowak", "username", "", "email", unique("v") + "@test.shmap",
                "password", PASSWORD)));

        assertThat(messages).as("distinct messages for the same request").hasSize(1);
    }

    @Test
    void aShortInvalidUsernameAlwaysGetsTheSameMessage() throws Exception {
        TestUser user = register();

        Set<String> messages = messagesOf("username",
                () -> patch(user, "/api/v1/users/me", json("username", "a!")));

        assertThat(messages).as("distinct messages for the same request").hasSize(1);
    }
}
