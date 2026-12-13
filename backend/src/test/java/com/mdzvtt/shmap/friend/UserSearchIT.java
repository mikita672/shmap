package com.mdzvtt.shmap.friend;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class UserSearchIT extends IntegrationTest {

    @Test
    void emptyQueriesFindNobody() throws Exception {
        TestUser me = register();

        get(me, "/api/v1/users/search").andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
        get(me, "/api/v1/users/search?q=%20%20").andExpect(jsonPath("$", hasSize(0)));
        get(me, "/api/v1/users/search?q=@").andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void findsByFirstNameLastNameFullNameAndUsername() throws Exception {
        TestUser me = register();
        String token = unique("tok");
        TestUser target = register("Ann" + token, "Smith" + token);

        get(me, "/api/v1/users/search?q={q}", "ann" + token).andExpect(jsonPath("$[*].user.id", contains(target.id())));
        get(me, "/api/v1/users/search?q={q}", "SMITH" + token).andExpect(jsonPath("$[*].user.id", contains(target.id())));
        get(me, "/api/v1/users/search?q={q}", token + " Smith" + token)
                .andExpect(jsonPath("$[*].user.id", contains(target.id())));
        get(me, "/api/v1/users/search?q={q}", target.username())
                .andExpect(jsonPath("$[*].user.id", contains(target.id())));
    }

    @Test
    void ignoresPolishLettersOnBothSides() throws Exception {
        TestUser me = register();
        String token = unique("pl");
        TestUser lodz = register("Łódź" + token, "Ćma");
        TestUser plain = register("Lodz" + token, "Cma");

        get(me, "/api/v1/users/search?q={q}", "lodz" + token)
                .andExpect(jsonPath("$[*].user.id", containsInAnyOrder(lodz.id(), plain.id())));
        get(me, "/api/v1/users/search?q={q}", "ŁÓDŹ" + token)
                .andExpect(jsonPath("$[*].user.id", containsInAnyOrder(lodz.id(), plain.id())));
    }

    @Test
    void treatsWildcardsAndTheEscapeCharacterAsText() throws Exception {
        TestUser me = register();
        String token = unique("wc");
        TestUser special = register(token + "a%b_c!d", "Special");
        TestUser lookalike = register(token + "axbxcxd", "Lookalike");

        get(me, "/api/v1/users/search?q={q}", token + "a%b_c!d")
                .andExpect(jsonPath("$[*].user.id", contains(special.id())));
        get(me, "/api/v1/users/search?q={q}", token + "a_b")
                .andExpect(jsonPath("$", hasSize(0)));
        get(me, "/api/v1/users/search?q={q}", token + "a%")
                .andExpect(jsonPath("$[*].user.id", contains(special.id())));
        get(me, "/api/v1/users/search?q={q}", token)
                .andExpect(jsonPath("$[*].user.id", containsInAnyOrder(special.id(), lookalike.id())));
    }

    @Test
    void putsTheExactUsernameFirstThenSortsByName() throws Exception {
        TestUser me = register();
        String base = unique("exact");
        TestUser longer = register(base + "zz", "Aaron", "A");
        TestUser exact = register(base, "Zygmunt", "Z");

        get(me, "/api/v1/users/search?q={q}", base.toUpperCase())
                .andExpect(jsonPath("$[*].user.id", contains(exact.id(), longer.id())));
    }

    @Test
    void anAtSignMatchesUsernamePrefixesOnly() throws Exception {
        TestUser me = register();
        String base = unique("pre");
        TestUser starts = register(base + "x", "Some", "One");
        TestUser contains = register("q" + base, "Other", "One");

        get(me, "/api/v1/users/search?q={q}", "@" + base)
                .andExpect(jsonPath("$[*].user.id", contains(starts.id())));
        get(me, "/api/v1/users/search?q={q}", base)
                .andExpect(jsonPath("$[*].user.id", containsInAnyOrder(starts.id(), contains.id())));
    }

    @Test
    void excludesTheViewerAndUsersBlockedEitherWay() throws Exception {
        String token = unique("bl");
        TestUser me = register("Me" + token, "X");
        TestUser blockedByMe = register("Blocked" + token, "X");
        TestUser blockingMe = register("Blocking" + token, "X");
        TestUser visible = register("Visible" + token, "X");
        block(me, blockedByMe);
        block(blockingMe, me);

        get(me, "/api/v1/users/search?q={q}", token).andExpect(jsonPath("$[*].user.id", contains(visible.id())));
    }

    @Test
    void returnsAtMostTwentyResults() throws Exception {
        TestUser me = register();
        String token = unique("many");
        for (int i = 0; i < 21; i++) {
            register("N" + token, "U" + i);
        }

        get(me, "/api/v1/users/search?q={q}", token).andExpect(jsonPath("$", hasSize(20)));
    }

    @Test
    void reportsTheRelationshipRequestIdAndMutualFriends() throws Exception {
        String token = unique("rel");
        TestUser me = register("Me" + token, "X");
        TestUser friend = register("Friend" + token, "X");
        TestUser asked = register("Asked" + token, "X");
        TestUser asking = register("Asking" + token, "X");
        TestUser stranger = register("Stranger" + token, "X");
        befriend(me, friend);
        befriend(friend, stranger);
        long sent = sendFriendRequest(me, asked);
        long incoming = sendFriendRequest(asking, me);

        get(me, "/api/v1/users/search?q={q}", token)
                .andExpect(jsonPath("$[?(@.user.id == %d)].relationship".formatted(friend.id()), contains("FRIENDS")))
                .andExpect(jsonPath("$[?(@.user.id == %d)].relationship".formatted(asked.id()), contains("REQUESTED")))
                .andExpect(jsonPath("$[?(@.user.id == %d)].requestId".formatted(asked.id()), contains((int) sent)))
                .andExpect(jsonPath("$[?(@.user.id == %d)].relationship".formatted(asking.id()), contains("INCOMING")))
                .andExpect(jsonPath("$[?(@.user.id == %d)].requestId".formatted(asking.id()), contains((int) incoming)))
                .andExpect(jsonPath("$[?(@.user.id == %d)].relationship".formatted(stranger.id()), contains("NONE")))
                .andExpect(jsonPath("$[?(@.user.id == %d)].mutualFriendsCount".formatted(stranger.id()), contains(1)));
    }

    @Test
    void findsPrivateAccountsToo() throws Exception {
        TestUser me = register();
        TestUser hidden = register();
        makePrivate(hidden);

        get(me, "/api/v1/users/search?q={q}", hidden.username())
                .andExpect(jsonPath("$[*].user.id", contains(hidden.id())));
    }

    @Test
    void rejectsLongQueriesAndAnonymousCallers() throws Exception {
        get(register(), "/api/v1/users/search?q={q}", "y".repeat(101)).andExpect(status().isBadRequest());
        get(null, "/api/v1/users/search?q=abc").andExpect(status().isUnauthorized());
    }
}
