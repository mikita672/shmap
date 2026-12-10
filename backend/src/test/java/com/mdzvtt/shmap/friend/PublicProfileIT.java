package com.mdzvtt.shmap.friend;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.achievement.Achievement;
import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class PublicProfileIT extends IntegrationTest {

    @Nested
    class Profile {

        @Test
        void ownProfileIsSelfAndIgnoresPrivacy() throws Exception {
            TestUser me = register();
            makePrivate(me);
            hideFriendsList(me);

            get(me, "/api/v1/profiles/{u}", me.username())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.relationship").value("SELF"))
                    .andExpect(jsonPath("$.previewOnly").value(false))
                    .andExpect(jsonPath("$.friendsListVisible").value(true))
                    .andExpect(jsonPath("$.friendsCount").value(0))
                    .andExpect(jsonPath("$.mutualFriendsCount").value(0))
                    .andExpect(jsonPath("$.routesCount").value(0))
                    .andExpect(jsonPath("$.distanceMeters").value(0));
        }

        @Test
        void aPublicStrangerShowsEverything() throws Exception {
            TestUser viewer = register();
            TestUser stranger = register("Stan", "Stranger");
            patch(stranger, "/api/v1/users/me", json("bio", "Hi")).andExpect(status().isOk());
            befriend(stranger, register());

            get(viewer, "/api/v1/profiles/{u}", stranger.username())
                    .andExpect(jsonPath("$.user.id").value(stranger.id()))
                    .andExpect(jsonPath("$.user.firstName").value("Stan"))
                    .andExpect(jsonPath("$.bio").value("Hi"))
                    .andExpect(jsonPath("$.relationship").value("NONE"))
                    .andExpect(jsonPath("$.requestId").doesNotExist())
                    .andExpect(jsonPath("$.favorite").value(false))
                    .andExpect(jsonPath("$.friendsSince").doesNotExist())
                    .andExpect(jsonPath("$.previewOnly").value(false))
                    .andExpect(jsonPath("$.friendsCount").value(1))
                    .andExpect(jsonPath("$.friendsListVisible").value(true))
                    .andExpect(jsonPath("$.routesCount").value(0));
        }

        @Test
        void aPrivateStrangerShowsOnlyAPreview() throws Exception {
            TestUser viewer = register();
            TestUser stranger = register();
            makePrivate(stranger);

            get(viewer, "/api/v1/profiles/{u}", stranger.username())
                    .andExpect(jsonPath("$.previewOnly").value(true))
                    .andExpect(jsonPath("$.friendsCount").doesNotExist())
                    .andExpect(jsonPath("$.routesCount").doesNotExist())
                    .andExpect(jsonPath("$.distanceMeters").doesNotExist())
                    .andExpect(jsonPath("$.friendsListVisible").value(false));
        }

        @Test
        void aPrivateFriendShowsEverythingPlusFriendState() throws Exception {
            TestUser viewer = register();
            TestUser friend = register();
            makePrivate(friend);
            befriend(viewer, friend);
            put(viewer, "/api/v1/friends/{id}/favorite", null, friend.id()).andExpect(status().isNoContent());
            put(viewer, "/api/v1/friends/{id}/mute", null, friend.id()).andExpect(status().isNoContent());

            get(viewer, "/api/v1/profiles/{u}", friend.username())
                    .andExpect(jsonPath("$.relationship").value("FRIENDS"))
                    .andExpect(jsonPath("$.previewOnly").value(false))
                    .andExpect(jsonPath("$.favorite").value(true))
                    .andExpect(jsonPath("$.muted").value(true))
                    .andExpect(jsonPath("$.friendsSince").isNotEmpty())
                    .andExpect(jsonPath("$.friendsCount").value(1));
        }

        @Test
        void showsPendingRequestsFromBothSides() throws Exception {
            TestUser sender = register();
            TestUser receiver = register();
            long requestId = sendFriendRequest(sender, receiver);

            get(sender, "/api/v1/profiles/{u}", receiver.username())
                    .andExpect(jsonPath("$.relationship").value("REQUESTED"))
                    .andExpect(jsonPath("$.requestId").value(requestId));
            get(receiver, "/api/v1/profiles/{u}", sender.username())
                    .andExpect(jsonPath("$.relationship").value("INCOMING"))
                    .andExpect(jsonPath("$.requestId").value(requestId));
        }

        @Test
        void countsMutualFriends() throws Exception {
            TestUser viewer = register();
            TestUser other = register();
            TestUser shared1 = register();
            TestUser shared2 = register();
            for (TestUser shared : new TestUser[] { shared1, shared2 }) {
                befriend(viewer, shared);
                befriend(other, shared);
            }

            get(viewer, "/api/v1/profiles/{u}", other.username())
                    .andExpect(jsonPath("$.mutualFriendsCount").value(2));
        }

        @Test
        void aHiddenFriendsListKeepsTheCount() throws Exception {
            TestUser viewer = register();
            TestUser other = register();
            befriend(other, register());
            hideFriendsList(other);

            get(viewer, "/api/v1/profiles/{u}", other.username())
                    .andExpect(jsonPath("$.friendsListVisible").value(false))
                    .andExpect(jsonPath("$.friendsCount").value(1));
        }

        @Test
        void findsTheUsernameInAnyCase() throws Exception {
            TestUser viewer = register();
            TestUser other = register();

            get(viewer, "/api/v1/profiles/{u}", " " + other.username().toUpperCase() + " ")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.user.id").value(other.id()));
        }

        @Test
        void unknownAndBlockedUsersAreNotFound() throws Exception {
            TestUser viewer = register();
            TestUser blocker = register();
            block(blocker, viewer);

            get(viewer, "/api/v1/profiles/{u}", unique("nobody"))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
            get(viewer, "/api/v1/profiles/{u}", blocker.username()).andExpect(status().isNotFound());
            get(viewer, "/api/v1/profiles/{u}/friends", blocker.username()).andExpect(status().isNotFound());
            get(viewer, "/api/v1/profiles/{u}/mutual-friends", blocker.username()).andExpect(status().isNotFound());
            get(viewer, "/api/v1/profiles/{u}/routes", blocker.username()).andExpect(status().isNotFound());
            get(viewer, "/api/v1/profiles/{u}/achievements", blocker.username()).andExpect(status().isNotFound());
        }

        @Test
        void needsAToken() throws Exception {
            get(null, "/api/v1/profiles/{u}", register().username()).andExpect(status().isUnauthorized());
        }
    }

    @Nested
    class FriendsList {

        @Test
        void listsFriendsAlphabeticallyWithoutUsersBlockedWithTheViewer() throws Exception {
            TestUser viewer = register();
            TestUser owner = register();
            TestUser zara = register("Zara", "Z");
            TestUser adam = register("Adam", "A");
            TestUser hostile = register("Hostile", "H");
            befriend(owner, zara);
            befriend(owner, adam);
            befriend(owner, hostile);
            block(hostile, viewer);

            get(viewer, "/api/v1/profiles/{u}/friends", owner.username())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[*].id", contains(adam.id(), zara.id())));
        }

        @Test
        void isForbiddenForAPrivateNonFriend() throws Exception {
            TestUser viewer = register();
            TestUser owner = register();
            makePrivate(owner);

            get(viewer, "/api/v1/profiles/{u}/friends", owner.username())
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("PRIVATE_ACCOUNT"));
        }

        @Test
        void isForbiddenWhenHidden() throws Exception {
            TestUser viewer = register();
            TestUser owner = register();
            befriend(viewer, owner);
            hideFriendsList(owner);

            get(viewer, "/api/v1/profiles/{u}/friends", owner.username())
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FRIENDS_LIST_HIDDEN"));
            get(owner, "/api/v1/profiles/{u}/friends", owner.username())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[*].id", contains(viewer.id())));
        }
    }

    @Nested
    class MutualFriends {

        @Test
        void listsFriendsBothHave() throws Exception {
            TestUser viewer = register();
            TestUser other = register();
            TestUser shared = register("Shared", "Friend");
            TestUser onlyMine = register();
            befriend(viewer, shared);
            befriend(other, shared);
            befriend(viewer, onlyMine);

            get(viewer, "/api/v1/profiles/{u}/mutual-friends", other.username())
                    .andExpect(jsonPath("$[*].id", contains(shared.id())));
        }

        @Test
        void isEmptyForTheOwnProfile() throws Exception {
            TestUser me = register();
            befriend(me, register());

            get(me, "/api/v1/profiles/{u}/mutual-friends", me.username()).andExpect(jsonPath("$", hasSize(0)));
        }
    }

    @Nested
    class Achievements {

        /**
         * People who register before the cutoff earn EARLY_MEMBER on sign-up; later
         * ones never do.
         */
        private static boolean earlyMembersStillJoin() {
            return Instant.now().isBefore(Achievement.EARLY_MEMBER_CUTOFF);
        }

        @Test
        void theOwnerSeesEverySeriesWithProgress() throws Exception {
            TestUser me = register();

            get(me, "/api/v1/profiles/{u}/achievements", me.username())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", hasSize(11)))
                    .andExpect(jsonPath("$[?(@.achievement == 'EARLY_MEMBER')].earnedAt",
                            contains(earlyMembersStillJoin() ? notNullValue() : nullValue())))
                    .andExpect(jsonPath("$[?(@.achievement == 'ROUTES_1')].current", contains(0)))
                    .andExpect(jsonPath("$[?(@.achievement == 'ROUTES_1')].earnedAt", contains((Object) null)));
        }

        @Test
        void othersSeeOnlyEarnedAchievementsWithoutProgress() throws Exception {
            TestUser viewer = register();
            TestUser other = register();
            befriend(other, register());
            Object[] earned = earlyMembersStillJoin()
                    ? new Object[] { "FRIENDS_1", "EARLY_MEMBER" }
                    : new Object[] { "FRIENDS_1" };

            get(viewer, "/api/v1/profiles/{u}/achievements", other.username())
                    .andExpect(jsonPath("$[*].achievement", contains(earned)))
                    .andExpect(jsonPath("$[*].current", everyItem(nullValue())))
                    .andExpect(jsonPath("$[0].series").value("FRIENDS"))
                    .andExpect(jsonPath("$[0].level").value(1));
        }

        @Test
        void areForbiddenOnAPrivateNonFriend() throws Exception {
            TestUser viewer = register();
            TestUser other = register();
            makePrivate(other);

            get(viewer, "/api/v1/profiles/{u}/achievements", other.username())
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("PRIVATE_ACCOUNT"));
        }
    }

    @Nested
    class PublicCard {

        @Test
        void isAvailableWithoutSigningIn() throws Exception {
            TestUser user = register("Card", "Holder");

            get(null, "/api/v1/public/profiles/{u}", user.username().toUpperCase())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.username").value(user.username()))
                    .andExpect(jsonPath("$.firstName").value("Card"))
                    .andExpect(jsonPath("$.lastName").value("Holder"))
                    .andExpect(jsonPath("$.email").doesNotExist())
                    .andExpect(jsonPath("$.id").doesNotExist());
        }

        @Test
        void isNotFoundForUnknownUsernames() throws Exception {
            get(null, "/api/v1/public/profiles/{u}", unique("nobody"))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
        }

        @Test
        void onlyAllowsGet() throws Exception {
            post(null, "/api/v1/public/profiles/{u}", null, "anyone").andExpect(status().isUnauthorized());
        }
    }
}
