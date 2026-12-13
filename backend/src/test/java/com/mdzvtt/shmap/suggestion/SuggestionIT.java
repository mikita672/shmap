package com.mdzvtt.shmap.suggestion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.startsWith;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.assertj.core.api.SoftAssertions;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;

import com.mdzvtt.shmap.ai.dto.ChatCompletionRequest;
import com.mdzvtt.shmap.ai.dto.ChatCompletionResponse;
import com.mdzvtt.shmap.place.photon.PhotonResponse;
import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class SuggestionIT extends IntegrationTest {

    private static final double LAT = 50.0614;
    private static final double LON = 19.9366;

    private record Crew(TestUser owner, TestUser friend, long chatId, long routeId) {
    }

    /**
     * A route with one stop in Kraków; the owner likes food, the friend likes
     * parks.
     */
    private Crew crew() throws Exception {
        TestUser owner = register("Olga", "Owner");
        TestUser friend = register();
        befriend(owner, friend);
        long chatId = groupChat(owner, unique("g"), friend);
        long routeId = createRoute(owner, chatId, "Walk");
        addStop(owner, routeId, place("N1", "Rynek", LAT, LON));
        interests(owner, routeId, "FOOD");
        interests(friend, routeId, "PARKS");
        return new Crew(owner, friend, chatId, routeId);
    }

    private void interests(TestUser user, long routeId, String... categories) throws Exception {
        put(user, "/api/v1/routes/{id}/interests", json("categories", List.of(categories)), routeId)
                .andExpect(status().isOk());
    }

    private static PhotonResponse.Feature feature(String osmType, long osmId, String name, double lat, double lon) {
        return new PhotonResponse.Feature(new PhotonResponse.Geometry(List.of(lon, lat)),
                new PhotonResponse.Properties(osmType, osmId, "amenity", "x", null, name, "Floriańska", "5", null,
                        null, null, "Kraków", null, null));
    }

    /**
     * Photon answers per include list: restaurants and parks get two places each.
     */
    private void photonFindsPlaces() {
        when(photonApi.search(anyString(), anyString(), anyInt(), anyString())).thenAnswer(invocation -> {
            String include = invocation.getArgument(0);
            if (include.contains("restaurant")) {
                return new PhotonResponse(List.of(
                        feature("N", 101, "Pod Aniołami", LAT + 0.001, LON),
                        feature("N", 102, "Szara", LAT + 0.002, LON)));
            }
            if (include.contains("park")) {
                return new PhotonResponse(List.of(
                        feature("W", 201, "Planty", LAT, LON + 0.001),
                        feature("W", 202, "Park Jordana", LAT, LON + 0.01)));
            }
            return new PhotonResponse(List.of());
        });
    }

    private void modelAnswers(String content) {
        modelAnswers(content, "stop");
    }

    private void modelAnswers(String content, String finishReason) {
        when(chatCompletionsApi.complete(any())).thenReturn(new ChatCompletionResponse("test-model-2026",
                List.of(new ChatCompletionResponse.Choice(new ChatCompletionResponse.Message(content), finishReason)),
                new ChatCompletionResponse.Usage(100, 20, 120)));
    }

    private static String picks(String... idAndReason) {
        StringBuilder json = new StringBuilder("{\"suggestions\":[");
        for (int i = 0; i < idAndReason.length; i += 2) {
            if (i > 0) {
                json.append(',');
            }
            json.append("{\"candidateId\":\"").append(idAndReason[i]).append("\",\"reason\":\"")
                    .append(idAndReason[i + 1]).append("\"}");
        }
        return json.append("]}").toString();
    }

    private String userCounterKey(TestUser user) {
        return "ai:suggestions:user:" + user.id() + ":" + LocalDate.now(ZoneOffset.UTC);
    }

    private String usedToday(TestUser user) {
        return redis.opsForValue().get(userCounterKey(user));
    }

    @FunctionalInterface
    private interface Steps {
        void run() throws Exception;
    }

    /**
     * The limiter keeps its counters per UTC day. If a test fails and UTC midnight
     * passed while it ran, its requests
     * may have been split across two days' counters, so it runs once more from the
     * start with new users.
     */
    private static void withinOneUtcDay(Steps steps) throws Exception {
        LocalDate day = LocalDate.now(ZoneOffset.UTC);
        try {
            steps.run();
        } catch (AssertionError e) {
            if (LocalDate.now(ZoneOffset.UTC).equals(day)) {
                throw e;
            }
            steps.run();
        }
    }

    @Nested
    class Suggest {

        @Test
        void savesThePicksInTheModelsOrder() throws Exception {
            withinOneUtcDay(() -> {
                Crew crew = crew();
                photonFindsPlaces();
                modelAnswers(picks("c2", "Classic Polish food.", "c1", "  Green break between stops.  "));

                post(crew.friend(), "/api/v1/routes/{id}/suggestions", json("note", "  vegetarian please  "),
                        crew.routeId())
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.suggestedBy.id").value(crew.friend().id()))
                        .andExpect(jsonPath("$.suggestedAt").isNotEmpty())
                        .andExpect(jsonPath("$.note").value("vegetarian please"))
                        .andExpect(jsonPath("$.model").value("test-model-2026"))
                        .andExpect(jsonPath("$.suggestions", hasSize(2)))
                        .andExpect(jsonPath("$.suggestions[0].category").value("FOOD"))
                        .andExpect(jsonPath("$.suggestions[0].place.name").value("Pod Aniołami"))
                        .andExpect(jsonPath("$.suggestions[0].place.osmId").value("N101"))
                        .andExpect(jsonPath("$.suggestions[0].place.address").value("Floriańska 5, Kraków"))
                        .andExpect(jsonPath("$.suggestions[0].reason").value("Classic Polish food."))
                        .andExpect(jsonPath("$.suggestions[1].category").value("PARKS"))
                        .andExpect(jsonPath("$.suggestions[1].place.name").value("Planty"))
                        .andExpect(jsonPath("$.suggestions[1].reason").value("Green break between stops."));

                get(crew.owner(), "/api/v1/routes/{id}/suggestions", crew.routeId())
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.suggestions[*].place.name", contains("Pod Aniołami", "Planty")));
                assertThat(usedToday(crew.friend())).isEqualTo("1");
            });
        }

        @Test
        void asksPhotonPerCategoryAroundTheStopsAndTellsTheModelEverything() throws Exception {
            Crew crew = crew();
            photonFindsPlaces();
            modelAnswers(picks("c1", "Nice."));

            post(crew.owner(), "/api/v1/routes/{id}/suggestions", json("note", "with \"kids\" | please"),
                    crew.routeId()).andExpect(status().isCreated());

            ArgumentCaptor<String> bbox = ArgumentCaptor.forClass(String.class);
            verify(photonApi).search(eq("osm.amenity.restaurant"), bbox.capture(), eq(20), eq("en"));
            verify(photonApi).search(eq("osm.leisure.park,osm.leisure.garden"), anyString(), eq(20), eq("en"));
            String[] box = bbox.getValue().split(",");
            assertThat(Double.parseDouble(box[0])).isLessThan(LON).isGreaterThan(LON - 0.05);
            assertThat(Double.parseDouble(box[1])).isLessThan(LAT).isGreaterThan(LAT - 0.05);
            assertThat(Double.parseDouble(box[2])).isGreaterThan(LON);
            assertThat(Double.parseDouble(box[3])).isGreaterThan(LAT);

            ArgumentCaptor<ChatCompletionRequest> request = ArgumentCaptor.forClass(ChatCompletionRequest.class);
            verify(chatCompletionsApi).complete(request.capture());
            ChatCompletionRequest sent = request.getValue();
            assertThat(sent.model()).isEqualTo("test-model");
            assertThat(sent.messages()).extracting(m -> m.role()).containsExactly("system", "user");
            String user = sent.messages().get(1).content();
            assertThat(user)
                    .contains("Travel mode: walking")
                    .contains("Already on the route: 1. Rynek")
                    .contains("- Member A: FOOD")
                    .contains("- Member B: PARKS")
                    .contains("Note from the person asking: \"with kids please\"")
                    .contains("c1 | Planty | PARKS | ")
                    .contains("c2 | Pod Aniołami | FOOD | ");
            assertThat(sent.responseFormat().type()).isEqualTo("json_schema");
            assertThat(sent.responseFormat().jsonSchema().name()).isEqualTo("place_suggestions");
            assertThat(sent.responseFormat().jsonSchema().strict()).isTrue();
            assertThat(sent.responseFormat().jsonSchema().schema()
                    .at("/properties/suggestions/items/properties/candidateId/enum").size()).isEqualTo(4);
            assertThat(sent.responseFormat().jsonSchema().schema().has("$schema")).isFalse();
        }

        @Test
        void skipsPlacesAlreadyOnTheRouteAndHidesThemFromTheSavedSet() throws Exception {
            Crew crew = crew();
            when(photonApi.search(anyString(), anyString(), anyInt(), anyString())).thenReturn(new PhotonResponse(
                    List.of(feature("N", 1, "Rynek again", LAT, LON), feature("N", 55, "New place", LAT, LON))));
            modelAnswers(picks("c1", "Only new one."));

            post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                    .andExpect(jsonPath("$.suggestions[*].place.osmId", contains("N55")));
            addStop(crew.owner(), crew.routeId(), place("N55", "New place", LAT, LON));

            get(crew.owner(), "/api/v1/routes/{id}/suggestions", crew.routeId())
                    .andExpect(jsonPath("$.suggestions", hasSize(0)));
        }

        @Test
        void keepsAtMostEightDistinctPicksAndShortensLongReasons() throws Exception {
            Crew crew = crew();
            List<PhotonResponse.Feature> many = new ArrayList<>();
            for (int i = 0; i < 12; i++) {
                many.add(feature("N", 1000 + i, "Place " + i, LAT + i * 0.0001, LON));
            }
            when(photonApi.search(anyString(), anyString(), anyInt(), anyString()))
                    .thenReturn(new PhotonResponse(many));
            String longReason = "r".repeat(250);
            modelAnswers(picks("c1", longReason, "c1", "duplicate", "c99", "unknown", "c2", "b", "c3", "c",
                    "c4", "d", "c5", "e", "c6", "f", "c7", "g", "c8", "h", "c9", "i"));

            String reason = read(post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.suggestions", hasSize(8)))
                    .andExpect(jsonPath("$.suggestions[1].reason").value("b")), "$.suggestions[0].reason");

            assertThat(reason).hasSize(200).endsWith("…").startsWith("rrrr");
        }

        @Test
        void aNewAskReplacesTheEarlierSet() throws Exception {
            Crew crew = crew();
            photonFindsPlaces();
            modelAnswers(picks("c1", "First."));
            post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                    .andExpect(status().isCreated());
            modelAnswers(picks("c2", "Second."));

            post(crew.friend(), "/api/v1/routes/{id}/suggestions", json("note", "again"), crew.routeId())
                    .andExpect(status().isCreated());

            get(crew.owner(), "/api/v1/routes/{id}/suggestions", crew.routeId())
                    .andExpect(jsonPath("$.suggestedBy.id").value(crew.friend().id()))
                    .andExpect(jsonPath("$.suggestions[*].reason", contains("Second.")));
            assertThat(jdbc.queryForObject("select count(*) from route_suggestion_set where route_id = ?",
                    Long.class, crew.routeId())).isEqualTo(1);
        }

        @Test
        void anEmptyRouteNeedsAPointOnTheMap() throws Exception {
            withinOneUtcDay(() -> {
                TestUser owner = register();
                TestUser friend = register();
                befriend(owner, friend);
                long routeId = createRoute(owner, groupChat(owner, "G", friend), "Empty");
                interests(owner, routeId, "CAFES");
                when(photonApi.search(anyString(), anyString(), anyInt(), anyString()))
                        .thenReturn(new PhotonResponse(List.of(feature("N", 9, "Cafe", 10, 20))));
                modelAnswers(picks("c1", "Coffee."));

                post(owner, "/api/v1/routes/{id}/suggestions", json(), routeId)
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.fieldErrors.near")
                                .value("A point on the map is required for a route without stops"));
                post(owner, "/api/v1/routes/{id}/suggestions", json("near", json("latitude", 10, "longitude", 20)),
                        routeId)
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.suggestions[0].place.name").value("Cafe"));
                assertThat(usedToday(owner)).isEqualTo("1");
            });
        }

        @Test
        void searchesBothSidesOfTheAntimeridian() throws Exception {
            TestUser owner = register();
            TestUser friend = register();
            befriend(owner, friend);
            long routeId = createRoute(owner, groupChat(owner, "G", friend), "Fiji");
            interests(owner, routeId, "CAFES");
            when(photonApi.search(anyString(), anyString(), anyInt(), anyString()))
                    .thenReturn(new PhotonResponse(List.of(feature("N", 7, "Edge cafe", -17, 179.999))));
            modelAnswers(picks("c1", "Far away."));

            post(owner, "/api/v1/routes/{id}/suggestions",
                    json("near", json("latitude", -17.0, "longitude", 179.99)), routeId)
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.suggestions", hasSize(1)));

            ArgumentCaptor<String> bbox = ArgumentCaptor.forClass(String.class);
            verify(photonApi, org.mockito.Mockito.times(2)).search(anyString(), bbox.capture(), anyInt(), anyString());
            assertThat(bbox.getAllValues()).extracting(box -> box.split(",")[2]).contains("180.0");
            assertThat(bbox.getAllValues()).extracting(box -> box.split(",")[0]).contains("-180.0");
        }
    }

    @Nested
    class Refusals {

        @Test
        void needsSomeoneToHavePickedInterests() throws Exception {
            TestUser owner = register();
            TestUser friend = register();
            befriend(owner, friend);
            long chatId = groupChat(owner, "G", friend);
            long routeId = createRoute(owner, chatId, "R");
            addStop(owner, routeId, place("A", LAT, LON));
            interests(friend, routeId, "FOOD");
            delete(friend, "/api/v1/chats/{id}/members/me", chatId).andExpect(status().isNoContent());

            post(owner, "/api/v1/routes/{id}/suggestions", json(), routeId)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("NO_ROUTE_INTERESTS"));
            verify(photonApi, never()).search(anyString(), anyString(), anyInt(), anyString());
        }

        @Test
        void noCandidatesIsAConflictThatIsNotCounted() throws Exception {
            Crew crew = crew();
            when(photonApi.search(anyString(), anyString(), anyInt(), anyString()))
                    .thenReturn(new PhotonResponse(List.of(feature("N", 1, "Rynek again", LAT, LON))));

            post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("NO_PLACES_FOUND"));

            assertThat(usedToday(crew.owner())).isNull();
            verify(chatCompletionsApi, never()).complete(any());
        }

        @Test
        void finishedAndFullRoutesCannotGetSuggestions() throws Exception {
            Crew crew = crew();
            addStop(crew.owner(), crew.routeId(), place("B", LAT + 0.01, LON));
            complete(crew.owner(), crew.routeId(), "FRIENDS", crew.owner()).andExpect(status().isOk());

            post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("ROUTE_FINISHED"));

            Crew full = crew();
            for (int i = 0; i < 9; i++) {
                addStop(full.owner(), full.routeId(), place("S" + i, LAT + i * 0.001, LON));
            }
            post(full.owner(), "/api/v1/routes/{id}/suggestions", json(), full.routeId())
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("ROUTE_FULL"));
        }

        @Test
        void outsidersAndReadOnlyMembersCannotAsk() throws Exception {
            Crew crew = crew();
            TestUser outsider = register();
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long direct = directChat(a, b);
            long routeId = createRoute(a, direct, "R");
            addStop(a, routeId, place("A", LAT, LON));
            interests(a, routeId, "FOOD");
            unfriend(a, b);

            post(outsider, "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                    .andExpect(status().isNotFound());
            get(outsider, "/api/v1/routes/{id}/suggestions", crew.routeId())
                    .andExpect(status().isNotFound());
            post(b, "/api/v1/routes/{id}/suggestions", json(), routeId)
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("NOT_FRIENDS"));
        }

        @Test
        void validatesTheRequest() throws Exception {
            Crew crew = crew();

            post(crew.owner(), "/api/v1/routes/{id}/suggestions", json("note", "n".repeat(201)), crew.routeId())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.note").value("Note must be at most 200 characters"));
            post(crew.owner(), "/api/v1/routes/{id}/suggestions", json("near", json("latitude", 91, "longitude", 0)),
                    crew.routeId())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors['near.latitude']").value("Latitude must be between -90 and 90"));
            post(crew.owner(), "/api/v1/routes/{id}/suggestions", json("near", json("latitude", 1)), crew.routeId())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors['near.longitude']").value("Longitude is required"));
        }

        @Test
        void aRouteWithoutSuggestionsIsNotFound() throws Exception {
            Crew crew = crew();

            get(crew.friend(), "/api/v1/routes/{id}/suggestions", crew.routeId())
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("ROUTE_SUGGESTIONS_NOT_FOUND"));
        }
    }

    @Nested
    class Limits {

        @Test
        void eachUserGetsThreeAsksADay() throws Exception {
            withinOneUtcDay(() -> {
                Crew crew = crew();
                photonFindsPlaces();
                modelAnswers(picks("c1", "Again."));
                for (int i = 0; i < 3; i++) {
                    post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                            .andExpect(status().isCreated());
                }

                String retryAfter = post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                        .andExpect(status().isTooManyRequests())
                        .andExpect(jsonPath("$.code").value("SUGGESTION_LIMIT_REACHED"))
                        .andExpect(jsonPath("$.message")
                                .value("You can ask for suggestions 3 times a day. Try again tomorrow"))
                        .andReturn().getResponse().getHeader(HttpHeaders.RETRY_AFTER);

                assertThat(Long.parseLong(retryAfter)).isBetween(1L, 86_400L);
                post(crew.friend(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                        .andExpect(status().isCreated());
                assertThat(redis.getExpire(userCounterKey(crew.owner()))).isBetween(86_000L, 172_800L);
            });
        }

        @Test
        void theDailyTotalForEveryoneIsCappedWithoutUsingTheUsersAllowance() throws Exception {
            withinOneUtcDay(() -> {
                clearInvocations(chatCompletionsApi);
                Crew crew = crew();
                photonFindsPlaces();
                modelAnswers(picks("c1", "x"));
                String globalKey = "ai:suggestions:all:" + LocalDate.now(ZoneOffset.UTC);
                String before = redis.opsForValue().get(globalKey);
                redis.opsForValue().set(globalKey, "1000");
                try {
                    post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                            .andExpect(status().isTooManyRequests())
                            .andExpect(jsonPath("$.message")
                                    .value("Suggestions are used up for today. Try again tomorrow"))
                            .andExpect(header().exists(HttpHeaders.RETRY_AFTER));
                    assertThat(usedToday(crew.owner())).isEqualTo("0");
                    verify(chatCompletionsApi, never()).complete(any());
                } finally {
                    if (before == null) {
                        redis.delete(globalKey);
                    } else {
                        redis.opsForValue().set(globalKey, before);
                    }
                }
            });
        }
    }

    @Nested
    class Failures {

        @Test
        void aFailedModelCallStillUsesOneOfTheDailyAsks() throws Exception {
            withinOneUtcDay(() -> {
                Crew crew = crew();
                photonFindsPlaces();
                modelAnswers("not json");

                post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                        .andExpect(status().isServiceUnavailable());

                assertThat(usedToday(crew.owner())).isEqualTo("1");
            });
        }

        private void expectUnavailable(Crew crew) throws Exception {
            redis.delete(userCounterKey(crew.owner()));
            post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("SUGGESTIONS_UNAVAILABLE"))
                    .andExpect(jsonPath("$.message").value("Suggestions are unavailable right now. Try again later"));
        }

        @Test
        void photonFailingIsUnavailableAndNotCounted() throws Exception {
            Crew crew = crew();
            when(photonApi.search(anyString(), anyString(), anyInt(), anyString()))
                    .thenThrow(new ResourceAccessException("connect timed out"));

            expectUnavailable(crew);

            assertThat(usedToday(crew.owner())).isNull();
        }

        @Test
        void aRateLimitedModelPassesTheWaitOnRoundedUp() throws Exception {
            Crew crew = crew();
            photonFindsPlaces();
            HttpHeaders headers = new HttpHeaders();
            headers.set(HttpHeaders.RETRY_AFTER, "12.3");
            when(chatCompletionsApi.complete(any())).thenThrow(HttpClientErrorException.create(
                    HttpStatus.TOO_MANY_REQUESTS, "Too Many Requests", headers, new byte[0], StandardCharsets.UTF_8));

            expectUnavailable(crew);
            post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                    .andExpect(header().string(HttpHeaders.RETRY_AFTER, "13"));
        }

        @Test
        void modelErrorsAndBadAnswersAreUnavailable() throws Exception {
            Crew crew = crew();
            photonFindsPlaces();

            when(chatCompletionsApi.complete(any())).thenThrow(HttpServerErrorException.create(
                    HttpStatus.BAD_GATEWAY, "Bad Gateway", HttpHeaders.EMPTY, "{\"error\":\"x\"}".getBytes(),
                    StandardCharsets.UTF_8));
            expectUnavailable(crew);
            org.mockito.Mockito.reset(chatCompletionsApi);

            for (String content : List.of("not json", "{\"suggestions\":[{\"candidateId\":\"c1\"}]}",
                    "{\"suggestions\":[],\"extra\":1}", picks("c77", "unknown id"), picks(), "   ")) {
                modelAnswers(content);
                expectUnavailable(crew);
            }
            modelAnswers(picks("c1", "cut"), "length");
            expectUnavailable(crew);
            when(chatCompletionsApi.complete(any())).thenReturn(new ChatCompletionResponse("m", List.of(), null));
            expectUnavailable(crew);
            when(chatCompletionsApi.complete(any())).thenReturn(null);
            expectUnavailable(crew);

            assertThat(jdbc.queryForObject("select count(*) from route_suggestion_set where route_id = ?",
                    Long.class, crew.routeId())).isZero();
        }
    }

    /**
     * Long Photon names (over 200 characters) and long model reasons (over 200) are
     * cut by UTF-16 units. A cut that
     * falls inside an emoji keeps only half of it, which reaches the client as a
     * lone surrogate and PostgreSQL as "?". Fails today: SCRUM-177.
     */
    @Nested
    class Truncation {

        private static final String EMOJI = new String(Character.toChars(0x1F600));

        private static void assertWholeCharacters(String returned, String stored) {
            SoftAssertions softly = new SoftAssertions();
            for (Map.Entry<String, String> entry : Map.of("response", returned, "database", stored).entrySet()) {
                String text = entry.getValue();
                softly.assertThat(text.codePoints().filter(cp -> cp >= 0xD800 && cp <= 0xDFFF).count())
                        .as(entry.getKey() + " has no half characters, ends with %s",
                                text.codePoints().skip(Math.max(0, text.codePointCount(0, text.length()) - 3))
                                        .mapToObj(cp -> String.format("U+%04X", cp)).toList())
                        .isZero();
                softly.assertThat(text).as(entry.getKey() + " has no replacement characters")
                        .doesNotContain("?", "\uFFFD");
            }
            softly.assertAll();
        }

        @Test
        void cuttingALongPlaceNameKeepsWholeCharacters() throws Exception {
            Crew crew = crew();
            String longName = "a".repeat(199) + EMOJI + "tail";
            when(photonApi.search(anyString(), anyString(), anyInt(), anyString()))
                    .thenReturn(new PhotonResponse(List.of(feature("N", 77, longName, LAT, LON))));
            modelAnswers(picks("c1", "Long name."));

            String returned = read(post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.suggestions[0].place.name", startsWith("aaaa"))),
                    "$.suggestions[0].place.name");
            String stored = jdbc.queryForObject(
                    "select place_name from route_suggestion where place_osm_id = 'N77' order by id desc limit 1",
                    String.class);

            assertWholeCharacters(returned, stored);
        }

        @Test
        void shorteningALongReasonKeepsWholeCharacters() throws Exception {
            Crew crew = crew();
            photonFindsPlaces();
            modelAnswers(picks("c1", "r".repeat(198) + EMOJI + "rest of the reason"));

            String returned = read(post(crew.owner(), "/api/v1/routes/{id}/suggestions", json(), crew.routeId())
                    .andExpect(status().isCreated()), "$.suggestions[0].reason");
            String stored = jdbc.queryForObject("""
                    select s.reason from route_suggestion s join route_suggestion_set rs on rs.id = s.set_id
                    where rs.route_id = ?""", String.class, crew.routeId());

            assertThat(returned).endsWith("…");
            assertWholeCharacters(returned, stored);
        }
    }
}
