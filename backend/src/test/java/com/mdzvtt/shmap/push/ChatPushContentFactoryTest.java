package com.mdzvtt.shmap.push;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.mdzvtt.shmap.chat.Chat;
import com.mdzvtt.shmap.chat.ChatMessageType;
import com.mdzvtt.shmap.chat.dto.ChatMessageResponse;
import com.mdzvtt.shmap.chat.dto.MessageRouteResponse;
import com.mdzvtt.shmap.place.dto.PlaceResponse;
import com.mdzvtt.shmap.user.User;
import com.mdzvtt.shmap.user.dto.UserSummaryResponse;

class ChatPushContentFactoryTest {

    private static final UserSummaryResponse ANNA = new UserSummaryResponse(1, "anna", "Anna", "Nowak", null, false);
    private static final UserSummaryResponse NAMELESS = new UserSummaryResponse(2, "ghost", " ", null, null, false);

    private static Chat direct() {
        Chat chat = Chat.direct(User.builder().id(1).build(), User.builder().id(2).build());
        ReflectionTestUtils.setField(chat, "id", 7L);
        return chat;
    }

    private static Chat group() {
        Chat chat = Chat.group("Trip");
        ReflectionTestUtils.setField(chat, "id", 8L);
        return chat;
    }

    private static ChatMessageResponse text(UserSummaryResponse sender, String text) {
        return new ChatMessageResponse(11L, sender, ChatMessageType.TEXT, text, null, null, Instant.now(), null);
    }

    @Test
    void aDirectMessageShowsTheSenderAndTheText() {
        PushContent content = ChatPushContentFactory.forMessage(direct(), text(ANNA, "Hi"));

        assertThat(content.title()).isEqualTo("Anna Nowak");
        assertThat(content.body()).isEqualTo("Hi");
        assertThat(content.data()).containsEntry("type", "chat.message").containsEntry("chatId", 7L)
                .containsEntry("messageId", 11L);
        assertThat(content.channelId()).isEqualTo("messages");
        assertThat(content.threadId()).isEqualTo("chat-7");
    }

    @Test
    void aGroupMessageShowsTheGroupAndTheSendersFirstName() {
        PushContent content = ChatPushContentFactory.forMessage(group(), text(ANNA, "Hi all"));

        assertThat(content.title()).isEqualTo("Trip");
        assertThat(content.body()).isEqualTo("Anna: Hi all");
        assertThat(content.threadId()).isEqualTo("chat-8");
    }

    @Test
    void fallsBackToTheUsernameWithoutAName() {
        assertThat(ChatPushContentFactory.forMessage(direct(), text(NAMELESS, "x")).title()).isEqualTo("@ghost");
        assertThat(ChatPushContentFactory.forMessage(group(), text(NAMELESS, "x")).body()).isEqualTo("@ghost: x");
    }

    @Test
    void describesPlacesAndRoutes() {
        PlaceResponse wawel = new PlaceResponse(null, "Wawel", null, null, null, 50.0, 19.9);
        ChatMessageResponse place = new ChatMessageResponse(1L, ANNA, ChatMessageType.PLACE, null, wawel, null,
                Instant.now(), null);
        ChatMessageResponse route = new ChatMessageResponse(2L, ANNA, ChatMessageType.ROUTE, null, null,
                new MessageRouteResponse(3L, "Old town"), Instant.now(), null);
        ChatMessageResponse routeWithText = new ChatMessageResponse(3L, ANNA, ChatMessageType.ROUTE, "Join!", null,
                new MessageRouteResponse(3L, "Old town"), Instant.now(), null);

        assertThat(ChatPushContentFactory.forMessage(direct(), place).body()).isEqualTo("📍 Wawel");
        assertThat(ChatPushContentFactory.forMessage(direct(), route).body()).isEqualTo("🗺️ Old town");
        assertThat(ChatPushContentFactory.forMessage(direct(), routeWithText).body()).isEqualTo("Join!");
    }

    @Test
    void cutsLongBodiesTo180CharactersWithoutSplittingEmoji() {
        String emoji = new String(Character.toChars(0x1F30D));

        String body = ChatPushContentFactory.forMessage(direct(), text(ANNA, emoji.repeat(181))).body();
        String exact = ChatPushContentFactory.forMessage(direct(), text(ANNA, "a".repeat(180))).body();

        assertThat(body).isEqualTo(emoji.repeat(179) + "…");
        assertThat(exact).isEqualTo("a".repeat(180));
    }

    @Test
    void announcesBeingAddedToAGroup() {
        PushContent content = ChatPushContentFactory.forAddedToGroup(group(), "Anna", "anna");
        PushContent nameless = ChatPushContentFactory.forAddedToGroup(group(), null, "ghost");

        assertThat(content.title()).isEqualTo("Trip");
        assertThat(content.body()).isEqualTo("Anna added you to the group");
        assertThat(content.data()).containsEntry("type", "chat.added").containsEntry("chatId", 8L);
        assertThat(nameless.body()).isEqualTo("@ghost added you to the group");
    }

    @Test
    void namesJoinFirstAndLastName() {
        assertThat(PushNames.fullName("Anna", null, "anna")).isEqualTo("Anna");
        assertThat(PushNames.fullName(null, "Nowak", "anna")).isEqualTo("Nowak");
        assertThat(PushNames.fullName(" ", " ", "anna")).isEqualTo("@anna");
        assertThat(PushNames.firstName("", "anna")).isEqualTo("@anna");
    }
}
