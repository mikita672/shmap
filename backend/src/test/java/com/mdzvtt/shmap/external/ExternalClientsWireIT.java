package com.mdzvtt.shmap.external;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.jayway.jsonpath.JsonPath;
import com.mdzvtt.shmap.ai.AiUnavailableException;
import com.mdzvtt.shmap.ai.StructuredChat;
import com.mdzvtt.shmap.ai.StructuredReply;
import com.mdzvtt.shmap.directions.RoutingRequest;
import com.mdzvtt.shmap.directions.RoutingResult;
import com.mdzvtt.shmap.directions.TravelMode;
import com.mdzvtt.shmap.directions.Waypoint;
import com.mdzvtt.shmap.directions.openrouteservice.OpenRouteServiceEngine;
import com.mdzvtt.shmap.place.photon.PhotonApi;
import com.mdzvtt.shmap.place.photon.PhotonResponse;
import com.mdzvtt.shmap.push.PushMessage;
import com.mdzvtt.shmap.push.PushResult;
import com.mdzvtt.shmap.push.expo.ExpoPushSender;
import com.mdzvtt.shmap.support.TestBeans;
import com.mdzvtt.shmap.support.TestcontainersConfiguration;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.json.JsonMapper;

/**
 * Talks to a local HTTP server instead of openrouteservice, Photon, Expo and
 * the AI provider, so the real HTTP
 * clients (base URLs, headers, JSON names, error handling) are exercised end to
 * end.
 */
@ActiveProfiles("test")
@SpringBootTest
@Import({ TestcontainersConfiguration.class, TestBeans.class })
class ExternalClientsWireIT {

    record Recorded(String method, String path, String query, Map<String, List<String>> headers, String body) {
        String header(String name) {
            return headers.entrySet().stream()
                    .filter(entry -> entry.getKey().equalsIgnoreCase(name))
                    .map(entry -> entry.getValue().getFirst())
                    .findFirst()
                    .orElse(null);
        }
    }

    record Reply(int status, Map<String, String> headers, String body) {
    }

    static final HttpServer SERVER;
    static final List<Recorded> REQUESTS = new CopyOnWriteArrayList<>();
    static final Map<String, List<Reply>> REPLIES = new ConcurrentHashMap<>();

    static {
        try {
            SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        SERVER.createContext("/", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            String path = exchange.getRequestURI().getPath();
            REQUESTS.add(new Recorded(exchange.getRequestMethod(), path, exchange.getRequestURI().getRawQuery(),
                    Map.copyOf(exchange.getRequestHeaders()), body));
            List<Reply> queue = REPLIES.getOrDefault(path, new ArrayList<>());
            Reply reply = queue.size() > 1 ? queue.removeFirst() : queue.isEmpty() ? null : queue.getFirst();
            if (reply == null) {
                reply = new Reply(500, Map.of(), "{\"error\":\"no stub\"}");
            }
            reply.headers().forEach((name, value) -> exchange.getResponseHeaders().add(name, value));
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            byte[] bytes = reply.body().getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(reply.status(), bytes.length == 0 ? -1 : bytes.length);
            if (bytes.length > 0) {
                exchange.getResponseBody().write(bytes);
            }
            exchange.close();
        });
        SERVER.start();
    }

    @DynamicPropertySource
    static void pointClientsAtTheStub(DynamicPropertyRegistry registry) {
        String base = "http://127.0.0.1:" + SERVER.getAddress().getPort();
        registry.add("spring.http.serviceclient.openrouteservice.base-url", () -> base + "/ors");
        registry.add("spring.http.serviceclient.photon.base-url", () -> base + "/photon");
        registry.add("spring.http.serviceclient.expo.base-url", () -> base + "/expo");
        registry.add("ai.base-url", () -> base + "/ai/v1");
        registry.add("push.expo.access-token", () -> "");
        registry.add("ai.reasoning-effort", () -> "");
    }

    @AfterAll
    static void stopServer() {
        SERVER.stop(0);
    }

