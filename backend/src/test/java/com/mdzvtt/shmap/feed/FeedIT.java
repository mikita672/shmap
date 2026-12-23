package com.mdzvtt.shmap.feed;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class FeedIT extends IntegrationTest {

    private List<Number> feedIds(TestUser viewer) throws Exception {
        return read(get(viewer, "/api/v1/feed").andExpect(status().isOk()), "$.routes[*].id");
    }

    private static List<Integer> ints(long... ids) {
        List<Integer> result = new ArrayList<>();
        for (long id : ids) {
            result.add((int) id);
        }
        return result;
    }

    @Nested
    class Visibility {

        @Test
        void showsFinishedRoutesOfFriendsNewestFirst() throws Exception {
            TestUser viewer = register();
            TestUser friend = register("Fiona", "Friend");
            TestUser other = register();
            befriend(viewer, friend);
            befriend(friend, other);
            routingFinds(3210, 900);
            long older = finishedRoute(friend, "FRIENDS", other);
            long newer = finishedRoute(friend, "EVERYONE", other);

            get(viewer, "/api/v1/feed")
                    .andExpect(jsonPath("$.routes[*].id", contains(ints(newer, older).toArray())))
                    .andExpect(jsonPath("$.nextCursor").doesNotExist())
                    .andExpect(jsonPath("$.routes[0].travelMode").value("WALKING"))
                    .andExpect(jsonPath("$.routes[0].path.status").value("READY"))
                    .andExpect(jsonPath("$.routes[0].path.distanceMeters").value(3210))
                    .andExpect(jsonPath("$.routes[0].stops", hasSize(2)))
                    .andExpect(jsonPath("$.routes[0].stops[0].latitude").value(52.2297))
                    .andExpect(jsonPath("$.routes[0].finishedOn").isNotEmpty())
                    .andExpect(jsonPath("$.routes[0].completedAt").isNotEmpty())
                    .andExpect(jsonPath("$.routes[0].participants", hasSize(2)));
        }

        @Test
        void hidesParticipantsOnlyRoutesFromNonParticipants() throws Exception {
            TestUser viewer = register();
            TestUser friend = register();
            TestUser other = register();
            befriend(viewer, friend);
            befriend(friend, other);

            long hidden = finishedRoute(friend, "PARTICIPANTS", other);

            assertThat(feedIds(viewer)).doesNotContain((int) hidden);
            get(viewer, "/api/v1/routes/{id}", hidden).andExpect(status().isNotFound());
        }

        @Test
        void showsAParticipantsOnlyRouteToAParticipantWithAFriendAlong() throws Exception {
            TestUser viewer = register();
            TestUser friend = register();
            befriend(viewer, friend);

            long routeId = finishedRoute(friend, "PARTICIPANTS", viewer);

            assertThat(feedIds(viewer)).containsExactly((int) routeId);
        }

        @Test
        void leavesOutRoutesWhereNoUnmutedFriendTookPart() throws Exception {
            TestUser viewer = register();
            TestUser friend = register();
            TestUser muted = register();
            befriend(viewer, friend);
            befriend(viewer, muted);
            befriend(friend, muted);
            put(viewer, "/api/v1/friends/{id}/mute", null, muted.id()).andExpect(status().isNoContent());
            TestUser exFriend = register();
            befriend(viewer, exFriend);
            befriend(exFriend, friend);
            befriend(exFriend, muted);

            long soloOfViewer = finishedRoute(viewer, "EVERYONE", exFriend);
            unfriend(viewer, exFriend);
            long mutedOnly = finishedRoute(muted, "EVERYONE", exFriend);
            long mutedAndFriend = finishedRoute(muted, "EVERYONE", friend);

            assertThat(feedIds(viewer)).containsExactly((int) mutedAndFriend);
            get(viewer, "/api/v1/routes/{id}", soloOfViewer).andExpect(status().isOk());
            get(viewer, "/api/v1/routes/{id}", mutedOnly).andExpect(status().isOk());
        }

        @Test
        void leavesOutRoutesWithABlockedParticipant() throws Exception {
            TestUser viewer = register();
            TestUser friend = register();
            TestUser enemy = register();
            befriend(viewer, friend);
            befriend(friend, enemy);
            long routeId = finishedRoute(friend, "EVERYONE", enemy);
            assertThat(feedIds(viewer)).containsExactly((int) routeId);

            block(enemy, viewer);

            assertThat(feedIds(viewer)).isEmpty();
            get(viewer, "/api/v1/routes/{id}", routeId).andExpect(status().isNotFound());
        }

        @Test
        void aPrivateParticipantStillLetsFriendsSeeAnEveryoneRoute() throws Exception {
            TestUser viewer = register();
            TestUser friend = register();
            TestUser secretive = register();
            befriend(viewer, friend);
            befriend(friend, secretive);
            makePrivate(secretive);

            long routeId = finishedRoute(friend, "EVERYONE", secretive);

            assertThat(feedIds(viewer)).containsExactly((int) routeId);
        }

        @Test
        void plannedAndReopenedRoutesAreNotInTheFeed() throws Exception {
            TestUser viewer = register();
            TestUser friend = register();
            TestUser other = register();
            befriend(viewer, friend);
            befriend(friend, other);
            long chatId = groupChat(friend, "G", other);
            long planned = createRoute(friend, chatId, "Planned");
            addStop(friend, planned, place("A", 1, 1));
            addStop(friend, planned, place("B", 2, 2));
            long reopened = finishedRoute(friend, "EVERYONE", other);

            delete(friend, "/api/v1/routes/{id}/completion", reopened).andExpect(status().isOk());

            assertThat(feedIds(viewer)).isEmpty();
        }

        @Test
        void ordersParticipantsFavoritesFriendsViewerThenOthers() throws Exception {
            TestUser viewer = register("Viktor", "Viewer");
            TestUser favorite = register("Zofia", "Favorite");
            TestUser friend = register("Adam", "Friend");
            TestUser stranger = register("Aaron", "Stranger");
            befriend(viewer, favorite);
            befriend(viewer, friend);
            befriend(friend, favorite);
            befriend(friend, stranger);
            put(viewer, "/api/v1/friends/{id}/favorite", null, favorite.id()).andExpect(status().isNoContent());

            finishedRoute(friend, "FRIENDS", stranger, viewer, favorite);

            get(viewer, "/api/v1/feed").andExpect(jsonPath("$.routes[0].participants[*].id",
                    contains(favorite.id(), friend.id(), viewer.id(), stranger.id())));
        }
    }

    @Nested
    class Paging {

        @Test
        void pagesTwentyAtATimeWithoutGapsOrRepeats() throws Exception {
            TestUser viewer = register();
            TestUser friend = register();
            TestUser other = register();
            befriend(viewer, friend);
            befriend(friend, other);
            List<Integer> created = new ArrayList<>();
            for (int i = 0; i < 21; i++) {
                created.add((int) finishedRoute(friend, "FRIENDS", other));
            }

            var first = get(viewer, "/api/v1/feed")
                    .andExpect(jsonPath("$.routes", hasSize(20)))
                    .andExpect(jsonPath("$.nextCursor").isNotEmpty());
            String cursor = read(first, "$.nextCursor");
            List<Integer> seen = new ArrayList<>(read(first, "$.routes[*].id"));
            var second = get(viewer, "/api/v1/feed?cursor={c}", cursor)
                    .andExpect(jsonPath("$.routes", hasSize(1)))
                    .andExpect(jsonPath("$.nextCursor").doesNotExist());
            seen.addAll(read(second, "$.routes[*].id"));

            assertThat(seen).containsExactlyElementsOf(created.reversed());
        }

        @Test
        void anEmptyCursorMeansTheFirstPage() throws Exception {
            TestUser viewer = register();

            get(viewer, "/api/v1/feed?cursor=")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.routes", hasSize(0)))
                    .andExpect(jsonPath("$.nextCursor").doesNotExist());
        }

        @Test
        void rejectsMalformedCursors() throws Exception {
            TestUser viewer = register();
            Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();

            for (String cursor : List.of("!!!", "abc", encoder.encodeToString("1:2:3".getBytes(StandardCharsets.UTF_8)),
                    encoder.encodeToString("x:1".getBytes(StandardCharsets.UTF_8)),
                    encoder.encodeToString("1:".getBytes(StandardCharsets.UTF_8)))) {
                get(viewer, "/api/v1/feed?cursor={c}", cursor)
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                        .andExpect(jsonPath("$.fieldErrors.cursor").value("Invalid cursor"));
            }
        }

        @Test
        void rejectsACursorWithADateTheDatabaseCannotStore() throws Exception {
            TestUser viewer = register();
            String cursor = Base64.getUrlEncoder().withoutPadding()
                    .encodeToString("-9000000000000000000:1".getBytes(StandardCharsets.UTF_8));

            get(viewer, "/api/v1/feed?cursor={c}", cursor).andExpect(status().isBadRequest());
        }
    }

    @Nested
    class Map_ {

        @Test
        void showsTheSameRoutesAsTheFeedWithStops() throws Exception {
            TestUser viewer = register();
            TestUser friend = register();
            TestUser other = register();
            befriend(viewer, friend);
            befriend(friend, other);
            long first = finishedRoute(friend, "FRIENDS", other);
            long second = finishedRoute(friend, "EVERYONE", other);
            finishedRoute(friend, "PARTICIPANTS", other);

            get(viewer, "/api/v1/feed/map")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.routes[*].id", contains(ints(second, first).toArray())))
                    .andExpect(jsonPath("$.routes[0].stops[1].longitude").value(21.02));
        }

        @Test
        void needsAToken() throws Exception {
            get(null, "/api/v1/feed/map").andExpect(status().isUnauthorized());
            get(null, "/api/v1/feed").andExpect(status().isUnauthorized());
        }
    }

    @Nested
    class ProfileRoutes {

        @Test
        void listsTheOwnersVisibleRoutesWithTheOwnerFirst() throws Exception {
            TestUser viewer = register();
            TestUser owner = register("Zuzanna", "Owner");
            TestUser buddy = register("Ada", "Buddy");
            befriend(viewer, owner);
            befriend(owner, buddy);
            long friendsRoute = finishedRoute(owner, "FRIENDS", buddy);
            long participantsRoute = finishedRoute(owner, "PARTICIPANTS", buddy);

            get(viewer, "/api/v1/profiles/{u}/routes", owner.username())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.routes[*].id", contains((int) friendsRoute)))
                    .andExpect(jsonPath("$.routes[0].participants[*].id", contains(owner.id(), buddy.id())));
            get(owner, "/api/v1/profiles/{u}/routes", owner.username())
                    .andExpect(jsonPath("$.routes[*].id", contains(ints(participantsRoute, friendsRoute).toArray())));
        }

        @Test
        void statsCountTheVisibleRoutesAndReadyDistance() throws Exception {
            TestUser viewer = register();
            TestUser owner = register();
            TestUser buddy = register();
            befriend(viewer, owner);
            befriend(owner, buddy);
            routingFinds(1500, 600);
            finishedRoute(owner, "FRIENDS", buddy);
            finishedRoute(owner, "PARTICIPANTS", buddy);

            get(viewer, "/api/v1/profiles/{u}", owner.username())
                    .andExpect(jsonPath("$.routesCount").value(1))
                    .andExpect(jsonPath("$.distanceMeters").value(1500));
            get(owner, "/api/v1/profiles/{u}", owner.username())
                    .andExpect(jsonPath("$.routesCount").value(2))
                    .andExpect(jsonPath("$.distanceMeters").value(3000));
        }

        @Test
        void strangersSeeOnlyEveryoneRoutesWithoutPrivateParticipants() throws Exception {
            TestUser stranger = register();
            TestUser owner = register();
            TestUser buddy = register();
            TestUser secretive = register();
            befriend(owner, buddy);
            befriend(owner, secretive);
            makePrivate(secretive);
            long open = finishedRoute(owner, "EVERYONE", buddy);
            finishedRoute(owner, "FRIENDS", buddy);
            finishedRoute(owner, "EVERYONE", secretive);

            get(stranger, "/api/v1/profiles/{u}/routes", owner.username())
                    .andExpect(jsonPath("$.routes[*].id", contains((int) open)));
        }

        @Test
        void areForbiddenOnAPrivateNonFriend() throws Exception {
            TestUser viewer = register();
            TestUser owner = register();
            makePrivate(owner);

            get(viewer, "/api/v1/profiles/{u}/routes", owner.username())
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("PRIVATE_ACCOUNT"));
        }

        @Test
        void rejectAMalformedCursor() throws Exception {
            TestUser viewer = register();

            get(viewer, "/api/v1/profiles/{u}/routes?cursor=!!", viewer.username())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.cursor").value("Invalid cursor"));
        }

        @Test
        void finishedRoutesStayWhenEveryoneLeavesTheirGroup() throws Exception {
            TestUser viewer = register();
            TestUser owner = register();
            TestUser buddy = register();
            befriend(viewer, owner);
            befriend(owner, buddy);
            long chatId = groupChat(owner, "Trip", buddy);
            long routeId = createRoute(owner, chatId, "Done together");
            addStop(owner, routeId, place("A", 1, 1));
            addStop(owner, routeId, place("B", 2, 2));
            complete(owner, routeId, "FRIENDS", owner, buddy).andExpect(status().isOk());

            delete(owner, "/api/v1/chats/{id}/members/me", chatId).andExpect(status().isNoContent());
            delete(buddy, "/api/v1/chats/{id}/members/me", chatId).andExpect(status().isNoContent());

            get(viewer, "/api/v1/profiles/{u}", owner.username()).andExpect(jsonPath("$.routesCount").value(1));
            get(viewer, "/api/v1/feed").andExpect(jsonPath("$.routes[*].id", contains((int) routeId)));
            get(owner, "/api/v1/routes/{id}", routeId)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.member").value(false))
                    .andExpect(jsonPath("$.canEdit").value(false))
                    .andExpect(jsonPath("$.chatId").doesNotExist());
            get(owner, "/api/v1/profiles/{u}/achievements", owner.username())
                    .andExpect(jsonPath("$[?(@.achievement == 'ROUTES_1')].earnedAt", contains(notNullValue())))
                    .andExpect(jsonPath("$[?(@.achievement == 'ROUTES_1')].current", contains(1)));
        }
    }
}
