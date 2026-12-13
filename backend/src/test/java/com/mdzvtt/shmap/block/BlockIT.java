package com.mdzvtt.shmap.block;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class BlockIT extends IntegrationTest {

    @Nested
    class Block {

        @Test
        void addsTheUserToTheBlockedListNewestFirst() throws Exception {
            TestUser me = register();
            TestUser first = register("First", "Blocked");
            TestUser second = register("Second", "Blocked");

            block(me, first);
            block(me, second);

            get(me, "/api/v1/blocks")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[*].user.id", contains(second.id(), first.id())))
                    .andExpect(jsonPath("$[0].user.firstName").value("Second"))
                    .andExpect(jsonPath("$[0].blockedAt").isNotEmpty());
            get(first, "/api/v1/blocks").andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void isIdempotent() throws Exception {
            TestUser me = register();
            TestUser other = register();
            block(me, other);

            put(me, "/api/v1/blocks/{id}", null, other.id()).andExpect(status().isNoContent());

            get(me, "/api/v1/blocks").andExpect(jsonPath("$", hasSize(1)));
        }

        @Test
        void bothCanBlockEachOther() throws Exception {
            TestUser a = register();
            TestUser b = register();

            block(a, b);
            block(b, a);

            get(a, "/api/v1/blocks").andExpect(jsonPath("$[*].user.id", contains(b.id())));
            get(b, "/api/v1/blocks").andExpect(jsonPath("$[*].user.id", contains(a.id())));
        }

        @Test
        void rejectsBlockingYourselfAndUnknownUsers() throws Exception {
            TestUser me = register();

            put(me, "/api/v1/blocks/{id}", null, me.id())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("BLOCK_SELF"));
            put(me, "/api/v1/blocks/{id}", null, Integer.MAX_VALUE)
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
        }

        @Test
        void endsTheFriendshipAndRemovesActivity() throws Exception {
            TestUser me = register();
            TestUser friend = register();
            befriend(me, friend);

            block(friend, me);

            get(me, "/api/v1/friends").andExpect(jsonPath("$", hasSize(0)));
            get(friend, "/api/v1/friends").andExpect(jsonPath("$", hasSize(0)));
            get(me, "/api/v1/friend-activity").andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void removesPendingRequestsInBothDirections() throws Exception {
            TestUser me = register();
            TestUser asked = register();
            TestUser asker = register();
            sendFriendRequest(me, asked);
            sendFriendRequest(asker, me);

            block(me, asked);
            block(me, asker);

            get(me, "/api/v1/friend-requests/sent").andExpect(jsonPath("$", hasSize(0)));
            get(me, "/api/v1/friend-requests/incoming").andExpect(jsonPath("$", hasSize(0)));
            get(asked, "/api/v1/friend-requests/incoming").andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void hidesTheUsersFromEachOther() throws Exception {
            TestUser blocker = register();
            TestUser blocked = register();
            befriend(blocker, blocked);

            block(blocker, blocked);

            get(blocked, "/api/v1/profiles/{u}", blocker.username()).andExpect(status().isNotFound());
            get(blocker, "/api/v1/profiles/{u}", blocked.username()).andExpect(status().isNotFound());
            get(blocked, "/api/v1/users/search?q={q}", blocker.username()).andExpect(jsonPath("$", hasSize(0)));
            get(blocker, "/api/v1/users/search?q={q}", blocked.username()).andExpect(jsonPath("$", hasSize(0)));
            put(blocked, "/api/v1/chats/direct/{id}", null, blocker.id()).andExpect(status().isNotFound());
        }

        @Test
        void keepsAnExistingDirectChatReadOnly() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);
            long chatId = directChat(a, b);
            sendText(b, chatId, "hello");

            block(a, b);

            get(a, "/api/v1/chats/{id}", chatId).andExpect(status().isOk())
                    .andExpect(jsonPath("$.canSend").value(false));
            get(a, "/api/v1/chats/{id}/messages", chatId).andExpect(jsonPath("$", hasSize(1)));
            post(b, "/api/v1/chats/{id}/messages", json("text", "still there?"), chatId)
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("NOT_FRIENDS"));
        }
    }

    @Nested
    class Unblock {

        @Test
        void removesTheBlockButNotTheOldFriendship() throws Exception {
            TestUser me = register();
            TestUser other = register();
            befriend(me, other);
            block(me, other);

            delete(me, "/api/v1/blocks/{id}", other.id()).andExpect(status().isNoContent());

            get(me, "/api/v1/blocks").andExpect(jsonPath("$", hasSize(0)));
            get(me, "/api/v1/friends").andExpect(jsonPath("$", hasSize(0)));
            get(me, "/api/v1/profiles/{u}", other.username()).andExpect(status().isOk());
            sendFriendRequest(other, me);
        }

        @Test
        void isNotFoundWhenNotBlocked() throws Exception {
            TestUser me = register();
            TestUser other = register();

            delete(me, "/api/v1/blocks/{id}", other.id())
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("BLOCK_NOT_FOUND"));
        }

        @Test
        void cannotLiftSomeoneElsesBlock() throws Exception {
            TestUser blocker = register();
            TestUser blocked = register();
            block(blocker, blocked);

            delete(blocked, "/api/v1/blocks/{id}", blocker.id()).andExpect(status().isNotFound());

            assertThat(jdbc.queryForObject("select count(*) from user_block where blocker_id = ? and blocked_id = ?",
                    Long.class, blocker.id(), blocked.id())).isEqualTo(1);
        }
    }
}
