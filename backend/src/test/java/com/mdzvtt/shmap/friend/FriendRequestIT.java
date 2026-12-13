package com.mdzvtt.shmap.friend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class FriendRequestIT extends IntegrationTest {

    private void expectFriends(TestUser a, TestUser b) throws Exception {
        get(a, "/api/v1/friends").andExpect(jsonPath("$[?(@.user.id == %d)]".formatted(b.id()), hasSize(1)));
        get(b, "/api/v1/friends").andExpect(jsonPath("$[?(@.user.id == %d)]".formatted(a.id()), hasSize(1)));
    }

    private void expectNotFriends(TestUser a, TestUser b) throws Exception {
        get(a, "/api/v1/friends").andExpect(jsonPath("$[?(@.user.id == %d)]".formatted(b.id()), hasSize(0)));
        get(b, "/api/v1/friends").andExpect(jsonPath("$[?(@.user.id == %d)]".formatted(a.id()), hasSize(0)));
    }

    @Nested
    class Send {

        @Test
        void createsARequestBothSidesCanSee() throws Exception {
            TestUser sender = register("Sam", "Sender");
            TestUser receiver = register("Rita", "Receiver");

            long requestId = readLong(post(sender, "/api/v1/friend-requests", json("receiverId", receiver.id()))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.outcome").value("REQUEST_SENT")), "$.requestId");

            get(receiver, "/api/v1/friend-requests/incoming")
                    .andExpect(jsonPath("$", hasSize(1)))
                    .andExpect(jsonPath("$[0].id").value(requestId))
                    .andExpect(jsonPath("$[0].user.id").value(sender.id()))
                    .andExpect(jsonPath("$[0].user.username").value(sender.username()))
                    .andExpect(jsonPath("$[0].user.firstName").value("Sam"))
                    .andExpect(jsonPath("$[0].mutualFriendsCount").value(0))
                    .andExpect(jsonPath("$[0].createdAt").isNotEmpty());
            get(sender, "/api/v1/friend-requests/sent")
                    .andExpect(jsonPath("$", hasSize(1)))
                    .andExpect(jsonPath("$[0].user.id").value(receiver.id()));
            get(receiver, "/api/v1/friend-requests/incoming/count").andExpect(jsonPath("$.count").value(1));
            get(sender, "/api/v1/friend-requests/incoming/count").andExpect(jsonPath("$.count").value(0));
        }

        @Test
        void aRequestBackMakesThemFriends() throws Exception {
            TestUser a = register();
            TestUser b = register();
            sendFriendRequest(a, b);

            post(b, "/api/v1/friend-requests", json("receiverId", a.id()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.outcome").value("BECAME_FRIENDS"))
                    .andExpect(jsonPath("$.requestId").doesNotExist());

            expectFriends(a, b);
            get(a, "/api/v1/friend-requests/sent").andExpect(jsonPath("$", hasSize(0)));
            get(b, "/api/v1/friend-requests/incoming").andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void rejectsARequestToYourself() throws Exception {
            TestUser user = register();

            post(user, "/api/v1/friend-requests", json("receiverId", user.id()))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("FRIEND_REQUEST_TO_SELF"));
        }

        @Test
        void rejectsAnUnknownUser() throws Exception {
            TestUser user = register();

            post(user, "/api/v1/friend-requests", json("receiverId", Integer.MAX_VALUE))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
        }

        @Test
        void rejectsADuplicate() throws Exception {
            TestUser a = register();
            TestUser b = register();
            sendFriendRequest(a, b);

            post(a, "/api/v1/friend-requests", json("receiverId", b.id()))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("FRIEND_REQUEST_ALREADY_SENT"));
        }

        @Test
        void rejectsARequestToAFriend() throws Exception {
            TestUser a = register();
            TestUser b = register();
            befriend(a, b);

            post(b, "/api/v1/friend-requests", json("receiverId", a.id()))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("ALREADY_FRIENDS"));
        }

        @Test
        void blockedUsersLookUnknownInBothDirections() throws Exception {
            TestUser blocker = register();
            TestUser blocked = register();
            block(blocker, blocked);

            post(blocked, "/api/v1/friend-requests", json("receiverId", blocker.id()))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
            post(blocker, "/api/v1/friend-requests", json("receiverId", blocked.id()))
                    .andExpect(status().isNotFound());
        }

        @Test
        void privateAccountsCanStillBeAsked() throws Exception {
            TestUser sender = register();
            TestUser receiver = register();
            makePrivate(receiver);

            post(sender, "/api/v1/friend-requests", json("receiverId", receiver.id())).andExpect(status().isCreated());
        }

        @Test
        void validatesTheBody() throws Exception {
            TestUser user = register();

            post(user, "/api/v1/friend-requests", json())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.receiverId").value("Receiver id is required"));
            post(user, "/api/v1/friend-requests", "{\"receiverId\": \"abc\"}")
                    .andExpect(status().isBadRequest());
            post(user, "/api/v1/friend-requests", "{\"receiverId\": 1.5}")
                    .andExpect(status().isBadRequest());
        }
    }

    @Nested
    class Lists {

        @Test
        void incomingRequestsAreNewestFirstAndCountMutualFriends() throws Exception {
            TestUser receiver = register();
            TestUser first = register();
            TestUser second = register();
            TestUser shared = register();
            befriend(receiver, shared);
            befriend(second, shared);
            sendFriendRequest(first, receiver);
            sendFriendRequest(second, receiver);

            get(receiver, "/api/v1/friend-requests/incoming")
                    .andExpect(jsonPath("$", hasSize(2)))
                    .andExpect(jsonPath("$[0].user.id").value(second.id()))
                    .andExpect(jsonPath("$[0].mutualFriendsCount").value(1))
                    .andExpect(jsonPath("$[1].user.id").value(first.id()))
                    .andExpect(jsonPath("$[1].mutualFriendsCount").value(0));
            get(receiver, "/api/v1/friend-requests/incoming/count").andExpect(jsonPath("$.count").value(2));
        }

        @Test
        void areEmptyForANewUser() throws Exception {
            TestUser user = register();

            get(user, "/api/v1/friend-requests/incoming").andExpect(status().isOk())
                    .andExpect(jsonPath("$", hasSize(0)));
            get(user, "/api/v1/friend-requests/sent").andExpect(jsonPath("$", hasSize(0)));
        }
    }

    @Nested
    class Accept {

        @Test
        void makesThemFriendsAndRecordsActivityForBoth() throws Exception {
            TestUser requester = register();
            TestUser accepter = register();
            long requestId = sendFriendRequest(requester, accepter);

            post(accepter, "/api/v1/friend-requests/{id}/accept", null, requestId)
                    .andExpect(status().isNoContent());

            expectFriends(requester, accepter);
            get(requester, "/api/v1/friend-activity")
                    .andExpect(jsonPath("$", hasSize(1)))
                    .andExpect(jsonPath("$[0].type").value("REQUEST_ACCEPTED"))
                    .andExpect(jsonPath("$[0].user.id").value(accepter.id()));
            get(accepter, "/api/v1/friend-activity")
                    .andExpect(jsonPath("$", hasSize(1)))
                    .andExpect(jsonPath("$[0].type").value("NEW_FRIENDSHIP"))
                    .andExpect(jsonPath("$[0].user.id").value(requester.id()));
            get(accepter, "/api/v1/friend-requests/incoming/count").andExpect(jsonPath("$.count").value(0));
        }

        @Test
        void onlyTheReceiverCanAccept() throws Exception {
            TestUser sender = register();
            TestUser receiver = register();
            TestUser stranger = register();
            long requestId = sendFriendRequest(sender, receiver);

            post(sender, "/api/v1/friend-requests/{id}/accept", null, requestId)
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("FRIEND_REQUEST_NOT_FOUND"));
            post(stranger, "/api/v1/friend-requests/{id}/accept", null, requestId)
                    .andExpect(status().isNotFound());
            expectNotFriends(sender, receiver);
        }

        @Test
        void aSecondAcceptIsNotFound() throws Exception {
            TestUser sender = register();
            TestUser receiver = register();
            long requestId = sendFriendRequest(sender, receiver);
            post(receiver, "/api/v1/friend-requests/{id}/accept", null, requestId).andExpect(status().isNoContent());

            post(receiver, "/api/v1/friend-requests/{id}/accept", null, requestId)
                    .andExpect(status().isNotFound());
        }

        @Test
        void rejectsANonNumericId() throws Exception {
            TestUser user = register();

            post(user, "/api/v1/friend-requests/abc/accept", null)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.fieldErrors.requestId").value("Invalid value for requestId"));
        }
    }

    @Nested
    class DeclineAndCancel {

        @Test
        void declineRemovesTheRequestWithoutFriendship() throws Exception {
            TestUser sender = register();
            TestUser receiver = register();
            long requestId = sendFriendRequest(sender, receiver);

            post(receiver, "/api/v1/friend-requests/{id}/decline", null, requestId)
                    .andExpect(status().isNoContent());

            get(sender, "/api/v1/friend-requests/sent").andExpect(jsonPath("$", hasSize(0)));
            get(receiver, "/api/v1/friend-requests/incoming").andExpect(jsonPath("$", hasSize(0)));
            expectNotFriends(sender, receiver);
            sendFriendRequest(sender, receiver);
        }

        @Test
        void onlyTheReceiverCanDecline() throws Exception {
            TestUser sender = register();
            TestUser receiver = register();
            long requestId = sendFriendRequest(sender, receiver);

            post(sender, "/api/v1/friend-requests/{id}/decline", null, requestId)
                    .andExpect(status().isNotFound());
            get(receiver, "/api/v1/friend-requests/incoming").andExpect(jsonPath("$", hasSize(1)));
        }

        @Test
        void cancelRemovesTheRequest() throws Exception {
            TestUser sender = register();
            TestUser receiver = register();
            long requestId = sendFriendRequest(sender, receiver);

            delete(sender, "/api/v1/friend-requests/{id}", requestId).andExpect(status().isNoContent());

            get(receiver, "/api/v1/friend-requests/incoming").andExpect(jsonPath("$", hasSize(0)));
            delete(sender, "/api/v1/friend-requests/{id}", requestId)
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("FRIEND_REQUEST_NOT_FOUND"));
        }

        @Test
        void onlyTheSenderCanCancel() throws Exception {
            TestUser sender = register();
            TestUser receiver = register();
            long requestId = sendFriendRequest(sender, receiver);

            delete(receiver, "/api/v1/friend-requests/{id}", requestId).andExpect(status().isNotFound());
            get(receiver, "/api/v1/friend-requests/incoming").andExpect(jsonPath("$", hasSize(1)));
        }
    }

    @Nested
    class Storage {

        @Test
        void becomingFriendsStoresOneRowPerDirection() throws Exception {
            TestUser a = register();
            TestUser b = register();

            befriend(a, b);

            List<Integer> rows = jdbc.queryForList(
                    "select user_id from friendship where (user_id = ? and friend_id = ?) or (user_id = ? and friend_id = ?)",
                    Integer.class, a.id(), b.id(), b.id(), a.id());
            assertThat(rows).containsExactlyInAnyOrder(a.id(), b.id());
            assertThat(jdbc.queryForObject("select count(*) from friend_request where sender_id in (?, ?)",
                    Long.class, a.id(), b.id())).isZero();
        }
    }
}
