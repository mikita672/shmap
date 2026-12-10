package com.mdzvtt.shmap.achievement;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class AchievementIT extends IntegrationTest {

    private ResultActions own(TestUser user) throws Exception {
        return get(user, "/api/v1/profiles/{u}/achievements", user.username()).andExpect(status().isOk());
    }

    private static String earned(String achievement) {
        return "$[?(@.achievement == '" + achievement + "')].earnedAt";
    }

    private static String current(String achievement) {
        return "$[?(@.achievement == '" + achievement + "')].current";
    }

    @Test
    void listsEverySeriesInOrderForTheOwner() throws Exception {
        own(register())
                .andExpect(jsonPath("$[*].achievement", contains("ROUTES_1", "ROUTES_10", "ROUTES_50",
                        "DISTANCE_10_KM", "DISTANCE_100_KM", "DISTANCE_500_KM", "FRIENDS_1", "FRIENDS_10",
                        "FRIENDS_50", "CREW", "EARLY_MEMBER")))
                .andExpect(jsonPath("$[0].series").value("ROUTES"))
                .andExpect(jsonPath("$[0].level").value(1))
                .andExpect(jsonPath("$[0].threshold").value(1))
                .andExpect(jsonPath("$[3].threshold").value(10000))
                .andExpect(jsonPath("$[10].threshold").doesNotExist())
                .andExpect(jsonPath("$[10].current").doesNotExist());
    }

    @Test
    void theFirstFriendEarnsFriends1ForBoth() throws Exception {
        TestUser a = register();
        TestUser b = register();

        befriend(a, b);

        for (TestUser user : List.of(a, b)) {
            own(user)
                    .andExpect(jsonPath(earned("FRIENDS_1"), contains(notNullValue())))
                    .andExpect(jsonPath(current("FRIENDS_1"), contains(1)))
                    .andExpect(jsonPath(current("FRIENDS_10"), contains(1)));
        }
    }

    @Test
    void achievementsStayAfterTheReasonIsGone() throws Exception {
        TestUser a = register();
        TestUser b = register();
        befriend(a, b);

        unfriend(a, b);

        own(a)
                .andExpect(jsonPath(earned("FRIENDS_1"), contains(notNullValue())))
                .andExpect(jsonPath(current("FRIENDS_1"), contains(0)));
    }

    @Test
    void finishingARouteEarnsRouteAndDistanceAchievementsForAllParticipants() throws Exception {
        TestUser owner = register();
        TestUser buddy = register();
        TestUser notThere = register();
        befriend(owner, buddy);
        befriend(owner, notThere);
        routingFinds(10_000, 7200);

        long chatId = groupChat(owner, "G", buddy, notThere);
        long routeId = createRoute(owner, chatId, "Ten km");
        addStop(owner, routeId, place("A", 50.0, 19.9));
        addStop(owner, routeId, place("B", 50.1, 19.9));
        complete(owner, routeId, "PARTICIPANTS", owner, buddy).andExpect(status().isOk());

        for (TestUser participant : List.of(owner, buddy)) {
            own(participant)
                    .andExpect(jsonPath(earned("ROUTES_1"), contains(notNullValue())))
                    .andExpect(jsonPath(earned("DISTANCE_10_KM"), contains(notNullValue())))
                    .andExpect(jsonPath(current("DISTANCE_100_KM"), contains(10000)));
        }
        own(notThere).andExpect(jsonPath(earned("ROUTES_1"), contains((Object) null)));
    }

    @Test
    void aRouteWithoutAReadyPathCountsNoDistance() throws Exception {
        TestUser owner = register();
        TestUser buddy = register();
        befriend(owner, buddy);

        finishedRoute(owner, "FRIENDS", buddy);

        own(owner)
                .andExpect(jsonPath(current("ROUTES_10"), contains(1)))
                .andExpect(jsonPath(current("DISTANCE_10_KM"), contains(0)));
    }

    @Test
    void aCrewOfFourEarnsCrew() throws Exception {
        TestUser owner = register();
        TestUser b = register();
        TestUser c = register();
        TestUser d = register();
        for (TestUser friend : List.of(b, c, d)) {
            befriend(owner, friend);
        }
        finishedRoute(owner, "FRIENDS", b, c);
        own(owner)
                .andExpect(jsonPath(earned("CREW"), contains((Object) null)))
                .andExpect(jsonPath(current("CREW"), contains(3)));

        finishedRoute(owner, "FRIENDS", b, c, d);

        own(d).andExpect(jsonPath(earned("CREW"), contains(notNullValue())));
        own(owner).andExpect(jsonPath(current("CREW"), contains(4)));
    }

    @Test
    void earnedRowsAreWrittenOnce() throws Exception {
        TestUser a = register();
        TestUser b = register();
        TestUser c = register();
        befriend(a, b);

        befriend(a, c);

        assertThat(jdbc.queryForObject(
                "select count(*) from user_achievement where user_id = ? and achievement = 'FRIENDS_1'",
                Long.class, a.id())).isEqualTo(1);
        List<Object> earnedAt = read(own(a), "$[*].earnedAt");
        assertThat(earnedAt).filteredOn(java.util.Objects::nonNull).hasSize(2);
    }
}