    @Autowired
    OpenRouteServiceEngine routing;

    @Autowired
    PhotonApi photon;

    @Autowired
    ExpoPushSender expo;

    @Autowired
    StructuredChat chat;

    @Autowired
    JsonMapper jsonMapper;

    @BeforeEach
    void reset() {
        REQUESTS.clear();
        REPLIES.clear();
    }

    private static void stub(String path, int status, String body) {
        stub(path, status, Map.of(), body);
    }

    private static void stub(String path, int status, Map<String, String> headers, String body) {
        REPLIES.computeIfAbsent(path, key -> new CopyOnWriteArrayList<>()).add(new Reply(status, headers, body));
    }

    private static Recorded only() {
        assertThat(REQUESTS).hasSize(1);
        return REQUESTS.getFirst();
    }

    private static final RoutingRequest TWO_STOPS = new RoutingRequest(TravelMode.WALKING,
            List.of(new Waypoint(52.23, 21.01), new Waypoint(52.25, 21.05)));

    @Test
    void routingSendsTheKeyAndLongitudeFirstCoordinates() {
        stub("/ors/v2/directions/foot-walking", 200,
                "{\"routes\":[{\"summary\":{\"distance\":1234.5,\"duration\":99.4},\"geometry\":\"_p~iF~ps|U\"}]}");

        RoutingResult result = routing.route(TWO_STOPS);

        assertThat(result).isEqualTo(new RoutingResult.Found("_p~iF~ps|U", 1235, 99));
        Recorded request = only();
        assertThat(request.method()).isEqualTo("POST");
        assertThat(request.header("Authorization")).isEqualTo("test-ors-key");
        assertThat(request.header("Content-Type")).startsWith("application/json");
        assertThat(JsonPath.<List<List<Double>>>read(request.body(), "$.coordinates"))
                .containsExactly(List.of(21.01, 52.23), List.of(21.05, 52.25));
        assertThat(JsonPath.<Boolean>read(request.body(), "$.instructions")).isFalse();
        assertThat(JsonPath.<List<Integer>>read(request.body(), "$.radiuses")).containsExactly(-1);
    }

    @Test
    void drivingUsesTheCarProfile() {
        stub("/ors/v2/directions/driving-car", 200, "{\"routes\":[{\"summary\":{},\"geometry\":\"x\"}]}");

        RoutingResult result = routing.route(new RoutingRequest(TravelMode.DRIVING, TWO_STOPS.waypoints()));

        assertThat(result).isEqualTo(new RoutingResult.Found("x", 0, 0));
    }

    @Test
    void routingTellsNoRouteFromAnOutage() {
        stub("/ors/v2/directions/foot-walking", 404,
                "{\"error\":{\"code\":2010,\"message\":\"Could not find routable point within a radius\"}}");
        assertThat(routing.route(TWO_STOPS)).isEqualTo(new RoutingResult.NoRoute());

        reset();
        stub("/ors/v2/directions/foot-walking", 400, "{\"error\":{\"code\":2004,\"message\":\"too far\"}}");
        assertThat(routing.route(TWO_STOPS)).isEqualTo(new RoutingResult.NoRoute());

        reset();
        stub("/ors/v2/directions/foot-walking", 400, "{\"error\":{\"code\":2003,\"message\":\"bad param\"}}");
        assertThat(routing.route(TWO_STOPS)).isEqualTo(new RoutingResult.Unavailable());

        reset();
        stub("/ors/v2/directions/foot-walking", 403, "{\"error\":\"Access to this API has been disallowed\"}");
        assertThat(routing.route(TWO_STOPS)).isEqualTo(new RoutingResult.Unavailable());

        reset();
        stub("/ors/v2/directions/foot-walking", 404, "<html>not json</html>");
        assertThat(routing.route(TWO_STOPS)).isEqualTo(new RoutingResult.Unavailable());

        reset();
        stub("/ors/v2/directions/foot-walking", 502, "");
        assertThat(routing.route(TWO_STOPS)).isEqualTo(new RoutingResult.Unavailable());

        reset();
        stub("/ors/v2/directions/foot-walking", 200, "{\"routes\":[]}");
        assertThat(routing.route(TWO_STOPS)).isEqualTo(new RoutingResult.Unavailable());
    }

