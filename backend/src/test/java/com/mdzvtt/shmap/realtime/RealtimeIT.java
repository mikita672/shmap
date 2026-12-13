package com.mdzvtt.shmap.realtime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;

import com.jayway.jsonpath.JsonPath;
import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class RealtimeIT extends IntegrationTest {

    private static final Duration WAIT = Duration.ofSeconds(10);

    @Autowired
    RedisMessageListenerContainer listenerContainer;

    @Autowired
    RedisEventBus bus;

    private final List<SseClient> clients = new ArrayList<>();

    record Event(String name, String data) {
    }

    /** A minimal SSE reader over a real HTTP connection. */
    static final class SseClient {
        final int status;
        final BlockingQueue<String> lines = new LinkedBlockingQueue<>();
        final CompletableFuture<Void> ended = new CompletableFuture<>();
        private final Stream<String> body;

        SseClient(HttpResponse<Stream<String>> response) {
            this.status = response.statusCode();
            this.body = response.body();
            Thread.ofVirtual().start(() -> {
                try {
                    body.forEach(lines::add);
                } catch (RuntimeException ignored) {
                    // the connection was closed
                } finally {
                    ended.complete(null);
                }
            });
        }

        Event next() throws InterruptedException {
            String name = null;
            StringBuilder data = new StringBuilder();
            long deadline = System.nanoTime() + WAIT.toNanos();
            while (System.nanoTime() < deadline) {
                String line = lines.poll(100, TimeUnit.MILLISECONDS);
                if (line == null) {
                    continue;
                }
                if (line.startsWith(":")) {
                    continue;
                }
                if (line.isEmpty()) {
                    if (name != null || !data.isEmpty()) {
                        return new Event(name, data.toString());
                    }
                    continue;
                }
                if (line.startsWith("event:")) {
                    name = line.substring("event:".length()).strip();
                } else if (line.startsWith("data:")) {
                    data.append(line.substring("data:".length()));
                }
            }
            throw new AssertionError("No event within " + WAIT);
        }

        Event next(String name) throws InterruptedException {
            Event event = next();
            while (!name.equals(event.name())) {
                event = next();
            }
            return event;
        }

        void close() {
            body.close();
        }
    }

    private SseClient open(String accessToken) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/events"))
                .header("Authorization", "Bearer " + accessToken)
                .header("Accept", "text/event-stream")
                .GET()
                .build();
        SseClient client = new SseClient(HttpClient.newHttpClient().send(request,
                HttpResponse.BodyHandlers.ofLines()));
        clients.add(client);
        return client;
    }

    private SseClient openReady(TestUser user) throws Exception {
        SseClient client = open(user.accessToken());
        assertThat(client.status).isEqualTo(200);
        assertThat(client.next()).isEqualTo(new Event("ready", "{}"));
        return client;
    }

    @BeforeEach
    void waitForTheRedisSubscription() throws Exception {
        await().atMost(Duration.ofSeconds(20)).until(listenerContainer::isRunning);
        TestUser probe = register();
        await().atMost(Duration.ofSeconds(45)).untilAsserted(() -> {
            SseClient client = openReady(probe);
            bus.publish("probe", Set.of(probe.id()), Map.of("ok", true));
            assertThat(client.next("probe").data()).isEqualTo("{\"ok\":true}");
        });
    }

    @AfterEach
    void closeClients() {
        clients.forEach(SseClient::close);
    }

    @Test
    void needsAValidToken() throws Exception {
        get(null, "/api/v1/events").andExpect(status().isUnauthorized());
        assertThat(open("not-a-jwt").status).isEqualTo(401);
    }

    @Test
    void deliversNewMessagesToEveryMemberIncludingTheSender() throws Exception {
        TestUser a = register();
        TestUser b = register();
        befriend(a, b);
        long chatId = directChat(a, b);
        SseClient aStream = openReady(a);
        SseClient bStream = openReady(b);

        long messageId = sendText(a, chatId, "live!");

        Event received = bStream.next("chat.message");
        assertThat((Number) JsonPath.read(received.data(), "$.chatId")).isEqualTo((int) chatId);
        assertThat((Number) JsonPath.read(received.data(), "$.message.id")).isEqualTo((int) messageId);
        assertThat((String) JsonPath.read(received.data(), "$.message.text")).isEqualTo("live!");
        assertThat(aStream.next("chat.message").data()).isEqualTo(received.data());
    }

    @Test
    void tellsTheReaderAboutTheNewUnreadCounts() throws Exception {
        TestUser a = register();
        TestUser b = register();
        befriend(a, b);
        long chatId = directChat(a, b);
        long first = sendText(b, chatId, "1");
        sendText(b, chatId, "2");
        SseClient aStream = openReady(a);

        put(a, "/api/v1/chats/{id}/read", json("messageId", first), chatId).andExpect(status().isNoContent());

        Event read = aStream.next("chat.read");
        assertThat((Number) JsonPath.read(read.data(), "$.lastReadMessageId")).isEqualTo((int) first);
        assertThat((Number) JsonPath.read(read.data(), "$.unreadCount")).isEqualTo(1);
        assertThat((Number) JsonPath.read(read.data(), "$.totalUnreadCount")).isEqualTo(1);
    }

    @Test
    void announcesRouteChangesAndDeletionsToChatMembers() throws Exception {
        TestUser a = register();
        TestUser b = register();
        befriend(a, b);
        long chatId = groupChat(a, "G", b);
        long routeId = createRoute(a, chatId, "R");
        SseClient bStream = openReady(b);

        addStop(a, routeId, place("A", 1, 1));
        Event changed = bStream.next("route.changed");
        delete(a, "/api/v1/routes/{id}", routeId).andExpect(status().isNoContent());
        Event deleted = bStream.next("route.deleted");

        assertThat(changed.data()).isEqualTo("{\"chatId\":" + chatId + ",\"routeId\":" + routeId + "}");
        assertThat(deleted.data()).isEqualTo(changed.data());
    }

    @Test
    void friendshipChangesRefreshTheDirectChat() throws Exception {
        TestUser a = register();
        TestUser b = register();
        befriend(a, b);
        long chatId = directChat(a, b);
        sendText(a, chatId, "hi");
        SseClient bStream = openReady(b);

        unfriend(a, b);

        assertThat(bStream.next("chat.changed").data()).isEqualTo("{\"chatId\":" + chatId + "}");
    }

    @Test
    void signingOutClosesTheStream() throws Exception {
        TestUser user = register();
        SseClient stream = openReady(user);

        postWithToken(user.accessToken(), "/api/v1/auth/logout").andExpect(status().is2xxSuccessful());

        stream.ended.get(WAIT.toSeconds(), TimeUnit.SECONDS);
    }

    @Test
    void signingInElsewhereClosesOnlyTheOldSession() throws Exception {
        TestUser user = register();
        SseClient oldStream = openReady(user);

        TestUser again = login(user);
        SseClient newStream = openReady(again);

        oldStream.ended.get(WAIT.toSeconds(), TimeUnit.SECONDS);
        Thread.sleep(500);
        assertThat(newStream.ended).isNotDone();
    }

    @Test
    void theSixthStreamOfAUserClosesTheOldest() throws Exception {
        TestUser user = register();
        List<SseClient> streams = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            streams.add(openReady(user));
        }

        streams.getFirst().ended.get(WAIT.toSeconds(), TimeUnit.SECONDS);
        assertThat(streams.subList(1, 6)).allSatisfy(stream -> assertThat(stream.ended).isNotDone());
    }

    @Test
    void doesNotDeliverOtherPeoplesEvents() throws Exception {
        TestUser a = register();
        TestUser b = register();
        TestUser outsider = register();
        befriend(a, b);
        long chatId = directChat(a, b);
        SseClient outsiderStream = openReady(outsider);

        sendText(a, chatId, "private");
        bus.publish("probe", Set.of(outsider.id()), Map.of("last", true));

        assertThat(outsiderStream.next().name()).isEqualTo("probe");
    }
}
