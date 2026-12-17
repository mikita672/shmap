package com.mdzvtt.shmap.route;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.web.client.ResourceAccessException;

import com.mdzvtt.shmap.directions.openrouteservice.OrsDirectionsRequest;
import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class RouteIT extends IntegrationTest {

        /** Owner and friend share a group chat. */
        private record Crew(TestUser owner, TestUser friend, long chatId) {
        }

        private Crew crew() throws Exception {
                TestUser owner = register("Olga", "Owner");
                TestUser friend = register("Fred", "Friend");
                befriend(owner, friend);
                return new Crew(owner, friend, groupChat(owner, unique("g"), friend));
        }

        private List<Number> stopIds(TestUser user, long routeId) throws Exception {
                return read(get(user, "/api/v1/routes/{id}", routeId), "$.stops[*].id");
        }

        @Nested
        class Create {

                @Test
                void createsAnEmptyWalkingRouteAndPostsItToTheChat() throws Exception {
                        Crew crew = crew();

                        long routeId = readLong(post(crew.owner(), "/api/v1/chats/{id}/routes",
                                        json("name", "  Old town  ", "message", "  Join me  "), crew.chatId())
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.chatId").value(crew.chatId()))
                                        .andExpect(jsonPath("$.name").value("Old town"))
                                        .andExpect(jsonPath("$.travelMode").value("WALKING"))
                                        .andExpect(jsonPath("$.path.status").value("NONE"))
                                        .andExpect(jsonPath("$.createdBy.id").value(crew.owner().id()))
                                        .andExpect(jsonPath("$.member").value(true))
                                        .andExpect(jsonPath("$.canEdit").value(true))
                                        .andExpect(jsonPath("$.completion").doesNotExist())
                                        .andExpect(jsonPath("$.interests", hasSize(0)))
                                        .andExpect(jsonPath("$.stops", hasSize(0))), "$.id");

                        get(crew.friend(), "/api/v1/chats/{id}/messages", crew.chatId())
                                        .andExpect(jsonPath("$[0].type").value("ROUTE"))
                                        .andExpect(jsonPath("$[0].text").value("Join me"))
                                        .andExpect(jsonPath("$[0].route.id").value(routeId))
                                        .andExpect(jsonPath("$[0].route.name").value("Old town"));
                }

                @Test
                void acceptsDrivingAndNoMessage() throws Exception {
                        Crew crew = crew();

                        post(crew.owner(), "/api/v1/chats/{id}/routes", json("name", "Drive", "travelMode", "DRIVING",
                                        "message", "   "), crew.chatId())
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.travelMode").value("DRIVING"));

                        get(crew.owner(), "/api/v1/chats/{id}/messages", crew.chatId())
                                        .andExpect(jsonPath("$[0].text").doesNotExist())
                                        .andExpect(jsonPath("$[0].route.name").value("Drive"));
                }

                @Test
                void validatesTheRequest() throws Exception {
                        Crew crew = crew();

                        post(crew.owner(), "/api/v1/chats/{id}/routes", json("name", "  "), crew.chatId())
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.fieldErrors.name").value("Route name is required"));
                        post(crew.owner(), "/api/v1/chats/{id}/routes", json("name", "r".repeat(51)), crew.chatId())
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.fieldErrors.name")
                                                        .value("Route name must be at most 50 characters"));
                        post(crew.owner(), "/api/v1/chats/{id}/routes", json("name", "R", "message", "m".repeat(2001)),
                                        crew.chatId())
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.fieldErrors.message").exists());
                        post(crew.owner(), "/api/v1/chats/{id}/routes", json("name", "R", "travelMode", "FLYING"),
                                        crew.chatId())
                                        .andExpect(status().isBadRequest());
                }

                @Test
                void onlyChatMembersCanCreateAndExFriendsCannot() throws Exception {
                        Crew crew = crew();
                        TestUser outsider = register();
                        TestUser a = register();
                        TestUser b = register();
                        befriend(a, b);
                        long direct = directChat(a, b);
                        unfriend(a, b);

                        post(outsider, "/api/v1/chats/{id}/routes", json("name", "R"), crew.chatId())
                                        .andExpect(status().isNotFound())
                                        .andExpect(jsonPath("$.code").value("CHAT_NOT_FOUND"));
                        post(a, "/api/v1/chats/{id}/routes", json("name", "R"), direct)
                                        .andExpect(status().isForbidden())
                                        .andExpect(jsonPath("$.message")
                                                        .value("You can only plan routes with friends"));
                }

                @Test
                void makesAnEmptyDirectChatShowUpInTheList() throws Exception {
                        TestUser a = register();
                        TestUser b = register();
                        befriend(a, b);
                        long direct = directChat(a, b);

                        createRoute(a, direct, "Plan");

                        get(b, "/api/v1/chats").andExpect(jsonPath("$[*].id", contains((int) direct)));
                }
        }

        @Nested
        class ReadAndList {

                @Test
                void listsTheChatsRoutesMostRecentlyChangedFirst() throws Exception {
                        Crew crew = crew();
                        routingFinds(1234.4, 600.6);
                        long first = createRoute(crew.owner(), crew.chatId(), "First");
                        long second = createRoute(crew.owner(), crew.chatId(), "Second");
                        addStop(crew.friend(), first, place("A", 52.1, 21.1));
                        addStop(crew.friend(), first, place("B", 52.2, 21.2));

                        get(crew.friend(), "/api/v1/chats/{id}/routes", crew.chatId())
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$[*].id", contains((int) first, (int) second)))
                                        .andExpect(jsonPath("$[0].stopCount").value(2))
                                        .andExpect(jsonPath("$[0].distanceMeters").value(1234))
                                        .andExpect(jsonPath("$[0].durationSeconds").value(601))
                                        .andExpect(jsonPath("$[0].finishedOn").doesNotExist())
                                        .andExpect(jsonPath("$[0].createdBy.id").value(crew.owner().id()))
                                        .andExpect(jsonPath("$[1].stopCount").value(0));
                }

                @Test
                void outsidersCannotSeeAPlannedRoute() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "Secret");
                        TestUser outsider = register();
                        befriend(outsider, crew.owner());

                        get(outsider, "/api/v1/routes/{id}", routeId)
                                        .andExpect(status().isNotFound())
                                        .andExpect(jsonPath("$.code").value("ROUTE_NOT_FOUND"));
                        get(outsider, "/api/v1/chats/{id}/routes", crew.chatId()).andExpect(status().isNotFound());
                        get(crew.owner(), "/api/v1/routes/{id}", Long.MAX_VALUE).andExpect(status().isNotFound());
                }
        }

        @Nested
        class Update {

                @Test
                void renamingAlsoRenamesTheChatMessage() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "Before");

                        patch(crew.friend(), "/api/v1/routes/{id}", json("name", "  After  "), routeId)
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.name").value("After"));

                        get(crew.owner(), "/api/v1/chats/{id}/messages", crew.chatId())
                                        .andExpect(jsonPath("$[0].route.name").value("After"));
                }

                @Test
                void needsANameOrATravelMode() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");

                        patch(crew.owner(), "/api/v1/routes/{id}", json(), routeId)
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.fieldErrors.name")
                                                        .value("Send a name or a travel mode"));
                        patch(crew.owner(), "/api/v1/routes/{id}", json("name", "   "), routeId)
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.fieldErrors.name").value("Route name can't be blank"));
                }

                @Test
                void changingTheTravelModeRebuildsThePath() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        routingFinds(1000, 100);
                        addStop(crew.owner(), routeId, place("A", 52.0, 21.0));
                        addStop(crew.owner(), routeId, place("B", 52.1, 21.1));
                        routingFinds(5000, 300);

                        patch(crew.owner(), "/api/v1/routes/{id}", json("travelMode", "DRIVING"), routeId)
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.travelMode").value("DRIVING"))
                                        .andExpect(jsonPath("$.path.status").value("READY"))
                                        .andExpect(jsonPath("$.path.distanceMeters").value(5000));

                        verify(openRouteServiceApi).directions(eq("driving-car"), any());
                }

                @Test
                void theSameTravelModeDoesNotRebuildThePath() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        routingFinds(1000, 100);
                        addStop(crew.owner(), routeId, place("A", 52.0, 21.0));
                        addStop(crew.owner(), routeId, place("B", 52.1, 21.1));

                        patch(crew.owner(), "/api/v1/routes/{id}", json("travelMode", "WALKING"), routeId)
                                        .andExpect(jsonPath("$.path.status").value("READY"));

                        verify(openRouteServiceApi, org.mockito.Mockito.times(1)).directions(anyString(), any());
                }
        }

        @Nested
        class Stops {

                @Test
                void oneStopHasNoPathAndTwoStopsGetOne() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        routingFinds(2500.5, 1800.4);

                        post(crew.friend(), "/api/v1/routes/{id}/stops",
                                        json("place", place("N1", "Start", 52.23, 21.01)),
                                        routeId)
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.stops", hasSize(1)))
                                        .andExpect(jsonPath("$.stops[0].place.name").value("Start"))
                                        .andExpect(jsonPath("$.stops[0].place.osmId").value("N1"))
                                        .andExpect(jsonPath("$.stops[0].addedBy.id").value(crew.friend().id()))
                                        .andExpect(jsonPath("$.stops[0].addedAt").isNotEmpty())
                                        .andExpect(jsonPath("$.path.status").value("NONE"));
                        verify(openRouteServiceApi, never()).directions(anyString(), any());

                        post(crew.owner(), "/api/v1/routes/{id}/stops", json("place", place("End", 52.25, 21.05)),
                                        routeId)
                                        .andExpect(jsonPath("$.path.status").value("READY"))
                                        .andExpect(jsonPath("$.path.distanceMeters").value(2501))
                                        .andExpect(jsonPath("$.path.durationSeconds").value(1800))
                                        .andExpect(jsonPath("$.path.polyline").value("encoded-polyline"));

                        ArgumentCaptor<OrsDirectionsRequest> request = ArgumentCaptor
                                        .forClass(OrsDirectionsRequest.class);
                        verify(openRouteServiceApi).directions(eq("foot-walking"), request.capture());
                        assertThat(request.getValue().coordinates()).containsExactly(List.of(21.01, 52.23),
                                        List.of(21.05, 52.25));
                        assertThat(request.getValue().instructions()).isFalse();
                }

                @Test
                void anUnreachableRoutingServiceLeavesThePathUnavailable() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        when(openRouteServiceApi.directions(anyString(), any()))
                                        .thenThrow(new ResourceAccessException("timeout"));
                        addStop(crew.owner(), routeId, place("A", 1, 1));

                        post(crew.owner(), "/api/v1/routes/{id}/stops", json("place", place("B", 1.1, 1.1)), routeId)
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.path.status").value("UNAVAILABLE"))
                                        .andExpect(jsonPath("$.path.distanceMeters").doesNotExist());
                }

                @Test
                void retryingAnUnavailablePathBuildsIt() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        addStop(crew.owner(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 1.1, 1.1));
                        get(crew.owner(), "/api/v1/routes/{id}", routeId)
                                        .andExpect(jsonPath("$.path.status").value("UNAVAILABLE"));
                        routingFinds(42, 7);

                        put(crew.friend(), "/api/v1/routes/{id}/path", null, routeId)
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.path.status").value("READY"))
                                        .andExpect(jsonPath("$.path.distanceMeters").value(42));
                }

                @Test
                void retryingAReadyPathDoesNothing() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        routingFinds(42, 7);
                        addStop(crew.owner(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 1.1, 1.1));

                        put(crew.owner(), "/api/v1/routes/{id}/path", null, routeId)
                                        .andExpect(jsonPath("$.path.status").value("READY"));

                        verify(openRouteServiceApi, org.mockito.Mockito.times(1)).directions(anyString(), any());
                }

                @Test
                void allowsAtMostTenStops() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        for (int i = 0; i < 10; i++) {
                                addStop(crew.owner(), routeId, place("S" + i, 50 + i * 0.01, 19));
                        }

                        post(crew.owner(), "/api/v1/routes/{id}/stops", json("place", place("S10", 51, 19)), routeId)
                                        .andExpect(status().isConflict())
                                        .andExpect(jsonPath("$.code").value("ROUTE_FULL"))
                                        .andExpect(jsonPath("$.message").value("A route can have at most 10 stops"));
                }

                @Test
                void removingAStopRebuildsOrClearsThePath() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        routingFinds(10, 1);
                        long a = addStop(crew.owner(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 1.1, 1.1));
                        long c = addStop(crew.owner(), routeId, place("C", 1.2, 1.2));

                        delete(crew.friend(), "/api/v1/routes/{id}/stops/{stop}", routeId, c)
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.stops[*].place.name", contains("A", "B")))
                                        .andExpect(jsonPath("$.path.status").value("READY"));
                        delete(crew.friend(), "/api/v1/routes/{id}/stops/{stop}", routeId, a)
                                        .andExpect(jsonPath("$.stops[*].place.name", contains("B")))
                                        .andExpect(jsonPath("$.path.status").value("NONE"))
                                        .andExpect(jsonPath("$.path.polyline").doesNotExist());
                        delete(crew.friend(), "/api/v1/routes/{id}/stops/{stop}", routeId, a)
                                        .andExpect(status().isNotFound())
                                        .andExpect(jsonPath("$.code").value("ROUTE_STOP_NOT_FOUND"));
                }

                @Test
                void aStopOfAnotherRouteIsNotFound() throws Exception {
                        Crew crew = crew();
                        long route1 = createRoute(crew.owner(), crew.chatId(), "R1");
                        long route2 = createRoute(crew.owner(), crew.chatId(), "R2");
                        long stop = addStop(crew.owner(), route1, place("A", 1, 1));

                        delete(crew.owner(), "/api/v1/routes/{id}/stops/{stop}", route2, stop)
                                        .andExpect(status().isNotFound());
                        assertThat(stopIds(crew.owner(), route1)).hasSize(1);
                }

                @Test
                void reordersStopsByTheFullList() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        long a = addStop(crew.owner(), routeId, place("A", 1, 1));
                        long b = addStop(crew.owner(), routeId, place("B", 2, 2));
                        long c = addStop(crew.owner(), routeId, place("C", 3, 3));

                        put(crew.friend(), "/api/v1/routes/{id}/stops/order", json("stopIds", List.of(c, a, b)),
                                        routeId)
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.stops[*].place.name", contains("C", "A", "B")));
                        get(crew.owner(), "/api/v1/routes/{id}", routeId)
                                        .andExpect(jsonPath("$.stops[*].place.name", contains("C", "A", "B")));
                }

                @Test
                void rejectsAStaleStopList() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        long a = addStop(crew.owner(), routeId, place("A", 1, 1));
                        long b = addStop(crew.owner(), routeId, place("B", 2, 2));

                        for (List<Long> stale : List.of(List.of(a), List.of(a, b, 999_999L), List.of(a, a),
                                        List.of(b, 999_999L))) {
                                put(crew.owner(), "/api/v1/routes/{id}/stops/order", json("stopIds", stale), routeId)
                                                .andExpect(status().isConflict())
                                                .andExpect(jsonPath("$.code").value("ROUTE_STOPS_CHANGED"));
                        }
                        put(crew.owner(), "/api/v1/routes/{id}/stops/order", json(), routeId)
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.fieldErrors.stopIds").value("Stop ids are required"));
                }

                @Test
                void validatesThePlace() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");

                        post(crew.owner(), "/api/v1/routes/{id}/stops", json(), routeId)
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.fieldErrors.place").value("Place is required"));
                        post(crew.owner(), "/api/v1/routes/{id}/stops", json("place", json("name", "X", "latitude", 1,
                                        "longitude", 1, "osmId", "o".repeat(33))), routeId)
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.fieldErrors['place.osmId']").exists());
                }
        }

        @Nested
        class Interests {

                @Test
                void eachMemberSetsTheirOwnCategories() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");

                        put(crew.owner(), "/api/v1/routes/{id}/interests",
                                        json("categories", List.of("FOOD", "MUSEUMS")), routeId)
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.interests", hasSize(1)))
                                        .andExpect(jsonPath("$.interests[0].user.id").value(crew.owner().id()))
                                        .andExpect(jsonPath("$.interests[0].categories", contains("MUSEUMS", "FOOD")));
                        put(crew.friend(), "/api/v1/routes/{id}/interests", json("categories", List.of("PARKS")),
                                        routeId)
                                        .andExpect(jsonPath("$.interests", hasSize(2)));

                        put(crew.owner(), "/api/v1/routes/{id}/interests", json("categories", List.of()), routeId)
                                        .andExpect(jsonPath("$.interests[*].user.id", contains(crew.friend().id())));
                }

                @Test
                void hidesInterestsOfPeopleWhoLeftTheChat() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        put(crew.friend(), "/api/v1/routes/{id}/interests", json("categories", List.of("CAFES")),
                                        routeId)
                                        .andExpect(status().isOk());

                        delete(crew.friend(), "/api/v1/chats/{id}/members/me", crew.chatId())
                                        .andExpect(status().isNoContent());

                        get(crew.owner(), "/api/v1/routes/{id}", routeId)
                                        .andExpect(jsonPath("$.interests", hasSize(0)));
                }

                @Test
                void validatesCategories() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");

                        put(crew.owner(), "/api/v1/routes/{id}/interests", json("categories", List.of("BEACHES")),
                                        routeId)
                                        .andExpect(status().isBadRequest());
                        put(crew.owner(), "/api/v1/routes/{id}/interests", json(), routeId)
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.fieldErrors.categories")
                                                        .value("Categories are required"));
                }
        }

        @Nested
        class Completion {

                @Test
                void needsTwoStops() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        addStop(crew.owner(), routeId, place("A", 1, 1));

                        complete(crew.owner(), routeId, "FRIENDS", crew.owner())
                                        .andExpect(status().isConflict())
                                        .andExpect(jsonPath("$.code").value("ROUTE_TOO_FEW_STOPS"));
                }

                @Test
                void recordsDateParticipantsAndVisibility() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        addStop(crew.owner(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 2, 2));
                        String date = LocalDate.now().minusDays(3).toString();

                        put(crew.friend(), "/api/v1/routes/{id}/completion", json("finishedOn", date,
                                        "participantIds", List.of(crew.friend().id(), crew.owner().id()), "visibility",
                                        "EVERYONE"), routeId)
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.completion.finishedOn").value(date))
                                        .andExpect(jsonPath("$.completion.completedAt").isNotEmpty())
                                        .andExpect(jsonPath("$.completion.visibility").value("EVERYONE"))
                                        .andExpect(jsonPath("$.completion.effectiveVisibility").value("EVERYONE"))
                                        .andExpect(jsonPath("$.completion.participants[*].id",
                                                        contains(crew.owner().id(), crew.friend().id())));

                        get(crew.owner(), "/api/v1/chats/{id}/routes", crew.chatId())
                                        .andExpect(jsonPath("$[0].finishedOn").value(date));
                }

                @Test
                void aPrivateParticipantLimitsEveryoneToFriends() throws Exception {
                        Crew crew = crew();
                        makePrivate(crew.friend());
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        addStop(crew.owner(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 2, 2));

                        complete(crew.owner(), routeId, "EVERYONE", crew.owner(), crew.friend())
                                        .andExpect(jsonPath("$.completion.visibility").value("EVERYONE"))
                                        .andExpect(jsonPath("$.completion.effectiveVisibility").value("FRIENDS"));
                }

                @Test
                void rejectsFutureDatesAndMissingFields() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        addStop(crew.owner(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 2, 2));

                        put(crew.owner(), "/api/v1/routes/{id}/completion", json("finishedOn",
                                        LocalDate.now().plusDays(2).toString(), "participantIds",
                                        List.of(crew.owner().id()),
                                        "visibility", "FRIENDS"), routeId)
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.fieldErrors.finishedOn")
                                                        .value("Date can't be in the future"));
                        put(crew.owner(), "/api/v1/routes/{id}/completion", json(), routeId)
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.fieldErrors.finishedOn").value("Date is required"))
                                        .andExpect(jsonPath("$.fieldErrors.participantIds")
                                                        .value("Pick at least one person who took part"))
                                        .andExpect(jsonPath("$.fieldErrors.visibility")
                                                        .value("Visibility is required"));
                        put(crew.owner(), "/api/v1/routes/{id}/completion", json("finishedOn", "2026-13-01",
                                        "participantIds", List.of(crew.owner().id()), "visibility", "FRIENDS"), routeId)
                                        .andExpect(status().isBadRequest());
                }

                @Test
                void todayIsAllowed() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        addStop(crew.owner(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 2, 2));

                        put(crew.owner(), "/api/v1/routes/{id}/completion",
                                        json("finishedOn", LocalDate.now().toString(),
                                                        "participantIds", List.of(crew.owner().id()), "visibility",
                                                        "PARTICIPANTS"),
                                        routeId)
                                        .andExpect(status().isOk());
                }

                @Test
                void participantsMustBeChatMembers() throws Exception {
                        Crew crew = crew();
                        TestUser outsider = register();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        addStop(crew.owner(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 2, 2));

                        complete(crew.owner(), routeId, "FRIENDS", crew.owner(), outsider)
                                        .andExpect(status().isBadRequest())
                                        .andExpect(jsonPath("$.code").value("NOT_CHAT_MEMBER"));
                        put(crew.owner(), "/api/v1/routes/{id}/completion", json("finishedOn", "2026-01-01",
                                        "participantIds", List.of(Integer.MAX_VALUE), "visibility", "FRIENDS"), routeId)
                                        .andExpect(status().isBadRequest());
                }

                @Test
                void aFinishedRouteIsFrozenButCanBeRenamed() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        long a = addStop(crew.owner(), routeId, place("A", 1, 1));
                        long b = addStop(crew.owner(), routeId, place("B", 2, 2));
                        complete(crew.owner(), routeId, "FRIENDS", crew.owner()).andExpect(status().isOk());

                        post(crew.owner(), "/api/v1/routes/{id}/stops", json("place", place("C", 3, 3)), routeId)
                                        .andExpect(status().isConflict())
                                        .andExpect(jsonPath("$.code").value("ROUTE_FINISHED"));
                        delete(crew.owner(), "/api/v1/routes/{id}/stops/{s}", routeId, a)
                                        .andExpect(status().isConflict());
                        put(crew.owner(), "/api/v1/routes/{id}/stops/order", json("stopIds", List.of(b, a)), routeId)
                                        .andExpect(status().isConflict());
                        patch(crew.owner(), "/api/v1/routes/{id}", json("travelMode", "DRIVING"), routeId)
                                        .andExpect(status().isConflict());
                        put(crew.owner(), "/api/v1/routes/{id}/interests", json("categories", List.of("FOOD")), routeId)
                                        .andExpect(status().isConflict());

                        patch(crew.owner(), "/api/v1/routes/{id}", json("name", "Done"), routeId)
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.name").value("Done"));
                }

                @Test
                void completingAgainKeepsTheCompletionTimeAndUpdatesParticipants() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        addStop(crew.owner(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 2, 2));
                        String completedAt = read(complete(crew.owner(), routeId, "FRIENDS", crew.owner()),
                                        "$.completion.completedAt");

                        complete(crew.owner(), routeId, "PARTICIPANTS", crew.owner(), crew.friend())
                                        .andExpect(jsonPath("$.completion.completedAt").value(completedAt))
                                        .andExpect(jsonPath("$.completion.visibility").value("PARTICIPANTS"))
                                        .andExpect(jsonPath("$.completion.participants", hasSize(2)));
                }

                @Test
                void aParticipantWhoLeftTheChatCanStayAParticipant() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        addStop(crew.owner(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 2, 2));
                        complete(crew.owner(), routeId, "FRIENDS", crew.owner(), crew.friend())
                                        .andExpect(status().isOk());
                        delete(crew.friend(), "/api/v1/chats/{id}/members/me", crew.chatId())
                                        .andExpect(status().isNoContent());

                        complete(crew.owner(), routeId, "EVERYONE", crew.owner(), crew.friend())
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.completion.participants", hasSize(2)));
                }

                @Test
                void reopeningUnfreezesTheRoute() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        addStop(crew.owner(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 2, 2));
                        complete(crew.owner(), routeId, "FRIENDS", crew.owner()).andExpect(status().isOk());

                        delete(crew.friend(), "/api/v1/routes/{id}/completion", routeId)
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.completion").doesNotExist());
                        addStop(crew.owner(), routeId, place("C", 3, 3));
                        delete(crew.friend(), "/api/v1/routes/{id}/completion", routeId).andExpect(status().isOk());
                }
        }

        @Nested
        class Delete {

                @Test
                void deletesTheRouteButKeepsItsNameInTheChat() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "Gone");
                        addStop(crew.owner(), routeId, place("A", 1, 1));

                        delete(crew.friend(), "/api/v1/routes/{id}", routeId).andExpect(status().isNoContent());

                        get(crew.owner(), "/api/v1/routes/{id}", routeId).andExpect(status().isNotFound());
                        get(crew.owner(), "/api/v1/chats/{id}/messages", crew.chatId())
                                        .andExpect(jsonPath("$[0].type").value("ROUTE"))
                                        .andExpect(jsonPath("$[0].route.id").doesNotExist())
                                        .andExpect(jsonPath("$[0].route.name").value("Gone"));
                        delete(crew.friend(), "/api/v1/routes/{id}", routeId).andExpect(status().isNotFound());
                }

                @Test
                void exFriendsCannotDeleteADirectChatRoute() throws Exception {
                        TestUser a = register();
                        TestUser b = register();
                        befriend(a, b);
                        long direct = directChat(a, b);
                        long routeId = createRoute(a, direct, "R");
                        unfriend(a, b);

                        delete(b, "/api/v1/routes/{id}", routeId).andExpect(status().isForbidden());
                        get(b, "/api/v1/routes/{id}", routeId)
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.canEdit").value(false));
                }
        }

        @Nested
        class Outsiders {

                @Test
                void seeARouteOpenToEveryoneWithoutMemberOnlyDetails() throws Exception {
                        Crew crew = crew();
                        TestUser stranger = register();
                        long chatId = crew.chatId();
                        long routeId = createRoute(crew.friend(), chatId, "Public walk");
                        put(crew.owner(), "/api/v1/routes/{id}/interests", json("categories", List.of("FOOD")), routeId)
                                        .andExpect(status().isOk());
                        addStop(crew.friend(), routeId, place("A", 1, 1));
                        addStop(crew.owner(), routeId, place("B", 2, 2));
                        complete(crew.owner(), routeId, "EVERYONE", crew.owner()).andExpect(status().isOk());

                        get(stranger, "/api/v1/routes/{id}", routeId)
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.member").value(false))
                                        .andExpect(jsonPath("$.canEdit").value(false))
                                        .andExpect(jsonPath("$.chatId").doesNotExist())
                                        .andExpect(jsonPath("$.createdBy").doesNotExist())
                                        .andExpect(jsonPath("$.interests", hasSize(0)))
                                        .andExpect(jsonPath("$.stops[0].addedBy").doesNotExist())
                                        .andExpect(jsonPath("$.stops[1].addedBy.id").value(crew.owner().id()))
                                        .andExpect(jsonPath("$.completion.participants[*].id",
                                                        contains(crew.owner().id())));
                }

                @Test
                void followTheVisibilityRules() throws Exception {
                        Crew crew = crew();
                        TestUser ownersFriend = register();
                        TestUser stranger = register();
                        befriend(crew.owner(), ownersFriend);

                        long participantsOnly = finishedRoute(crew.owner(), "PARTICIPANTS", crew.friend());
                        long friendsOnly = finishedRoute(crew.owner(), "FRIENDS", crew.friend());
                        long everyone = finishedRoute(crew.owner(), "EVERYONE", crew.friend());

                        get(ownersFriend, "/api/v1/routes/{id}", participantsOnly).andExpect(status().isNotFound());
                        get(ownersFriend, "/api/v1/routes/{id}", friendsOnly).andExpect(status().isOk());
                        get(ownersFriend, "/api/v1/routes/{id}", everyone).andExpect(status().isOk());
                        get(stranger, "/api/v1/routes/{id}", friendsOnly).andExpect(status().isNotFound());
                        get(stranger, "/api/v1/routes/{id}", everyone).andExpect(status().isOk());
                }

                @Test
                void neverSeeRoutesOfSomeoneTheyBlockedOrWhoBlockedThem() throws Exception {
                        Crew crew = crew();
                        TestUser blocker = register();
                        long everyone = finishedRoute(crew.owner(), "EVERYONE", crew.friend());

                        block(blocker, crew.friend());

                        get(blocker, "/api/v1/routes/{id}", everyone).andExpect(status().isNotFound());
                        get(crew.friend(), "/api/v1/routes/{id}", everyone).andExpect(status().isOk());
                }

                @Test
                void aPrivateParticipantHidesAnEveryoneRouteFromStrangers() throws Exception {
                        Crew crew = crew();
                        TestUser stranger = register();
                        makePrivate(crew.friend());

                        long routeId = finishedRoute(crew.owner(), "EVERYONE", crew.friend());

                        get(stranger, "/api/v1/routes/{id}", routeId).andExpect(status().isNotFound());
                }
        }

        @Nested
        class RepeatedRequests {

                @Test
                void aRepeatedCreateReturnsTheFirstRoute() throws Exception {
                        Crew crew = crew();
                        String clientId = UUID.randomUUID().toString();

                        long first = readLong(post(crew.owner(), "/api/v1/chats/{id}/routes",
                                        json("name", "Walk", "clientId", clientId), crew.chatId())
                                        .andExpect(status().isCreated()), "$.id");
                        long again = readLong(post(crew.owner(), "/api/v1/chats/{id}/routes",
                                        json("name", "Other walk", "travelMode", "DRIVING", "clientId", clientId),
                                        crew.chatId())
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.name").value("Walk"))
                                        .andExpect(jsonPath("$.travelMode").value("WALKING")), "$.id");
                        long otherCreator = readLong(post(crew.friend(), "/api/v1/chats/{id}/routes",
                                        json("name", "Fred's walk", "clientId", clientId), crew.chatId())
                                        .andExpect(status().isCreated()), "$.id");

                        assertThat(again).isEqualTo(first);
                        assertThat(otherCreator).isNotEqualTo(first);
                        get(crew.owner(), "/api/v1/chats/{id}/routes", crew.chatId())
                                        .andExpect(jsonPath("$", hasSize(2)));
                        get(crew.owner(), "/api/v1/chats/{id}/messages", crew.chatId())
                                        .andExpect(jsonPath("$[?(@.type == 'ROUTE')]", hasSize(2)));
                }

                @Test
                void aRepeatedCreateNeedsMembershipButNotFriendship() throws Exception {
                        TestUser a = register();
                        TestUser b = register();
                        TestUser outsider = register();
                        befriend(a, b);
                        long direct = directChat(a, b);
                        String clientId = UUID.randomUUID().toString();
                        long routeId = readLong(
                                        post(a, "/api/v1/chats/{id}/routes", json("name", "Walk", "clientId", clientId),
                                                        direct).andExpect(status().isCreated()),
                                        "$.id");
                        unfriend(a, b);

                        post(outsider, "/api/v1/chats/{id}/routes", json("name", "Walk", "clientId", clientId), direct)
                                        .andExpect(status().isNotFound())
                                        .andExpect(jsonPath("$.code").value("CHAT_NOT_FOUND"));
                        post(a, "/api/v1/chats/{id}/routes", json("name", "Walk", "clientId", clientId), direct)
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.id").value(routeId))
                                        .andExpect(jsonPath("$.canEdit").value(false));
                        post(a, "/api/v1/chats/{id}/routes",
                                        json("name", "Walk", "clientId", UUID.randomUUID().toString()),
                                        direct)
                                        .andExpect(status().isForbidden())
                                        .andExpect(jsonPath("$.code").value("NOT_FRIENDS"));
                }

                @Test
                void aRepeatedStopAddReturnsTheRouteUnchangedAndBuildsNoPath() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        routingFinds(1000, 600);
                        addStop(crew.owner(), routeId, place("A", 52.23, 21.01));
                        String clientId = UUID.randomUUID().toString();

                        String updatedAt = read(post(crew.owner(), "/api/v1/routes/{id}/stops",
                                        json("place", place("B", 52.25, 21.05), "clientId", clientId), routeId)
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.stops", hasSize(2))), "$.updatedAt");
                        post(crew.owner(), "/api/v1/routes/{id}/stops",
                                        json("place", place("C", 52.27, 21.09), "clientId", clientId), routeId)
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.stops", hasSize(2)))
                                        .andExpect(jsonPath("$.stops[1].place.name").value("B"))
                                        .andExpect(jsonPath("$.updatedAt").value(updatedAt));
                        verify(openRouteServiceApi, times(1)).directions(anyString(), any());

                        post(crew.friend(), "/api/v1/routes/{id}/stops",
                                        json("place", place("B", 52.25, 21.05), "clientId", clientId), routeId)
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.stops", hasSize(3)))
                                        .andExpect(jsonPath("$.stops[2].addedBy.id").value(crew.friend().id()));
                }

                @Test
                void aRepeatedStopAddStillAnswersAfterTheRouteIsFinished() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        String clientId = UUID.randomUUID().toString();
                        addStop(crew.owner(), routeId, place("A", 1, 1));
                        post(crew.owner(), "/api/v1/routes/{id}/stops",
                                        json("place", place("B", 2, 2), "clientId", clientId),
                                        routeId).andExpect(status().isCreated());
                        complete(crew.owner(), routeId, "FRIENDS", crew.owner()).andExpect(status().isOk());

                        post(crew.owner(), "/api/v1/routes/{id}/stops",
                                        json("place", place("B", 2, 2), "clientId", clientId),
                                        routeId)
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.stops", hasSize(2)))
                                        .andExpect(jsonPath("$.completion").exists());
                        post(crew.owner(), "/api/v1/routes/{id}/stops",
                                        json("place", place("C", 3, 3), "clientId", UUID.randomUUID().toString()),
                                        routeId)
                                        .andExpect(status().isConflict())
                                        .andExpect(jsonPath("$.code").value("ROUTE_FINISHED"));
                }

                @Test
                void rejectsAClientIdThatIsNotAUuid() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");

                        post(crew.owner(), "/api/v1/chats/{id}/routes", json("name", "R", "clientId", "not-a-uuid"),
                                        crew.chatId())
                                        .andExpect(status().isBadRequest());
                        post(crew.owner(), "/api/v1/routes/{id}/stops",
                                        json("place", place("A", 1, 1), "clientId", "not-a-uuid"), routeId)
                                        .andExpect(status().isBadRequest());
                }

                @Test
                void aReplayAfterTheRouteWasDeletedAnswersNotFoundAndCreatesNothing() throws Exception {
                        Crew crew = crew();
                        String clientId = UUID.randomUUID().toString();
                        long routeId = readLong(post(crew.owner(), "/api/v1/chats/{id}/routes",
                                        json("name", "Walk", "clientId", clientId), crew.chatId())
                                        .andExpect(status().isCreated()), "$.id");
                        delete(crew.friend(), "/api/v1/routes/{id}", routeId).andExpect(status().isNoContent());

                        post(crew.owner(), "/api/v1/chats/{id}/routes", json("name", "Walk", "clientId", clientId),
                                        crew.chatId())
                                        .andExpect(status().isNotFound())
                                        .andExpect(jsonPath("$.code").value("ROUTE_NOT_FOUND"));

                        get(crew.owner(), "/api/v1/chats/{id}/routes", crew.chatId())
                                        .andExpect(jsonPath("$", hasSize(0)));
                        get(crew.owner(), "/api/v1/chats/{id}/messages", crew.chatId())
                                        .andExpect(jsonPath("$[?(@.type == 'ROUTE')]", hasSize(1)));
                }

                @Test
                void aReplayAfterTheStopWasRemovedReturnsTheRouteWithoutIt() throws Exception {
                        Crew crew = crew();
                        long routeId = createRoute(crew.owner(), crew.chatId(), "R");
                        routingFinds(1000, 600);
                        addStop(crew.owner(), routeId, place("A", 52.23, 21.01));
                        String clientId = UUID.randomUUID().toString();
                        List<Number> ids = read(post(crew.owner(), "/api/v1/routes/{id}/stops",
                                        json("place", place("B", 52.25, 21.05), "clientId", clientId), routeId)
                                        .andExpect(status().isCreated()), "$.stops[*].id");
                        delete(crew.friend(), "/api/v1/routes/{id}/stops/{stopId}", routeId, ids.getLast())
                                        .andExpect(status().isOk());
                        clearInvocations(openRouteServiceApi);

                        post(crew.owner(), "/api/v1/routes/{id}/stops",
                                        json("place", place("B", 52.25, 21.05), "clientId", clientId), routeId)
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.stops", hasSize(1)))
                                        .andExpect(jsonPath("$.stops[0].place.name").value("A"));
                        verify(openRouteServiceApi, never()).directions(anyString(), any());
                }

                @Test
                void aClientIdBelongsToOneRequest() throws Exception {
                        Crew crew = crew();
                        long direct = directChat(crew.owner(), crew.friend());
                        String createKey = UUID.randomUUID().toString();
                        String stopKey = UUID.randomUUID().toString();
                        long routeId = readLong(post(crew.owner(), "/api/v1/chats/{id}/routes",
                                        json("name", "Walk", "clientId", createKey), crew.chatId())
                                        .andExpect(status().isCreated()), "$.id");
                        long otherRouteId = createRoute(crew.owner(), crew.chatId(), "Other");
                        post(crew.owner(), "/api/v1/routes/{id}/stops",
                                        json("place", place("A", 1, 1), "clientId", stopKey), routeId)
                                        .andExpect(status().isCreated());

                        post(crew.owner(), "/api/v1/chats/{id}/routes", json("name", "Walk", "clientId", createKey),
                                        direct)
                                        .andExpect(status().isConflict())
                                        .andExpect(jsonPath("$.code").value("CLIENT_ID_REUSED"));
                        post(crew.owner(), "/api/v1/routes/{id}/stops",
                                        json("place", place("B", 2, 2), "clientId", createKey), routeId)
                                        .andExpect(status().isConflict())
                                        .andExpect(jsonPath("$.code").value("CLIENT_ID_REUSED"));
                        post(crew.owner(), "/api/v1/routes/{id}/stops",
                                        json("place", place("A", 1, 1), "clientId", stopKey), otherRouteId)
                                        .andExpect(status().isConflict())
                                        .andExpect(jsonPath("$.code").value("CLIENT_ID_REUSED"));
                        post(crew.owner(), "/api/v1/chats/{id}/routes", json("name", "Walk", "clientId", stopKey),
                                        crew.chatId())
                                        .andExpect(status().isConflict())
                                        .andExpect(jsonPath("$.code").value("CLIENT_ID_REUSED"));

                        get(crew.owner(), "/api/v1/chats/{id}/routes", direct).andExpect(jsonPath("$", hasSize(0)));
                        get(crew.owner(), "/api/v1/chats/{id}/routes", crew.chatId())
                                        .andExpect(jsonPath("$", hasSize(2)));
                        assertThat(stopIds(crew.owner(), routeId)).hasSize(1);
                        assertThat(stopIds(crew.owner(), otherRouteId)).isEmpty();
                }
        }
}
