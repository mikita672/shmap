package com.mdzvtt.shmap.support;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import com.jayway.jsonpath.JsonPath;
import com.mdzvtt.shmap.ai.ChatCompletionsApi;
import com.mdzvtt.shmap.auth.passwordreset.OtpEmailSender;
import com.mdzvtt.shmap.directions.openrouteservice.OpenRouteServiceApi;
import com.mdzvtt.shmap.directions.openrouteservice.OrsDirectionsResponse;
import com.mdzvtt.shmap.place.photon.PhotonApi;
import com.mdzvtt.shmap.push.expo.ExpoPushApi;

import software.amazon.awssdk.services.s3.S3Client;
import tools.jackson.databind.json.JsonMapper;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

/**
 * Base class of the integration tests: the whole application on a random port
 * with real PostgreSQL and Redis
 * (Testcontainers). Every outside service (AI, Photon, openrouteservice, Expo,
 * S3, Resend, Google) is replaced, so
 * the tests never reach the internet. All subclasses share one cached context,
 * so no subclass may add its own
 * bean overrides or properties.
 *
 * <p>
 * Tests don't clean the database. Each test creates its own users with unique
 * names and only looks at data
 * those users can reach, so tests stay independent and can run in any order.
 */
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@Import({ TestcontainersConfiguration.class, TestBeans.class })
public abstract class IntegrationTest {
    public static final String PASSWORD = "Secret-pass-1";

    private static final String RUN = Long.toString(System.currentTimeMillis() % 1_000_000L, 36);
    private static final AtomicInteger SEQUENCE = new AtomicInteger();

    @MockitoBean
    protected ChatCompletionsApi chatCompletionsApi;
    @MockitoBean
    protected PhotonApi photonApi;
    @MockitoBean
    protected OpenRouteServiceApi openRouteServiceApi;
    @MockitoBean
    protected ExpoPushApi expoPushApi;
    @MockitoBean
    protected S3Client s3Client;
    @MockitoBean
    protected OtpEmailSender otpEmailSender;

    @Autowired
    protected MockMvc mvc;
    @Autowired
    protected JsonMapper jsonMapper;
    @Autowired
    protected JdbcTemplate jdbc;
    @Autowired
    protected StringRedisTemplate redis;
    @Autowired
    protected FakeGoogleIdTokens googleIdTokens;
    @LocalServerPort
    protected int port;

    /**
     * A name no other test uses, such as {@code u4k2j17}: lowercase letters and
     * digits only.
     */
    protected static String unique(String prefix) {
        return prefix + RUN + SEQUENCE.incrementAndGet();
    }

    /**
     * A made-up client IP, so per-IP rate limits of one test don't affect another.
     */
    protected static String uniqueIp() {
        int n = SEQUENCE.incrementAndGet();
        return "10." + ((n >> 16) & 0xff) + "." + ((n >> 8) & 0xff) + "." + (n & 0xff);
    }

    // ---------------------------------------------------------------- HTTP

    protected ResultActions get(TestUser as, String uri, Object... vars) throws Exception {
        return perform(MockMvcRequestBuilders.get(uri, vars), as, null);
    }

    protected ResultActions post(TestUser as, String uri, Object body, Object... vars) throws Exception {
        return perform(MockMvcRequestBuilders.post(uri, vars), as, body);
    }

    protected ResultActions put(TestUser as, String uri, Object body, Object... vars) throws Exception {
        return perform(MockMvcRequestBuilders.put(uri, vars), as, body);
    }

    protected ResultActions patch(TestUser as, String uri, Object body, Object... vars) throws Exception {
        return perform(MockMvcRequestBuilders.patch(uri, vars), as, body);
    }

    protected ResultActions delete(TestUser as, String uri, Object... vars) throws Exception {
        return perform(MockMvcRequestBuilders.delete(uri, vars), as, null);
    }