    @Test
    void photonGetsTheFiltersAsQueryParametersTheKeyAndAUserAgent() {
        stub("/photon/api", 200, """
                {"type":"FeatureCollection","features":[{"type":"Feature",
                  "geometry":{"type":"Point","coordinates":[19.9366,50.0614]},
                  "properties":{"osm_type":"N","osm_id":123,"osm_key":"amenity","osm_value":"cafe","type":"house",
                    "name":"Café","street":"Rynek","housenumber":"1","postcode":"31-042","locality":"Stare Miasto",
                    "district":"Old Town","city":"Kraków","county":"Kraków","state":"Lesser Poland Voivodeship",
                    "country":"Poland","countrycode":"PL","extent":[19.93,50.07,19.94,50.06]}}]}""");

        PhotonResponse response = photon.search("osm.leisure.park,osm.leisure.garden", "19.9,50.0,20.0,50.1", 20,
                "en");

        PhotonResponse.Properties properties = response.features().getFirst().properties();
        assertThat(properties.osmType()).isEqualTo("N");
        assertThat(properties.osmId()).isEqualTo(123L);
        assertThat(properties.osmKey()).isEqualTo("amenity");
        assertThat(properties.housenumber()).isEqualTo("1");
        assertThat(properties.type()).isEqualTo("house");
        assertThat(properties.postcode()).isEqualTo("31-042");
        assertThat(properties.locality()).isEqualTo("Stare Miasto");
        assertThat(properties.district()).isEqualTo("Old Town");
        assertThat(properties.state()).isEqualTo("Lesser Poland Voivodeship");
        assertThat(properties.country()).isEqualTo("Poland");
        assertThat(response.features().getFirst().geometry().coordinates()).containsExactly(19.9366, 50.0614);
        Recorded request = only();
        assertThat(request.method()).isEqualTo("GET");
        assertThat(request.header("User-Agent")).isEqualTo("shmap-backend");
        assertThat(request.header("X-Api-Key")).isEqualTo("test-chibigeo-key");
        assertThat(request.header("Accept")).contains("application/json");
        assertThat(java.net.URLDecoder.decode(request.query(), StandardCharsets.UTF_8))
                .contains("include=osm.leisure.park,osm.leisure.garden")
                .contains("bbox=19.9,50.0,20.0,50.1")
                .contains("limit=20")
                .contains("lang=en");
    }

    @Test
    void photonSearchesAnEncodedTextNearAPoint() {
        stub("/photon/api", 200,
                """
                        {"features":[{"geometry":{"coordinates":[19.4559,51.7592]},
                          "properties":{"osm_type":"N","osm_id":5,"osm_key":"amenity","osm_value":"cafe","name":"Café & Bar+"}}]}""");

        PhotonResponse response = photon.searchText("Café & Bar+", 51.76, 19.46, 5, "en");

        assertThat(response.features().getFirst().properties().name()).isEqualTo("Café & Bar+");
        Recorded request = only();
        assertThat(request.method()).isEqualTo("GET");
        assertThat(request.path()).isEqualTo("/photon/api");
        assertThat(request.header("X-Api-Key")).isEqualTo("test-chibigeo-key");
        assertThat(queryParams(request)).containsExactlyInAnyOrderEntriesOf(Map.of(
                "q", "Café & Bar+", "lat", "51.76", "lon", "19.46", "limit", "5", "lang", "en"));
    }

    @Test
    void photonTextSearchWithoutAPointSendsNoCoordinates() {
        stub("/photon/api", 200, "{\"features\":[]}");

        photon.searchText("Rynek", null, null, 5, "en");

        assertThat(queryParams(only())).containsOnlyKeys("q", "limit", "lang");
    }

