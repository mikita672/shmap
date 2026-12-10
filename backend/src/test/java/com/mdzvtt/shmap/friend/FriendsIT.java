package com.mdzvtt.shmap.friend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class FriendsIT extends IntegrationTest {

    @Nested
    class List_ {

        @Test
        void showsFavoritesFirstThenAlphabeticallyIgnoringCase() throws Exception {
            TestUser me = register();
            TestUser zed = register("zed", "Last");
            TestUser adam = register("Adam", "First");
            TestUser bella = register("bella", "Middle");
            TestUser yan = register("Yan", "Fav");
            for (TestUser friend : List.of(zed, adam, bella, yan)) {
                befriend(me, friend);
            }
            put(me, "/api/v1/friends/{id}/favorite", null, yan.id()).andExpect(status().isNoContent());

            get(me, "/api/v1/friends")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[*].user.id", contains(yan.id(), adam.id(), bella.id(), zed.id())))
                    .andExpect(jsonPath("$[0].favorite").value(true))
                    .andExpect(jsonPath("$[1].favorite").value(false))
                    .andExpect(jsonPath("$[0].muted").value(false))
                    .andExpect(jsonPath("$[0].friendsSince").isNotEmpty());
        }

        @Test
        void isEmptyWithoutFriends() throws Exception {
            get(register(), "/api/v1/friends").andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void searchesNamesAndUsernamesIgnoringCaseAndPolishLetters() throws Exception {
            TestUser me = register();
            TestUser zolc = register("Żaneta", "Żółć");
            TestUser other = register("Other", "Person");
            befriend(me, zolc);
            befriend(me, other);

            get(me, "/api/v1/friends?q={q}", "zolc").andExpect(jsonPath("$[*].user.id", contains(zolc.id())));
            get(me, "/api/v1/friends?q={q}", "ZANETA ŻÓŁĆ").andExpect(jsonPath("$[*].user.id", contains(zolc.id())));
            get(me, "/api/v1/friends?q={q}", other.username().substring(2))
                    .andExpect(jsonPath("$[*].user.id", contains(other.id())));
            get(me, "/api/v1/friends?q={q}", "   ").andExpect(jsonPath("$", hasSize(2)));
        }

        @Test
        void anAtSignSearchesUsernamePrefixesOnly() throws Exception {
            TestUser me = register();
            TestUser friend = register("Nameless", "Friend");
            befriend(me, friend);

            get(me, "/api/v1/friends?q={q}", "@" + friend.username().substring(0, 4))
                    .andExpect(jsonPath("$[*].user.id", contains(friend.id())));
            get(me, "/api/v1/friends?q={q}", "@" + friend.username().substring(2))
                    .andExpect(jsonPath("$", hasSize(0)));
            get(me, "/api/v1/friends?q={q}", "@Nameless").andExpect(jsonPath("$", hasSize(0)));
            get(me, "/api/v1/friends?q=@").andExpect(jsonPath("$", hasSize(1)));
        }

        @Test
        void treatsLikeWildcardsAsPlainText() throws Exception {
            TestUser me = register();
            TestUser percent = register("Fifty%", "Off");
            TestUser plain = register("Fiftyx", "Off");
            befriend(me, percent);
            befriend(me, plain);

            get(me, "/api/v1/friends?q={q}", "%").andExpect(jsonPath("$[*].user.id", contains(percent.id())));
            get(me, "/api/v1/friends?q={q}", "fifty_").andExpect(jsonPath("$", hasSize(0)));
            get(me, "/api/v1/friends?q={q}", "!").andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void rejectsQueriesLongerThan100Characters() throws Exception {
            get(register(), "/api/v1/friends?q={q}", "x".repeat(101))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.fieldErrors.q").value("Search query must be at most 100 characters"));
        }
    }

    @Nested
    class Remove {

        @Test
        void endsTheFriendshipForBothAndClearsActivity() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);

            delete(b, "/api/v1/friends/{id}", a.id()).andExpect(status().isNoContent());

            get(a, "/api/v1/friends").andExpect(jsonPath("$", hasSize(0)));
            get(b, "/api/v1/friends").andExpect(jsonPath("$", hasSize(0)));
            get(a, "/api/v1/friend-activity").andExpect(jsonPath("$", hasSize(0)));
            get(b, "/api/v1/friend-activity").andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void isNotFoundForSomeoneWhoIsNotAFriend() throws Exception {
            TestUser a = register();
            TestUser b = register();

            delete(a, "/api/v1/friends/{id}", b.id())
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("FRIEND_NOT_FOUND"));
        }

        @Test
        void clearsFavoriteAndMuteSoANewFriendshipStartsClean() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            put(a, "/api/v1/friends/{id}/favorite", null, b.id()).andExpect(status().isNoContent());
            put(a, "/api/v1/friends/{id}/mute", null, b.id()).andExpect(status().isNoContent());
            unfriend(a, b);

            befriend(b, a);

            get(a, "/api/v1/friends")
                    .andExpect(jsonPath("$[0].favorite").value(false))
                    .andExpect(jsonPath("$[0].muted").value(false));
        }
    }

    @Nested
    class FavoriteAndMute {

        @Test
        void areIdempotentAndOnlyChangeTheOwnView() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);

            put(a, "/api/v1/friends/{id}/favorite", null, b.id()).andExpect(status().isNoContent());
            put(a, "/api/v1/friends/{id}/favorite", null, b.id()).andExpect(status().isNoContent());
            put(a, "/api/v1/friends/{id}/mute", null, b.id()).andExpect(status().isNoContent());

            get(a, "/api/v1/friends")
                    .andExpect(jsonPath("$[0].favorite").value(true))
                    .andExpect(jsonPath("$[0].muted").value(true));
            get(b, "/api/v1/friends")
                    .andExpect(jsonPath("$[0].favorite").value(false))
                    .andExpect(jsonPath("$[0].muted").value(false));

            delete(a, "/api/v1/friends/{id}/favorite", b.id()).andExpect(status().isNoContent());
            delete(a, "/api/v1/friends/{id}/favorite", b.id()).andExpect(status().isNoContent());
            delete(a, "/api/v1/friends/{id}/mute", b.id()).andExpect(status().isNoContent());
            get(a, "/api/v1/friends")
                    .andExpect(jsonPath("$[0].favorite").value(false))
                    .andExpect(jsonPath("$[0].muted").value(false));
        }

        @Test
        void keepTheFirstTimestampWhenRepeated() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            put(a, "/api/v1/friends/{id}/favorite", null, b.id()).andExpect(status().isNoContent());
            Object first = jdbc.queryForObject(
                    "select favorited_at from friendship where user_id = ? and friend_id = ?", Object.class,
                    a.id(), b.id());

            put(a, "/api/v1/friends/{id}/favorite", null, b.id()).andExpect(status().isNoContent());

            Object second = jdbc.queryForObject(
                    "select favorited_at from friendship where user_id = ? and friend_id = ?", Object.class,
                    a.id(), b.id());
            assertThat(second).isEqualTo(first);
        }

        @Test
        void areNotFoundForNonFriends() throws Exception {
            TestUser a = register();
            TestUser b = register();

            put(a, "/api/v1/friends/{id}/favorite", null, b.id()).andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("FRIEND_NOT_FOUND"));
            delete(a, "/api/v1/friends/{id}/favorite", b.id()).andExpect(status().isNotFound());
            put(a, "/api/v1/friends/{id}/mute", null, b.id()).andExpect(status().isNotFound());
            delete(a, "/api/v1/friends/{id}/mute", b.id()).andExpect(status().isNotFound());
        }
    }

    @Nested
    class Activity {

        @Test
        void showsTheNewestTwentyEntries() throws Exception {
            TestUser me = register();
            TestUser last = null;
            for (int i = 0; i < 21; i++) {
                last = register();
                befriend(last, me);
            }

            get(me, "/api/v1/friend-activity")
                    .andExpect(jsonPath("$", hasSize(20)))
                    .andExpect(jsonPath("$[0].user.id").value(last.id()))
                    .andExpect(jsonPath("$[0].type").value("NEW_FRIENDSHIP"));
        }
    }
}
