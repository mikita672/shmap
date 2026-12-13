package com.mdzvtt.shmap.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class ChatIT extends IntegrationTest {

    private long unreadTotal(TestUser user) throws Exception {
        return readLong(get(user, "/api/v1/chats/unread/count").andExpect(status().isOk()), "$.count");
    }

    @Nested
    class DirectChats {

        @Test
        void opensOneChatPerPairFromEitherSide() throws Exception {
            TestUser a = register();
            TestUser b = register("Bea", "B");
            befriend(a, b);

            long chatId = readLong(put(a, "/api/v1/chats/direct/{id}", null, b.id())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.type").value("DIRECT"))
                    .andExpect(jsonPath("$.name").doesNotExist())
                    .andExpect(jsonPath("$.members[*].id", contains(b.id())))
                    .andExpect(jsonPath("$.members[0].firstName").value("Bea"))
                    .andExpect(jsonPath("$.canSend").value(true))
                    .andExpect(jsonPath("$.lastReadMessageId").doesNotExist()), "$.id");

            assertThat(directChat(a, b)).isEqualTo(chatId);
            assertThat(directChat(b, a)).isEqualTo(chatId);
        }

        @Test
        void rejectsYourselfUnknownUsersAndNonFriends() throws Exception {
            TestUser me = register();
            TestUser stranger = register();

            put(me, "/api/v1/chats/direct/{id}", null, me.id())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("CHAT_WITH_SELF"));
            put(me, "/api/v1/chats/direct/{id}", null, Integer.MAX_VALUE)
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
            put(me, "/api/v1/chats/direct/{id}", null, stranger.id())
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("NOT_FRIENDS"));
        }

        @Test
        void anExFriendCanReopenTheOldChatButNotWrite() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);
            sendText(a, chatId, "before");
            unfriend(b, a);

            put(a, "/api/v1/chats/direct/{id}", null, b.id())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(chatId))
                    .andExpect(jsonPath("$.canSend").value(false));
            post(a, "/api/v1/chats/{id}/messages", json("text", "after"), chatId)
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("NOT_FRIENDS"))
                    .andExpect(jsonPath("$.message").value("You can only message friends"));
            get(b, "/api/v1/chats/{id}/messages", chatId).andExpect(jsonPath("$[*].text", contains("before")));

            befriend(a, b);
            get(a, "/api/v1/chats/{id}", chatId).andExpect(jsonPath("$.canSend").value(true));
        }

        @Test
        void outsidersCannotSeeIt() throws Exception {
            TestUser a = register();
            TestUser b = register();
            TestUser outsider = register();
            befriend(a, b);
            long chatId = directChat(a, b);

            get(outsider, "/api/v1/chats/{id}", chatId)
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("CHAT_NOT_FOUND"));
            get(outsider, "/api/v1/chats/{id}/messages", chatId).andExpect(status().isNotFound());
            post(outsider, "/api/v1/chats/{id}/messages", json("text", "hi"), chatId)
                    .andExpect(status().isNotFound());
            put(outsider, "/api/v1/chats/{id}/read", json("messageId", 1), chatId)
                    .andExpect(status().isNotFound());
        }
    }

    @Nested
    class Groups {

        @Test
        void createsAGroupWithTheOwnerAndFriends() throws Exception {
            TestUser owner = register();
            TestUser zoe = register("Zoe", "Z");
            TestUser ann = register("Ann", "A");
            befriend(owner, zoe);
            befriend(owner, ann);

            long chatId = readLong(post(owner, "/api/v1/chats/groups",
                    json("name", "  Trip  ", "memberIds", List.of(zoe.id(), ann.id(), owner.id())))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.type").value("GROUP"))
                    .andExpect(jsonPath("$.name").value("Trip"))
                    .andExpect(jsonPath("$.members[*].id", contains(ann.id(), zoe.id())))
                    .andExpect(jsonPath("$.canSend").value(true)), "$.id");

            get(zoe, "/api/v1/chats/{id}", chatId)
                    .andExpect(jsonPath("$.members[*].id", containsInAnyOrder(owner.id(), ann.id())));
        }

        @Test
        void needsAtLeastOneOtherMember() throws Exception {
            TestUser owner = register();

            post(owner, "/api/v1/chats/groups", json("name", "Solo", "memberIds", List.of(owner.id())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.fieldErrors.memberIds").exists());
        }

        @Test
        void onlyAcceptsExistingFriends() throws Exception {
            TestUser owner = register();
            TestUser friend = register();
            TestUser stranger = register();
            befriend(owner, friend);

            post(owner, "/api/v1/chats/groups", json("name", "G", "memberIds", List.of(friend.id(), stranger.id())))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("NOT_FRIENDS"))
                    .andExpect(jsonPath("$.message").value("You can only add friends to a group"));
            post(owner, "/api/v1/chats/groups",
                    json("name", "G", "memberIds", List.of(friend.id(), Integer.MAX_VALUE)))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
        }

        @Test
        void validatesNameAndMembers() throws Exception {
            TestUser owner = register();
            List<Integer> fiftyOne = IntStream.rangeClosed(1, 51).boxed().toList();
            List<Integer> withNull = new ArrayList<>();
            withNull.add(null);

            post(owner, "/api/v1/chats/groups", json("name", "   ", "memberIds", List.of(1)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.name").value("Group name is required"));
            post(owner, "/api/v1/chats/groups", json("name", "n".repeat(51), "memberIds", List.of(1)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.name").value("Group name must be at most 50 characters"));
            post(owner, "/api/v1/chats/groups", json("name", "G", "memberIds", List.of()))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.memberIds").value("Pick at least one member"));
            post(owner, "/api/v1/chats/groups", json("name", "G", "memberIds", fiftyOne))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.memberIds").value("At most 50 members at a time"));
            post(owner, "/api/v1/chats/groups", json("name", "G", "memberIds", withNull))
                    .andExpect(status().isBadRequest());
        }

        @Test
        void addsFriendsWhoDoNotSeeOldMessagesAsUnread() throws Exception {
            TestUser owner = register();
            TestUser first = register();
            TestUser late = register();
            befriend(owner, first);
            befriend(owner, late);
            long chatId = groupChat(owner, "G", first);
            long lastId = sendText(first, chatId, "old news");

            post(owner, "/api/v1/chats/{id}/members", json("userIds", List.of(late.id(), first.id())), chatId)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.members[*].id", containsInAnyOrder(first.id(), late.id())));

            get(late, "/api/v1/chats/{id}", chatId).andExpect(jsonPath("$.lastReadMessageId").value(lastId));
            assertThat(unreadTotal(late)).isZero();
        }

        @Test
        void addingMembersIsOnlyForGroupMembersAndFriends() throws Exception {
            TestUser owner = register();
            TestUser member = register();
            TestUser stranger = register();
            TestUser outsider = register();
            befriend(owner, member);
            befriend(outsider, member);
            long chatId = groupChat(owner, "G", member);
            long direct = directChat(owner, member);

            post(owner, "/api/v1/chats/{id}/members", json("userIds", List.of(stranger.id())), chatId)
                    .andExpect(status().isForbidden());
            post(outsider, "/api/v1/chats/{id}/members", json("userIds", List.of(member.id())), chatId)
                    .andExpect(status().isNotFound());
            post(owner, "/api/v1/chats/{id}/members", json("userIds", List.of(member.id())), direct)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("NOT_GROUP_CHAT"));
            post(owner, "/api/v1/chats/{id}/members", json("userIds", List.of()), chatId)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.userIds").value("Pick at least one person"));
        }

        @Test
        void leavingRemovesAccessAndTheLastOneOutDeletesTheGroup() throws Exception {
            TestUser owner = register();
            TestUser member = register();
            befriend(owner, member);
            long chatId = groupChat(owner, "G", member);
            sendText(owner, chatId, "bye");

            delete(owner, "/api/v1/chats/{id}/members/me", chatId).andExpect(status().isNoContent());

            get(owner, "/api/v1/chats/{id}", chatId).andExpect(status().isNotFound());
            get(member, "/api/v1/chats/{id}", chatId)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.members", hasSize(0)));

            delete(member, "/api/v1/chats/{id}/members/me", chatId).andExpect(status().isNoContent());

            assertThat(jdbc.queryForObject("select count(*) from chat where id = ?", Long.class, chatId)).isZero();
            assertThat(jdbc.queryForObject("select count(*) from chat_message where chat_id = ?", Long.class, chatId))
                    .isZero();
        }

        @Test
        void theLastOneOutAlsoDeletesTheGroupsRoutes() throws Exception {
            TestUser owner = register();
            TestUser member = register();
            befriend(owner, member);
            long chatId = groupChat(owner, "G", member);
            long routeId = createRoute(owner, chatId, "Walk");
            addStop(owner, routeId, place("A", 50.06, 19.94));
            delete(member, "/api/v1/chats/{id}/members/me", chatId).andExpect(status().isNoContent());

            delete(owner, "/api/v1/chats/{id}/members/me", chatId).andExpect(status().isNoContent());

            assertThat(jdbc.queryForObject("select count(*) from route where id = ?", Long.class, routeId)).isZero();
        }

        @Test
        void aDirectChatCannotBeLeft() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);

            delete(a, "/api/v1/chats/{id}/members/me", chatId)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("NOT_GROUP_CHAT"));
        }

        @Test
        void membersCanKeepWritingAfterTheyStopBeingFriends() throws Exception {
            TestUser owner = register();
            TestUser member = register();
            befriend(owner, member);
            long chatId = groupChat(owner, "G", member);
            unfriend(owner, member);

            sendText(member, chatId, "groups do not need friendship");
            get(member, "/api/v1/chats/{id}", chatId).andExpect(jsonPath("$.canSend").value(true));
        }
    }

    @Nested
    class Messages {

        @Test
        void sendsTrimmedTextAndListsNewestFirst() throws Exception {
            TestUser a = register("Al", "A");
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);

            post(a, "/api/v1/chats/{id}/messages", json("text", "  first  "), chatId)
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.type").value("TEXT"))
                    .andExpect(jsonPath("$.text").value("first"))
                    .andExpect(jsonPath("$.place").doesNotExist())
                    .andExpect(jsonPath("$.route").doesNotExist())
                    .andExpect(jsonPath("$.sender.id").value(a.id()))
                    .andExpect(jsonPath("$.sender.firstName").value("Al"))
                    .andExpect(jsonPath("$.createdAt").isNotEmpty());
            sendText(b, chatId, "second");

            get(a, "/api/v1/chats/{id}/messages", chatId).andExpect(jsonPath("$[*].text", contains("second", "first")));
        }

        @Test
        void sendsAPlace() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);

            post(a, "/api/v1/chats/{id}/messages", json("place", json(
                    "osmId", " N123 ", "name", " Wawel ", "address", "  ", "osmKey", "historic", "osmValue", "castle",
                    "latitude", 50.054, "longitude", 19.935)), chatId)
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.type").value("PLACE"))
                    .andExpect(jsonPath("$.text").doesNotExist())
                    .andExpect(jsonPath("$.place.osmId").value("N123"))
                    .andExpect(jsonPath("$.place.name").value("Wawel"))
                    .andExpect(jsonPath("$.place.address").doesNotExist())
                    .andExpect(jsonPath("$.place.latitude").value(50.054))
                    .andExpect(jsonPath("$.place.longitude").value(19.935));
        }

        @Test
        void needsExactlyOneOfTextAndPlace() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);

            post(a, "/api/v1/chats/{id}/messages", json("text", "x", "place", place("P", 1, 1)), chatId)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.place").value("Send either a message or a place, not both"));
            post(a, "/api/v1/chats/{id}/messages", json(), chatId)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.text").value("Send a message or a place"));
            post(a, "/api/v1/chats/{id}/messages", json("text", " \n\t "), chatId)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.text").value("Send a message or a place"));
        }

        @Test
        void validatesLengthsAndCoordinates() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);

            post(a, "/api/v1/chats/{id}/messages", json("text", "x".repeat(2001)), chatId)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.text").value("Message must be at most 2000 characters"));
            post(a, "/api/v1/chats/{id}/messages", json("text", "x".repeat(2000)), chatId)
                    .andExpect(status().isCreated());
            post(a, "/api/v1/chats/{id}/messages", json("place", place("P", 90.5, 0)), chatId)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors['place.latitude']").value("Latitude must be between -90 and 90"));
            post(a, "/api/v1/chats/{id}/messages", json("place", place("P", 0, -180.1)), chatId)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors['place.longitude']").exists());
            post(a, "/api/v1/chats/{id}/messages", json("place", json("latitude", 1, "longitude", 1)), chatId)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors['place.name']").value("Place name is required"));
            post(a, "/api/v1/chats/{id}/messages", json("place", place("n".repeat(201), 1, 1)), chatId)
                    .andExpect(status().isBadRequest());
        }

        @Test
        void aRepeatedClientIdReturnsTheFirstMessage() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);
            String clientId = UUID.randomUUID().toString();

            long first = readLong(post(a, "/api/v1/chats/{id}/messages", json("text", "once", "clientId", clientId),
                    chatId).andExpect(status().isCreated())
                    .andExpect(jsonPath("$.clientId").value(clientId)), "$.id");
            long again = readLong(post(a, "/api/v1/chats/{id}/messages",
                    json("text", "retry with other text", "clientId", clientId), chatId)
                    .andExpect(jsonPath("$.text").value("once")), "$.id");
            long otherSender = readLong(post(b, "/api/v1/chats/{id}/messages",
                    json("text", "same id, other sender", "clientId", clientId), chatId), "$.id");

            assertThat(again).isEqualTo(first);
            assertThat(otherSender).isNotEqualTo(first);
            get(a, "/api/v1/chats/{id}/messages", chatId).andExpect(jsonPath("$", hasSize(2)));
        }

        @Test
        void rejectsAClientIdThatIsNotAUuid() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);

            post(a, "/api/v1/chats/{id}/messages", json("text", "x", "clientId", "not-a-uuid"), chatId)
                    .andExpect(status().isBadRequest());
        }

        @Test
        void pagesBackwardsThirtyAtATime() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);
            for (int i = 1; i <= 35; i++) {
                sendText(i % 2 == 0 ? a : b, chatId, "m" + i);
            }

            List<Number> page = read(get(a, "/api/v1/chats/{id}/messages", chatId)
                    .andExpect(jsonPath("$", hasSize(30)))
                    .andExpect(jsonPath("$[0].text").value("m35"))
                    .andExpect(jsonPath("$[29].text").value("m6")), "$[*].id");

            get(a, "/api/v1/chats/{id}/messages?before={b}", chatId, page.getLast())
                    .andExpect(jsonPath("$[*].text", contains("m5", "m4", "m3", "m2", "m1")));
            get(a, "/api/v1/chats/{id}/messages?before=0", chatId).andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void rejectsANonNumericCursor() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);

            get(a, "/api/v1/chats/{id}/messages?before=abc", chatId)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.before").value("Invalid value for before"));
        }
    }

    @Nested
    class Unread {

        @Test
        void countsOthersMessagesUntilRead() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);
            sendText(a, chatId, "mine");
            long m1 = sendText(b, chatId, "1");
            sendText(b, chatId, "2");
            long m3 = sendText(b, chatId, "3");

            assertThat(unreadTotal(a)).isEqualTo(3);
            assertThat(unreadTotal(b)).isZero();
            get(a, "/api/v1/chats").andExpect(jsonPath("$[?(@.id == %d)].unreadCount".formatted(chatId), contains(3)));

            put(a, "/api/v1/chats/{id}/read", json("messageId", m1), chatId).andExpect(status().isNoContent());
            assertThat(unreadTotal(a)).isEqualTo(2);
            get(a, "/api/v1/chats/{id}", chatId).andExpect(jsonPath("$.lastReadMessageId").value(m1));

            put(a, "/api/v1/chats/{id}/read", json("messageId", m3), chatId).andExpect(status().isNoContent());
            assertThat(unreadTotal(a)).isZero();
        }

        @Test
        void neverMovesTheReadPositionBack() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);
            long m1 = sendText(b, chatId, "1");
            long m2 = sendText(b, chatId, "2");
            put(a, "/api/v1/chats/{id}/read", json("messageId", m2), chatId).andExpect(status().isNoContent());

            put(a, "/api/v1/chats/{id}/read", json("messageId", m1), chatId).andExpect(status().isNoContent());

            get(a, "/api/v1/chats/{id}", chatId).andExpect(jsonPath("$.lastReadMessageId").value(m2));
        }

        @Test
        void sendingMarksTheChatAsRead() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);
            sendText(b, chatId, "ping");

            long reply = sendText(a, chatId, "pong");

            assertThat(unreadTotal(a)).isZero();
            get(a, "/api/v1/chats/{id}", chatId).andExpect(jsonPath("$.lastReadMessageId").value(reply));
        }

        @Test
        void rejectsMessagesOfAnotherChat() throws Exception {
            TestUser a = register();
            TestUser b = register();
            TestUser c = register();
            befriend(a, b);
            befriend(a, c);
            long ab = directChat(a, b);
            long ac = directChat(a, c);
            long inAc = sendText(c, ac, "elsewhere");

            put(a, "/api/v1/chats/{id}/read", json("messageId", inAc), ab)
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("CHAT_MESSAGE_NOT_FOUND"));
            put(a, "/api/v1/chats/{id}/read", json(), ab)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.messageId").value("Message id is required"));
        }

        @Test
        void sumsAllChats() throws Exception {
            TestUser me = register();
            TestUser b = register();
            TestUser c = register();
            befriend(me, b);
            befriend(me, c);
            sendText(b, directChat(b, me), "x");
            long group = groupChat(c, "G", me);
            sendText(c, group, "y");
            sendText(c, group, "z");

            assertThat(unreadTotal(me)).isEqualTo(3);
        }
    }

    @Nested
    class ChatList {

        @Test
        void showsChatsWithActivityNewestFirst() throws Exception {
            TestUser me = register();
            TestUser b = register("Bob", "B");
            TestUser c = register();
            TestUser silent = register();
            befriend(me, b);
            befriend(me, c);
            befriend(me, silent);
            long withB = directChat(me, b);
            directChat(me, silent);
            long group = groupChat(me, "Empty group", c);
            sendText(b, withB, "latest");

            get(me, "/api/v1/chats")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[*].id", contains((int) withB, (int) group)))
                    .andExpect(jsonPath("$[0].type").value("DIRECT"))
                    .andExpect(jsonPath("$[0].otherUser.id").value(b.id()))
                    .andExpect(jsonPath("$[0].otherUser.firstName").value("Bob"))
                    .andExpect(jsonPath("$[0].lastMessage.text").value("latest"))
                    .andExpect(jsonPath("$[0].lastMessage.sender.id").value(b.id()))
                    .andExpect(jsonPath("$[0].memberIds", contains(b.id())))
                    .andExpect(jsonPath("$[1].type").value("GROUP"))
                    .andExpect(jsonPath("$[1].name").value("Empty group"))
                    .andExpect(jsonPath("$[1].otherUser").doesNotExist())
                    .andExpect(jsonPath("$[1].lastMessage").doesNotExist())
                    .andExpect(jsonPath("$[1].memberIds", contains(c.id())));
        }

        @Test
        void isEmptyForANewUser() throws Exception {
            get(register(), "/api/v1/chats").andExpect(jsonPath("$", hasSize(0)));
        }
    }
}