    @Test
    void photonReverseGeocodesAPoint() {
        stub("/photon/reverse", 200, """
                {"features":[{"geometry":{"coordinates":[19.4559,51.7592]},
                  "properties":{"osm_type":"N","osm_id":5,"osm_key":"place","osm_value":"house","type":"house",
                    "street":"Piotrkowska","housenumber":"1","city":"Łódź"}}]}""");

        PhotonResponse response = photon.reverse(51.7592, 19.4559, 1, "en");

        assertThat(response.features().getFirst().properties().street()).isEqualTo("Piotrkowska");
        Recorded request = only();
        assertThat(request.method()).isEqualTo("GET");
        assertThat(request.path()).isEqualTo("/photon/reverse");
        assertThat(request.header("X-Api-Key")).isEqualTo("test-chibigeo-key");
        assertThat(queryParams(request)).containsExactlyInAnyOrderEntriesOf(Map.of(
                "lat", "51.7592", "lon", "19.4559", "limit", "1", "lang", "en"));
    }

    private static Map<String, String> queryParams(Recorded request) {
        Map<String, String> params = new LinkedHashMap<>();
        for (String pair : request.query().split("&")) {
            int equals = pair.indexOf('=');
            params.put(URLDecoder.decode(pair.substring(0, equals), StandardCharsets.UTF_8),
                    URLDecoder.decode(pair.substring(equals + 1), StandardCharsets.UTF_8));
        }
        return params;
    }

    @Test
    void expoGetsOneJsonArrayPerHundredMessagesAndItsTicketsAreRead() {
        List<PushMessage> messages = new ArrayList<>();
        for (int i = 0; i < 101; i++) {
            messages.add(new PushMessage("ExponentPushToken[" + i + "]", "Title", "Body",
                    Map.of("type", "chat.message", "chatId", 5L), "messages", "chat-5"));
        }
        StringBuilder firstBatch = new StringBuilder("{\"data\":[");
        firstBatch
                .append("{\"status\":\"error\",\"message\":\"gone\",\"details\":{\"error\":\"DeviceNotRegistered\"}}");
        for (int i = 1; i < 100; i++) {
            firstBatch.append(",{\"status\":\"ok\",\"id\":\"t").append(i).append("\"}");
        }
        stub("/expo/--/api/v2/push/send", 200, firstBatch.append("]}").toString());
        stub("/expo/--/api/v2/push/send", 200,
                "{\"data\":[{\"status\":\"error\",\"message\":\"x\",\"details\":{\"error\":\"MessageRateExceeded\"}}]}");

        List<PushResult> results = expo.send(messages);

        assertThat(REQUESTS).hasSize(2);
        assertThat(results).hasSize(101);
        assertThat(results.getFirst()).isEqualTo(new PushResult.DeviceNotRegistered("ExponentPushToken[0]"));
        assertThat(results.get(1)).isEqualTo(new PushResult.Sent("ExponentPushToken[1]", "t1"));
        assertThat(results.getLast()).isEqualTo(new PushResult.Failed("ExponentPushToken[100]"));
        Recorded first = REQUESTS.getFirst();
        assertThat(first.header("Authorization")).isNull();
        assertThat(JsonPath.<List<?>>read(first.body(), "$")).hasSize(100);
        assertThat(JsonPath.<String>read(first.body(), "$[0].to")).isEqualTo("ExponentPushToken[0]");
        assertThat(JsonPath.<String>read(first.body(), "$[0].sound")).isEqualTo("default");
        assertThat(JsonPath.<String>read(first.body(), "$[0].priority")).isEqualTo("high");
        assertThat(JsonPath.<String>read(first.body(), "$[0].channelId")).isEqualTo("messages");
        assertThat(JsonPath.<String>read(first.body(), "$[0].threadId")).isEqualTo("chat-5");
        assertThat(JsonPath.<Integer>read(first.body(), "$[0].data.chatId")).isEqualTo(5);
    }

