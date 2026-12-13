package com.mdzvtt.shmap.user;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class UserAccountIT extends IntegrationTest {

    @Nested
    class ReadOwnData {

        @Test
        void returnsUsernameEmailAndAccount() throws Exception {
            TestUser user = register();

            get(user, "/api/v1/users/me/username").andExpect(status().isOk())
                    .andExpect(jsonPath("$.username").value(user.username()));
            get(user, "/api/v1/users/me/email").andExpect(status().isOk())
                    .andExpect(jsonPath("$.email").value(user.email()));
            get(user, "/api/v1/users/me/account").andExpect(status().isOk())
                    .andExpect(jsonPath("$.username").value(user.username()))
                    .andExpect(jsonPath("$.email").value(user.email()));
        }

        @Test
        void hasNoAvatarUrlUntilOneIsUploaded() throws Exception {
            TestUser user = register();

            get(user, "/api/v1/users/me").andExpect(jsonPath("$.avatarUrl").doesNotExist());
        }
    }

    @Nested
    class UpdateProfile {

        @Test
        void changesOnlyTheFieldsThatAreSent() throws Exception {
            TestUser user = register("Ola", "Nowak");

            patch(user, "/api/v1/users/me", json("bio", "  Walks a lot  "))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.bio").value("Walks a lot"))
                    .andExpect(jsonPath("$.firstName").value("Ola"))
                    .andExpect(jsonPath("$.lastName").value("Nowak"))
                    .andExpect(jsonPath("$.username").value(user.username()));

            get(user, "/api/v1/users/me").andExpect(jsonPath("$.bio").value("Walks a lot"));
        }

        @Test
        void changesNamesUsernameAndPrivacy() throws Exception {
            TestUser user = register();
            String newUsername = unique("renamed");

            patch(user, "/api/v1/users/me", json(
                    "firstName", " Zoe ",
                    "lastName", "Ąę",
                    "username", " " + newUsername.toUpperCase() + " ",
                    "privateAccount", true,
                    "friendsListHidden", true))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.firstName").value("Zoe"))
                    .andExpect(jsonPath("$.lastName").value("Ąę"))
                    .andExpect(jsonPath("$.username").value(newUsername))
                    .andExpect(jsonPath("$.privateAccount").value(true))
                    .andExpect(jsonPath("$.friendsListHidden").value(true));

            patch(user, "/api/v1/users/me", json("privateAccount", false))
                    .andExpect(jsonPath("$.privateAccount").value(false))
                    .andExpect(jsonPath("$.friendsListHidden").value(true));
        }

        @Test
        void keepingTheOwnUsernameIsAllowed() throws Exception {
            TestUser user = register();

            patch(user, "/api/v1/users/me", json("username", user.username())).andExpect(status().isOk());
        }

        @Test
        void rejectsAUsernameTakenBySomeoneElse() throws Exception {
            TestUser user = register();
            TestUser other = register();

            patch(user, "/api/v1/users/me", json("username", other.username().toUpperCase()))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("USERNAME_ALREADY_EXISTS"))
                    .andExpect(jsonPath("$.fieldErrors.username").exists());
        }

        @Test
        void rejectsInvalidValues() throws Exception {
            TestUser user = register();

            patch(user, "/api/v1/users/me", json(
                    "firstName", "   ",
                    "lastName", "x".repeat(51),
                    "username", "no spaces allowed",
                    "bio", "b".repeat(161)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.firstName").value("First name is required"))
                    .andExpect(jsonPath("$.fieldErrors.lastName").value("Last name must be at most 50 characters"))
                    .andExpect(jsonPath("$.fieldErrors.username").exists())
                    .andExpect(jsonPath("$.fieldErrors.bio").value("Bio must be at most 160 characters"));
        }

        @Test
        void acceptsABioOfExactly160Characters() throws Exception {
            TestUser user = register();

            patch(user, "/api/v1/users/me", json("bio", "b".repeat(160))).andExpect(status().isOk());
        }

        @Test
        void anEmptyBodyChangesNothing() throws Exception {
            TestUser user = register("Keep", "Me");

            patch(user, "/api/v1/users/me", json())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.firstName").value("Keep"));
        }

        @Test
        void rejectsNumbersForBooleanFlags() throws Exception {
            TestUser user = register();

            patch(user, "/api/v1/users/me", "{\"privateAccount\": \"maybe\"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Malformed request body"));
        }

        @Test
        void aNulCharacterIsABadRequestNotAServerError() throws Exception {
            TestUser user = register();

            patch(user, "/api/v1/users/me", json("bio", "before\u0000after"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
    }

    @Nested
    class UsernameAvailability {

        @Test
        void isPublicAndIgnoresCase() throws Exception {
            TestUser taken = register();

            get(null, "/api/v1/users/username-availability?username={u}", taken.username().toUpperCase())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.username").value(taken.username()))
                    .andExpect(jsonPath("$.available").value(false));
            get(null, "/api/v1/users/username-availability?username={u}", unique("free"))
                    .andExpect(jsonPath("$.available").value(true));
        }

        @Test
        void validatesTheUsername() throws Exception {
            get(null, "/api/v1/users/username-availability?username=ab")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.username").exists());
            get(null, "/api/v1/users/username-availability")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.username").value("Username is required"));
        }

        @Test
        void theOwnUsernameIsAvailableToItsOwner() throws Exception {
            TestUser user = register();
            TestUser other = register();

            get(user, "/api/v1/users/me/username-availability?username={u}", user.username())
                    .andExpect(jsonPath("$.available").value(true));
            get(user, "/api/v1/users/me/username-availability?username={u}", other.username())
                    .andExpect(jsonPath("$.available").value(false));
        }

        @Test
        void theOwnVariantNeedsAToken() throws Exception {
            get(null, "/api/v1/users/me/username-availability?username=abc")
                    .andExpect(status().isUnauthorized());
        }
    }

    @Nested
    class ChangeEmail {

        @Test
        void changesTheEmailAndIssuesNewTokens() throws Exception {
            TestUser user = register();
            String newEmail = unique("new") + "@test.shmap";

            ResultActions result = patch(user, "/api/v1/users/me/email", json("email", " " + newEmail.toUpperCase()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.access_token").isNotEmpty());
            String token = read(result, "$.access_token");

            getWithToken(token, "/api/v1/users/me/email").andExpect(jsonPath("$.email").value(newEmail));
            get(user, "/api/v1/users/me").andExpect(status().isUnauthorized());
            login(user.withEmail(newEmail));
            post(null, "/api/v1/auth/authenticate", json("email", user.email(), "password", PASSWORD))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void rejectsAnEmailOfAnotherAccount() throws Exception {
            TestUser user = register();
            TestUser other = register();

            patch(user, "/api/v1/users/me/email", json("email", other.email()))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("EMAIL_ALREADY_EXISTS"));
        }

        @Test
        void validatesTheEmail() throws Exception {
            TestUser user = register();

            patch(user, "/api/v1/users/me/email", json("email", "broken"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.email").exists());
        }
    }

    @Nested
    class ChangePassword {

        @Test
        void changesThePasswordAndIssuesNewTokens() throws Exception {
            TestUser user = register();

            ResultActions result = patch(user, "/api/v1/users/me/password",
                    json("currentPassword", PASSWORD, "newPassword", "Changed-pass-9"))
                    .andExpect(status().isOk());

            getWithToken(read(result, "$.access_token"), "/api/v1/users/me").andExpect(status().isOk());
            get(user, "/api/v1/users/me").andExpect(status().isUnauthorized());
            login(user.withPassword("Changed-pass-9"));
        }

        @Test
        void rejectsAWrongCurrentPassword() throws Exception {
            TestUser user = register();

            patch(user, "/api/v1/users/me/password",
                    json("currentPassword", "Not-my-pass-1", "newPassword", "Changed-pass-9"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_CURRENT_PASSWORD"))
                    .andExpect(jsonPath("$.fieldErrors.currentPassword").exists());
            get(user, "/api/v1/users/me").andExpect(status().isOk());
        }

        @Test
        void rejectsTheSamePassword() throws Exception {
            TestUser user = register();

            patch(user, "/api/v1/users/me/password", json("currentPassword", PASSWORD, "newPassword", PASSWORD))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("PASSWORD_UNCHANGED"));
        }

        @Test
        void validatesTheNewPassword() throws Exception {
            TestUser user = register();

            patch(user, "/api/v1/users/me/password", json("currentPassword", PASSWORD, "newPassword", "1234567"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.newPassword").exists());
            patch(user, "/api/v1/users/me/password", json("currentPassword", "", "newPassword", "Long-enough-1"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.currentPassword").value("Current password is required"));
        }

        @Test
        void aVeryLongWrongCurrentPasswordIsRejectedCleanly() throws Exception {
            TestUser user = register();

            patch(user, "/api/v1/users/me/password",
                    json("currentPassword", "x".repeat(500), "newPassword", "Changed-pass-9"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_CURRENT_PASSWORD"));
        }
    }
}
