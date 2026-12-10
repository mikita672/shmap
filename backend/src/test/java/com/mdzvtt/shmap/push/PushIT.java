package com.mdzvtt.shmap.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.web.client.ResourceAccessException;

import com.mdzvtt.shmap.push.expo.ExpoPushMessage;
import com.mdzvtt.shmap.push.expo.ExpoPushResponse;
import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class PushIT extends IntegrationTest {

    private String newToken() {
        return "ExponentPushToken[" + unique("t") + "]";
    }

    private String registerToken(TestUser user) throws Exception {
        String token = newToken();
        put(user, "/api/v1/push-tokens", json("token", token)).andExpect(status().isNoContent());
        return token;
    }

    private List<String> tokensOf(TestUser user) {
        return jdbc.queryForList("select token from push_token where user_id = ?", String.class, user.id());
    }

    @SuppressWarnings("unchecked")
    private List<ExpoPushMessage> sentTo(String token) {
        List<ExpoPushMessage> sent = new ArrayList<>();
        Mockito.mockingDetails(expoPushApi).getInvocations().forEach(invocation -> {
            List<ExpoPushMessage> batch = (List<ExpoPushMessage>) invocation.getArgument(0);
            batch.stream().filter(message -> token.equals(message.to())).forEach(sent::add);
        });
        return sent;
    }

    private ExpoPushMessage awaitPush(String token) {
        await().atMost(Duration.ofSeconds(10)).until(() -> !sentTo(token).isEmpty());
        return sentTo(token).getFirst();
    }

    /**
     * Pushes of one kind only. befriend() starts friend pushes that run
     * asynchronously after the commit, so one
     * may still reach a token registered after it; tests about chat pushes match on
     * data.type to ignore them.
     */
    private List<ExpoPushMessage> sentTo(String token, String type) {
        return sentTo(token).stream().filter(message -> type.equals(message.data().get("type"))).toList();
    }

    private ExpoPushMessage awaitPush(String token, String type) {
        await().atMost(Duration.ofSeconds(10)).until(() -> !sentTo(token, type).isEmpty());
        return sentTo(token, type).getFirst();
    }

    private void expoAccepts() {
        when(expoPushApi.send(anyList())).thenAnswer(invocation -> {
            List<?> batch = invocation.getArgument(0);
            return new ExpoPushResponse(batch.stream()
                    .map(message -> new ExpoPushResponse.Ticket("ok", "id", null, null))
                    .toList(), null);
        });
    }

    @Nested
    class Tokens {

        @Test
        void registersOneTokenPerUserAndMovesATokenToItsNewOwner() throws Exception {
            TestUser first = register();
            TestUser second = register();
            String oldPhone = registerToken(first);
            String newPhone = registerToken(first);
            assertThat(tokensOf(first)).containsExactly(newPhone);
            assertThat(tokensOf(first)).doesNotContain(oldPhone);

            put(second, "/api/v1/push-tokens", json("token", newPhone)).andExpect(status().isNoContent());

            assertThat(tokensOf(first)).isEmpty();
            assertThat(tokensOf(second)).containsExactly(newPhone);
        }

        @Test
        void registeringTheSameTokenAgainKeepsOneRow() throws Exception {
            TestUser user = register();
            String token = registerToken(user);

            put(user, "/api/v1/push-tokens", json("token", "  " + token + "  ")).andExpect(status().isNoContent());

            assertThat(tokensOf(user)).containsExactly(token);
        }

        @Test
        void acceptsOnlyExpoTokens() throws Exception {
            TestUser user = register();

            put(user, "/api/v1/push-tokens", json("token", "ExpoPushToken[abc]")).andExpect(status().isNoContent());
            for (String bad : List.of("fcm:abc", "ExpoPushToken[]", "ExpoPushToken[abc", "xExpoPushToken[abc]")) {
                put(user, "/api/v1/push-tokens", json("token", bad))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.fieldErrors.token").value("Push token must be an Expo push token"));
            }
            put(user, "/api/v1/push-tokens", json("token", "  "))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.token").exists());
            put(user, "/api/v1/push-tokens", json("token", "ExpoPushToken[" + "a".repeat(250) + "]"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.token").value("Push token must be at most 255 characters"));
            put(null, "/api/v1/push-tokens", json("token", "ExpoPushToken[abc]")).andExpect(status().isUnauthorized());
        }
    }

    @Nested
    class Notifications {

        @Test
        void aDirectMessageGoesToTheOtherPersonOnly() throws Exception {
            TestUser sender = register("Anna", "Nowak");
            TestUser receiver = register();
            befriend(sender, receiver);
            String senderToken = registerToken(sender);
            String receiverToken = registerToken(receiver);
            expoAccepts();
            long chatId = directChat(sender, receiver);

            long messageId = sendText(sender, chatId, "See you at 6");

            ExpoPushMessage push = awaitPush(receiverToken, "chat.message");
            assertThat(push.title()).isEqualTo("Anna Nowak");
            assertThat(push.body()).isEqualTo("See you at 6");
            assertThat(push.data()).containsEntry("type", "chat.message")
                    .containsEntry("chatId", chatId)
                    .containsEntry("messageId", messageId);
            assertThat(push.channelId()).isEqualTo("messages");
            assertThat(push.threadId()).isEqualTo("chat-" + chatId);
            assertThat(push.sound()).isEqualTo("default");
            assertThat(push.priority()).isEqualTo("high");
            assertThat(sentTo(senderToken, "chat.message")).isEmpty();
        }

        @Test
        void aGroupMessageIsTitledWithTheGroupAndPrefixedWithTheSender() throws Exception {
            TestUser owner = register("Olga", "Owner");
            TestUser member = register();
            befriend(owner, member);
            String token = registerToken(member);
            long chatId = groupChat(owner, "Weekend", member);

            sendText(owner, chatId, "Who's in?");

            await().atMost(Duration.ofSeconds(10))
                    .until(() -> sentTo(token).stream().anyMatch(m -> "Olga: Who's in?".equals(m.body())));
            ExpoPushMessage push = sentTo(token).stream().filter(m -> "Olga: Who's in?".equals(m.body())).findFirst()
                    .orElseThrow();
            assertThat(push.title()).isEqualTo("Weekend");
        }

        @Test
        void beingAddedToAGroupIsAnnounced() throws Exception {
            TestUser owner = register("Olga", "Owner");
            TestUser member = register();
            befriend(owner, member);
            String token = registerToken(member);

            long chatId = groupChat(owner, "Weekend", member);

            ExpoPushMessage push = awaitPush(token, "chat.added");
            assertThat(push.title()).isEqualTo("Weekend");
            assertThat(push.body()).isEqualTo("Olga added you to the group");
            assertThat(push.data()).containsEntry("type", "chat.added").containsEntry("chatId", chatId);
        }

        @Test
        void placesAndLongTextsAreShortenedForTheBody() throws Exception {
            TestUser sender = register();
            TestUser receiver = register();
            befriend(sender, receiver);
            String token = registerToken(receiver);
            long chatId = directChat(sender, receiver);
            String emoji = new String(Character.toChars(0x1F600));

            sendText(sender, chatId, emoji.repeat(200));
            post(sender, "/api/v1/chats/{id}/messages", json("place", place("Wawel", 50.05, 19.93)), chatId)
                    .andExpect(status().isCreated());

            await().atMost(Duration.ofSeconds(10)).until(() -> sentTo(token, "chat.message").size() == 2);
            List<String> bodies = sentTo(token, "chat.message").stream().map(ExpoPushMessage::body).toList();
            assertThat(bodies).contains("📍 Wawel");
            String longBody = bodies.stream().filter(body -> body.endsWith("…")).findFirst().orElseThrow();
            assertThat(longBody.codePointCount(0, longBody.length())).isEqualTo(180);
            assertThat(longBody).isEqualTo(emoji.repeat(179) + "…");
        }

        @Test
        void friendRequestsAndAcceptancesAreAnnounced() throws Exception {
            TestUser requester = register("Rob", "Requester");
            TestUser accepter = register("Ala", "Accepter");
            String requesterToken = registerToken(requester);
            String accepterToken = registerToken(accepter);

            long requestId = sendFriendRequest(requester, accepter);
            ExpoPushMessage request = awaitPush(accepterToken);
            assertThat(request.title()).isEqualTo("New friend request");
            assertThat(request.body()).isEqualTo("Rob Requester wants to be friends");
            assertThat(request.data()).containsEntry("type", "friend.request").containsEntry("requestId", requestId);
            assertThat(request.channelId()).isEqualTo("friends");

            post(accepter, "/api/v1/friend-requests/{id}/accept", null, requestId).andExpect(status().isNoContent());
            ExpoPushMessage accepted = awaitPush(requesterToken);
            assertThat(accepted.title()).isEqualTo("Friend request accepted");
            assertThat(accepted.body()).isEqualTo("Ala Accepter accepted your friend request");
            assertThat(accepted.data()).containsAllEntriesOf(Map.of("type", "friend.accepted",
                    "userId", accepter.id(), "username", accepter.username()));
        }

        @Test
        void aRequestBackTellsOnlyTheFirstRequester() throws Exception {
            TestUser first = register();
            TestUser second = register();
            String firstToken = registerToken(first);
            String secondToken = registerToken(second);
            sendFriendRequest(first, second);
            awaitPush(secondToken);

            post(second, "/api/v1/friend-requests", json("receiverId", first.id())).andExpect(status().isOk());

            assertThat(awaitPush(firstToken).title()).isEqualTo("Friend request accepted");
            Thread.sleep(500);
            assertThat(sentTo(secondToken)).hasSize(1);
        }
    }

    @Nested
    class DeliveryResults {

        @Test
        void tokensOfUninstalledAppsAreRemoved() throws Exception {
            TestUser sender = register();
            TestUser receiver = register();
            befriend(sender, receiver);
            String token = registerToken(receiver);
            when(expoPushApi.send(anyList())).thenAnswer(invocation -> {
                // Only the chat push reports the phone as gone, so a late friend push can't
                // remove the token.
                List<ExpoPushMessage> batch = invocation.getArgument(0);
                return new ExpoPushResponse(batch.stream()
                        .map(message -> "chat.message".equals(message.data().get("type"))
                                ? new ExpoPushResponse.Ticket("error", null, "not registered",
                                        new ExpoPushResponse.Details("DeviceNotRegistered"))
                                : new ExpoPushResponse.Ticket("ok", "id", null, null))
                        .toList(), null);
            });

            sendText(sender, directChat(sender, receiver), "hello?");

            await().atMost(Duration.ofSeconds(10)).until(() -> tokensOf(receiver).isEmpty());
        }

        @Test
        void otherFailuresKeepTheToken() throws Exception {
            TestUser sender = register();
            TestUser receiver = register();
            befriend(sender, receiver);
            String token = registerToken(receiver);
            when(expoPushApi.send(anyList())).thenThrow(new ResourceAccessException("Expo is down"));
            long chatId = directChat(sender, receiver);

            sendText(sender, chatId, "one");
            awaitPush(token, "chat.message");
            Mockito.doAnswer(invocation -> new ExpoPushResponse(List.of(new ExpoPushResponse.Ticket("error", null,
                    "too big", new ExpoPushResponse.Details("MessageTooBig"))), null)).when(expoPushApi)
                    .send(anyList());
            sendText(sender, chatId, "two");

            await().atMost(Duration.ofSeconds(10)).until(() -> sentTo(token, "chat.message").size() >= 2);
            Thread.sleep(300);
            assertThat(tokensOf(receiver)).containsExactly(token);
        }
    }
}
