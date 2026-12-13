package com.mdzvtt.shmap.friend;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class FriendSuggestionsIT extends IntegrationTest {

    @Test
    void suggestsFriendsOfFriendsMostMutualFirst() throws Exception {
        TestUser me = register();
        TestUser friend1 = register();
        TestUser friend2 = register();
        TestUser twoMutual = register("Zed", "Two");
        TestUser oneMutual = register("Abe", "One");
        befriend(me, friend1);
        befriend(me, friend2);
        befriend(friend1, twoMutual);
        befriend(friend2, twoMutual);
        befriend(friend1, oneMutual);

        get(me, "/api/v1/friend-suggestions")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].user.id", contains(twoMutual.id(), oneMutual.id())))
                .andExpect(jsonPath("$[0].mutualFriendsCount").value(2))
                .andExpect(jsonPath("$[1].mutualFriendsCount").value(1));
    }

    @Test
    void tiesAreSortedByName() throws Exception {
        TestUser me = register();
        TestUser friend = register();
        TestUser zoe = register("Zoe", "Z");
        TestUser ada = register("ada", "A");
        befriend(me, friend);
        befriend(friend, zoe);
        befriend(friend, ada);

        get(me, "/api/v1/friend-suggestions").andExpect(jsonPath("$[*].user.id", contains(ada.id(), zoe.id())));
    }

    @Test
    void skipsFriendsPendingRequestsBlockedAndDismissedUsers() throws Exception {
        TestUser me = register();
        TestUser friend = register();
        TestUser alsoFriend = register();
        TestUser asked = register();
        TestUser asking = register();
        TestUser blocked = register();
        TestUser blocking = register();
        TestUser dismissed = register();
        TestUser suggested = register();
        befriend(me, friend);
        befriend(me, alsoFriend);
        for (TestUser u : new TestUser[] { alsoFriend, asked, asking, blocked, blocking, dismissed, suggested }) {
            befriend(friend, u);
        }
        sendFriendRequest(me, asked);
        sendFriendRequest(asking, me);
        block(me, blocked);
        block(blocking, me);
        delete(me, "/api/v1/friend-suggestions/{id}", dismissed.id()).andExpect(status().isNoContent());

        get(me, "/api/v1/friend-suggestions").andExpect(jsonPath("$[*].user.id", contains(suggested.id())));
    }

    @Test
    void doesNotSuggestThroughHiddenFriendsListsOnly() throws Exception {
        TestUser me = register();
        TestUser secretive = register();
        TestUser open = register();
        TestUser viaSecretiveOnly = register();
        TestUser viaBoth = register();
        befriend(me, secretive);
        befriend(me, open);
        befriend(secretive, viaSecretiveOnly);
        befriend(secretive, viaBoth);
        befriend(open, viaBoth);
        hideFriendsList(secretive);

        get(me, "/api/v1/friend-suggestions")
                .andExpect(jsonPath("$[*].user.id", contains(viaBoth.id())))
                .andExpect(jsonPath("$[0].mutualFriendsCount").value(2));
    }

    @Test
    void returnsAtMostTwenty() throws Exception {
        TestUser me = register();
        TestUser hub = register();
        befriend(me, hub);
        for (int i = 0; i < 21; i++) {
            befriend(hub, register());
        }

        get(me, "/api/v1/friend-suggestions").andExpect(jsonPath("$", hasSize(20)));
    }

    @Test
    void isEmptyWithoutFriends() throws Exception {
        get(register(), "/api/v1/friend-suggestions").andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void dismissIsIdempotentAndValidated() throws Exception {
        TestUser me = register();
        TestUser other = register();

        delete(me, "/api/v1/friend-suggestions/{id}", other.id()).andExpect(status().isNoContent());
        delete(me, "/api/v1/friend-suggestions/{id}", other.id()).andExpect(status().isNoContent());
        delete(me, "/api/v1/friend-suggestions/{id}", me.id())
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DISMISS_SELF"));
        delete(me, "/api/v1/friend-suggestions/{id}", Integer.MAX_VALUE)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
    }

    @Test
    void dismissingOnlyAffectsTheDismissersSuggestions() throws Exception {
        TestUser me = register();
        TestUser other = register();
        TestUser friend = register();
        TestUser target = register();
        befriend(me, friend);
        befriend(other, friend);
        befriend(friend, target);

        delete(me, "/api/v1/friend-suggestions/{id}", target.id()).andExpect(status().isNoContent());

        get(other, "/api/v1/friend-suggestions")
                .andExpect(jsonPath("$[?(@.user.id == %d)]".formatted(target.id()), hasSize(1)));
    }
}