    /**
     * Sends the request with the user's access token (none when {@code as} is null)
     * and a JSON body.
     */
    protected ResultActions perform(MockHttpServletRequestBuilder request, TestUser as, Object body)
            throws Exception {
        if (as != null) {
            request.header(HttpHeaders.AUTHORIZATION, "Bearer " + as.accessToken());
        }
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON)
                    .content(body instanceof String raw ? raw : jsonMapper.writeValueAsString(body));
        }
        return mvc.perform(request);
    }

    protected ResultActions getWithToken(String token, String uri, Object... vars) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.get(uri, vars).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    protected ResultActions postWithToken(String token, String uri, Object... vars) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.post(uri, vars).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    protected static <T> T read(ResultActions result, String jsonPath) throws Exception {
        return JsonPath.read(result.andReturn().getResponse().getContentAsString(), jsonPath);
    }

    protected static long readLong(ResultActions result, String jsonPath) throws Exception {
        Number number = read(result, jsonPath);
        return number.longValue();
    }

    protected static String body(ResultActions result) throws Exception {
        return result.andReturn().getResponse().getContentAsString();
    }

    /**
     * Builds a JSON object from alternating keys and values; unlike Map.of it keeps
     * nulls.
     */
    protected static Map<String, Object> json(Object... keysAndValues) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < keysAndValues.length; i += 2) {
            map.put((String) keysAndValues[i], keysAndValues[i + 1]);
        }
        return map;
    }

    // ---------------------------------------------------------------- users

    protected TestUser register() throws Exception {
        return register("Test", "User");
    }

    protected TestUser register(String firstName, String lastName) throws Exception {
        return register(unique("u"), firstName, lastName);
    }

    protected TestUser register(String username, String firstName, String lastName) throws Exception {
        String email = username + "@test.shmap";
        ResultActions result = post(null, "/api/v1/auth/register", json(
                "firstname", firstName,
                "lastname", lastName,
                "username", username,
                "email", email,
                "password", PASSWORD))
                .andExpect(status().isOk());
        String accessToken = read(result, "$.access_token");
        String refreshToken = read(result, "$.refresh_token");
        TestUser user = new TestUser(null, username, email, PASSWORD, firstName, lastName, accessToken, refreshToken);
        Integer id = read(get(user, "/api/v1/users/me").andExpect(status().isOk()), "$.id");
        return new TestUser(id, username, email, PASSWORD, firstName, lastName, accessToken, refreshToken);
    }

    /** Logs in again; note that this revokes the user's earlier tokens. */
    protected TestUser login(TestUser user) throws Exception {
        ResultActions result = post(null, "/api/v1/auth/authenticate",
                json("email", user.email(), "password", user.password()))
                .andExpect(status().isOk());
        return user.withTokens(read(result, "$.access_token"), read(result, "$.refresh_token"));
    }

    protected void makePrivate(TestUser user) throws Exception {
        patch(user, "/api/v1/users/me", json("privateAccount", true)).andExpect(status().isOk());
    }

    protected void hideFriendsList(TestUser user) throws Exception {
        patch(user, "/api/v1/users/me", json("friendsListHidden", true)).andExpect(status().isOk());
    }

    // ---------------------------------------------------------------- friends and
    // blocks

    protected long sendFriendRequest(TestUser from, TestUser to) throws Exception {
        return readLong(post(from, "/api/v1/friend-requests", json("receiverId", to.id()))
                .andExpect(status().isCreated()), "$.requestId");
    }

    protected void befriend(TestUser a, TestUser b) throws Exception {
        long requestId = sendFriendRequest(a, b);
        post(b, "/api/v1/friend-requests/{id}/accept", null, requestId).andExpect(status().isNoContent());
    }

    protected void unfriend(TestUser a, TestUser b) throws Exception {
        delete(a, "/api/v1/friends/{id}", b.id()).andExpect(status().isNoContent());
    }

    protected void block(TestUser blocker, TestUser blocked) throws Exception {
        put(blocker, "/api/v1/blocks/{id}", null, blocked.id()).andExpect(status().isNoContent());
    }

    // ---------------------------------------------------------------- chats

    protected long directChat(TestUser a, TestUser b) throws Exception {
        return readLong(put(a, "/api/v1/chats/direct/{id}", null, b.id()).andExpect(status().isOk()), "$.id");
    }

    protected long groupChat(TestUser owner, String name, TestUser... members) throws Exception {
        List<Integer> ids = Arrays.stream(members).map(TestUser::id).toList();
        return readLong(post(owner, "/api/v1/chats/groups", json("name", name, "memberIds", ids))
                .andExpect(status().isCreated()), "$.id");
    }

    protected long sendText(TestUser sender, long chatId, String text) throws Exception {
        return readLong(post(sender, "/api/v1/chats/{id}/messages", json("text", text), chatId)
                .andExpect(status().isCreated()), "$.id");
    }

    // ---------------------------------------------------------------- routes

    protected static Map<String, Object> place(String name, double latitude, double longitude) {
        return json("name", name, "latitude", latitude, "longitude", longitude);
    }

    protected static Map<String, Object> place(String osmId, String name, double latitude, double longitude) {
        return json("osmId", osmId, "name", name, "latitude", latitude, "longitude", longitude);
    }

    protected long createRoute(TestUser user, long chatId, String name) throws Exception {
        return readLong(post(user, "/api/v1/chats/{id}/routes", json("name", name), chatId)
                .andExpect(status().isCreated()), "$.id");
    }

    /** Adds a stop and returns its id. */
    protected long addStop(TestUser user, long routeId, Map<String, Object> place) throws Exception {
        ResultActions result = post(user, "/api/v1/routes/{id}/stops", json("place", place), routeId)
                .andExpect(status().isCreated());
        List<Number> ids = read(result, "$.stops[*].id");
        return ids.getLast().longValue();
    }

    protected ResultActions complete(TestUser user, long routeId, String visibility, TestUser... participants)
            throws Exception {
        List<Integer> ids = new ArrayList<>(Arrays.stream(participants).map(TestUser::id).toList());
        return put(user, "/api/v1/routes/{id}/completion", json(
                "finishedOn", LocalDate.now().minusDays(1).toString(),
                "participantIds", ids,
                "visibility", visibility), routeId);
    }

    /**
     * A finished route in a new group of {@code owner} and {@code members} (all
     * must be friends of the owner), with
     * two stops; every member took part.
     */
    protected long finishedRoute(TestUser owner, String visibility, TestUser... members) throws Exception {
        long chatId = groupChat(owner, unique("g"), members);
        long routeId = createRoute(owner, chatId, unique("r"));
        addStop(owner, routeId, place("Start", 52.2297, 21.0122));
        addStop(owner, routeId, place("End", 52.2400, 21.0200));
        TestUser[] participants = new TestUser[members.length + 1];
        participants[0] = owner;
        System.arraycopy(members, 0, participants, 1, members.length);
        complete(owner, routeId, visibility, participants).andExpect(status().isOk());
        return routeId;
    }

    /** Makes openrouteservice answer every directions call with this route. */
    protected void routingFinds(double distanceMeters, double durationSeconds) {
        when(openRouteServiceApi.directions(anyString(), any())).thenReturn(new OrsDirectionsResponse(List.of(
                new OrsDirectionsResponse.Route(new OrsDirectionsResponse.Summary(distanceMeters, durationSeconds),
                        "encoded-polyline"))));
    }
}