    @Test
    void aRejectedExpoBatchFailsEveryMessage() {
        stub("/expo/--/api/v2/push/send", 400, "{\"errors\":[{\"code\":\"VALIDATION_ERROR\",\"message\":\"bad\"}]}");

        List<PushResult> results = expo.send(List.of(
                new PushMessage("ExpoPushToken[a]", "t", "b", Map.of(), null, null),
                new PushMessage("ExpoPushToken[b]", "t", "b", Map.of(), null, null)));

        assertThat(results).containsExactly(new PushResult.Failed("ExpoPushToken[a]"),
                new PushResult.Failed("ExpoPushToken[b]"));
        assertThat(JsonPath.<Map<String, Object>>read(REQUESTS.getFirst().body(), "$[0]"))
                .doesNotContainKeys("channelId", "threadId");
    }

    @Test
    void theAiProviderGetsAStrictJsonSchemaRequestWithTheKey() throws Exception {
        stub("/ai/v1/chat/completions", 200, """
                {"id":"x","model":"provider-model-1","choices":[{"index":0,
                  "message":{"role":"assistant","content":"{\\"suggestions\\":[]}"},"finish_reason":"stop"}],
                 "usage":{"prompt_tokens":10,"completion_tokens":5,"total_tokens":15}}""");

        StructuredReply reply = chat.complete("system text", "user text", "place_suggestions",
                jsonMapper.readTree("{\"type\":\"object\"}"));

        assertThat(reply).isEqualTo(new StructuredReply("provider-model-1", "{\"suggestions\":[]}"));
        Recorded request = only();
        assertThat(request.header("Authorization")).isEqualTo("Bearer test-ai-key");
        assertThat(JsonPath.<String>read(request.body(), "$.model")).isEqualTo("test-model");
        assertThat(JsonPath.<List<String>>read(request.body(), "$.messages[*].role")).containsExactly("system", "user");
        assertThat(JsonPath.<String>read(request.body(), "$.messages[1].content")).isEqualTo("user text");
        assertThat(JsonPath.<String>read(request.body(), "$.response_format.type")).isEqualTo("json_schema");
        assertThat(JsonPath.<String>read(request.body(), "$.response_format.json_schema.name"))
                .isEqualTo("place_suggestions");
        assertThat(JsonPath.<Boolean>read(request.body(), "$.response_format.json_schema.strict")).isTrue();
        assertThat(JsonPath.<String>read(request.body(), "$.response_format.json_schema.schema.type"))
                .isEqualTo("object");
        assertThat(JsonPath.<Map<String, Object>>read(request.body(), "$"))
                .doesNotContainKeys("reasoning_effort", "temperature");
    }

    @Test
    void aiFailuresBecomeUnavailableWithTheProvidersWait() {
        stub("/ai/v1/chat/completions", 429, Map.of("Retry-After", "7"), "{\"error\":{\"message\":\"slow down\"}}");
        assertThatThrownBy(() -> chat.complete("s", "u", "n", jsonMapper.createObjectNode()))
                .isInstanceOfSatisfying(AiUnavailableException.class,
                        e -> assertThat(e.getRetryAfterSeconds()).isEqualTo(7L));

        reset();
        stub("/ai/v1/chat/completions", 401, "{\"error\":{\"message\":\"bad key\"}}");
        assertThatThrownBy(() -> chat.complete("s", "u", "n", jsonMapper.createObjectNode()))
                .isInstanceOf(AiUnavailableException.class);

        reset();
        stub("/ai/v1/chat/completions", 200, "{\"model\":\"m\",\"choices\":[{\"message\":{\"content\":\"{}\"},"
                + "\"finish_reason\":\"length\"}]}");
        assertThatThrownBy(() -> chat.complete("s", "u", "n", jsonMapper.createObjectNode()))
                .isInstanceOf(AiUnavailableException.class);

        reset();
        stub("/ai/v1/chat/completions", 200, "this is not json");
        assertThatThrownBy(() -> chat.complete("s", "u", "n", jsonMapper.createObjectNode()))
                .isInstanceOf(AiUnavailableException.class);
    }
}
