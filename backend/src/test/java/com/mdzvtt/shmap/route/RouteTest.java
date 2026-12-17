package com.mdzvtt.shmap.route;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.mdzvtt.shmap.chat.Chat;
import com.mdzvtt.shmap.directions.RoutingRequest;
import com.mdzvtt.shmap.directions.RoutingResult;
import com.mdzvtt.shmap.directions.TravelMode;
import com.mdzvtt.shmap.directions.Waypoint;
import com.mdzvtt.shmap.exception.RouteFinishedException;
import com.mdzvtt.shmap.exception.RouteFullException;
import com.mdzvtt.shmap.exception.RouteStopNotFoundException;
import com.mdzvtt.shmap.exception.RouteStopsChangedException;
import com.mdzvtt.shmap.exception.RouteTooFewStopsException;
import com.mdzvtt.shmap.place.PlaceSnapshot;
import com.mdzvtt.shmap.user.User;

class RouteTest {

    private final User creator = User.builder().id(1).build();
    private long nextStopId = 100;

    private Route route() {
        return new Route(Chat.group("G"), "Walk", creator, TravelMode.WALKING, null);
    }

    private RouteStop stop(double latitude, double longitude) {
        RouteStop stop = new RouteStop(new PlaceSnapshot(null, "P", null, null, null, latitude, longitude), creator,
                null);
        ReflectionTestUtils.setField(stop, "id", nextStopId++);
        return stop;
    }

    private List<Long> stopIds(Route route) {
        return route.getStops().stream().map(RouteStop::getId).toList();
    }

    @Test
    void startsWithoutAPath() {
        Route route = route();

        assertThat(route.getPathStatus()).isEqualTo(PathStatus.NONE);
        assertThat(route.pathToBuild()).isEmpty();
        assertThat(route.getUpdatedAt()).isNotNull();
    }

    @Test
    void needsTwoStopsBeforeAPathIsBuilt() {
        Route route = route();

        route.addStop(stop(1, 2));
        assertThat(route.getPathStatus()).isEqualTo(PathStatus.NONE);

        route.addStop(stop(3, 4));
        assertThat(route.getPathStatus()).isEqualTo(PathStatus.PENDING);
        assertThat(route.pathToBuild()).contains(new RoutingRequest(TravelMode.WALKING,
                List.of(new Waypoint(1, 2), new Waypoint(3, 4))));
    }

    @Test
    void holdsAtMostTenStops() {
        Route route = route();
        for (int i = 0; i < Route.MAX_STOPS; i++) {
            route.addStop(stop(i, i));
        }

        assertThatThrownBy(() -> route.addStop(stop(50, 50))).isInstanceOf(RouteFullException.class);
        assertThat(route.getStops()).hasSize(10);
    }

    @Test
    void removingAnUnknownStopFails() {
        Route route = route();
        route.addStop(stop(1, 1));

        assertThatThrownBy(() -> route.removeStop(999L)).isInstanceOf(RouteStopNotFoundException.class);
    }

    @Test
    void removingDownToOneStopDropsThePath() {
        Route route = route();
        RouteStop first = stop(1, 1);
        route.addStop(first);
        route.addStop(stop(2, 2));
        route.applyPath(route.routingRequest(), new RoutingResult.Found("p", 10, 1));

        route.removeStop(first.getId());

        assertThat(route.getPathStatus()).isEqualTo(PathStatus.NONE);
        assertThat(route.getPath()).isNull();
    }

    @Test
    void reordersByTheFullListOfIds() {
        Route route = route();
        RouteStop a = stop(1, 1);
        RouteStop b = stop(2, 2);
        RouteStop c = stop(3, 3);
        List.of(a, b, c).forEach(route::addStop);

        route.reorderStops(List.of(c.getId(), a.getId(), b.getId()));

        assertThat(stopIds(route)).containsExactly(c.getId(), a.getId(), b.getId());
        assertThat(route.getPathStatus()).isEqualTo(PathStatus.PENDING);
    }

    @Test
    void rejectsAReorderThatDoesNotMatchTheStops() {
        Route route = route();
        RouteStop a = stop(1, 1);
        RouteStop b = stop(2, 2);
        route.addStop(a);
        route.addStop(b);

        for (List<Long> ids : List.of(List.of(a.getId()), List.of(a.getId(), a.getId()),
                List.of(a.getId(), b.getId(), 7L), List.of(a.getId(), 7L), List.<Long>of())) {
            assertThatThrownBy(() -> route.reorderStops(ids)).isInstanceOf(RouteStopsChangedException.class);
        }
        assertThat(stopIds(route)).containsExactly(a.getId(), b.getId());
    }

    @Test
    void changingTheTravelModeOnlyMattersWhenItDiffers() {
        Route route = route();
        route.addStop(stop(1, 1));
        route.addStop(stop(2, 2));
        route.applyPath(route.routingRequest(), new RoutingResult.Found("p", 10, 1));

        route.changeTravelMode(TravelMode.WALKING);
        assertThat(route.getPathStatus()).isEqualTo(PathStatus.READY);

        route.changeTravelMode(TravelMode.DRIVING);
        assertThat(route.getPathStatus()).isEqualTo(PathStatus.PENDING);
        assertThat(route.pathToBuild().map(RoutingRequest::travelMode)).contains(TravelMode.DRIVING);
    }

    @Test
    void appliesAPathOnlyForTheStopsItWasBuiltFor() {
        Route route = route();
        route.addStop(stop(1, 1));
        route.addStop(stop(2, 2));
        RoutingRequest stale = route.routingRequest();
        route.addStop(stop(3, 3));

        assertThat(route.applyPath(stale, new RoutingResult.Found("old", 1, 1))).isFalse();
        assertThat(route.getPathStatus()).isEqualTo(PathStatus.PENDING);

        assertThat(route.applyPath(route.routingRequest(), new RoutingResult.Found("new", 5, 2))).isTrue();
        assertThat(route.getPathStatus()).isEqualTo(PathStatus.READY);
        assertThat(route.getPath()).isEqualTo(new RoutePath("new", 5, 2));
        assertThat(route.applyPath(route.routingRequest(), new RoutingResult.Found("again", 9, 9))).isFalse();
    }

    @Test
    void recordsNoRouteAndOutagesWithoutAPath() {
        Route route = route();
        route.addStop(stop(1, 1));
        route.addStop(stop(2, 2));

        route.applyPath(route.routingRequest(), new RoutingResult.Unavailable());
        assertThat(route.getPathStatus()).isEqualTo(PathStatus.UNAVAILABLE);
        assertThat(route.pathToRetry()).isPresent();

        route.applyPath(route.routingRequest(), new RoutingResult.NoRoute());
        assertThat(route.getPathStatus()).isEqualTo(PathStatus.NO_ROUTE);
        assertThat(route.getPath()).isNull();
        assertThat(route.pathToRetry()).isEmpty();
    }

    @Test
    void retryingWithOneStopClearsAStalePath() {
        Route route = route();
        RouteStop first = stop(1, 1);
        route.addStop(first);
        route.addStop(stop(2, 2));
        ReflectionTestUtils.setField(route, "pathStatus", PathStatus.UNAVAILABLE);
        route.getStops().removeFirst();

        Optional<RoutingRequest> retry = route.pathToRetry();

        assertThat(retry).isEmpty();
        assertThat(route.getPathStatus()).isEqualTo(PathStatus.NONE);
    }

    @Test
    void finishingNeedsTwoStopsAndFreezesThePlan() {
        Route route = route();
        route.addStop(stop(1, 1));
        assertThatThrownBy(() -> route.complete(LocalDate.now(), RouteVisibility.FRIENDS, List.of(creator)))
                .isInstanceOf(RouteTooFewStopsException.class);
        route.addStop(stop(2, 2));

        route.complete(LocalDate.now(), RouteVisibility.FRIENDS, List.of(creator));

        assertThat(route.getCompletion().completedAt()).isNotNull();
        assertThat(route.getParticipants()).containsExactly(creator);
        assertThatThrownBy(() -> route.addStop(stop(3, 3))).isInstanceOf(RouteFinishedException.class);
        assertThatThrownBy(() -> route.removeStop(100L)).isInstanceOf(RouteFinishedException.class);
        assertThatThrownBy(() -> route.reorderStops(List.of())).isInstanceOf(RouteFinishedException.class);
        assertThatThrownBy(() -> route.changeTravelMode(TravelMode.DRIVING))
                .isInstanceOf(RouteFinishedException.class);
        route.rename("Still allowed");
        assertThat(route.getName()).isEqualTo("Still allowed");
    }

    @Test
    void finishingAgainKeepsTheFirstCompletionTime() {
        Route route = route();
        route.addStop(stop(1, 1));
        route.addStop(stop(2, 2));
        route.complete(LocalDate.now(), RouteVisibility.FRIENDS, List.of(creator));
        Instant first = route.getCompletion().completedAt();
        User other = User.builder().id(2).build();

        route.complete(LocalDate.now().minusDays(1), RouteVisibility.EVERYONE, List.of(other));

        assertThat(route.getCompletion().completedAt()).isEqualTo(first);
        assertThat(route.getCompletion().visibility()).isEqualTo(RouteVisibility.EVERYONE);
        assertThat(route.getParticipants()).containsExactly(other);
    }

    @Test
    void reopeningClearsTheCompletionOnce() {
        Route route = route();
        route.addStop(stop(1, 1));
        route.addStop(stop(2, 2));
        route.complete(LocalDate.now(), RouteVisibility.FRIENDS, List.of(creator));

        assertThat(route.reopen()).isTrue();
        assertThat(route.reopen()).isFalse();
        assertThat(route.getCompletion()).isNull();
        assertThat(route.getParticipants()).isEmpty();
        route.addStop(stop(3, 3));
    }

    @Test
    void aPrivateParticipantLimitsEveryoneToFriends() {
        Route route = route();
        route.addStop(stop(1, 1));
        route.addStop(stop(2, 2));
        User privateUser = User.builder().id(3).privateAccount(true).build();

        route.complete(LocalDate.now(), RouteVisibility.EVERYONE, List.of(creator));
        assertThat(route.effectiveVisibility()).isEqualTo(RouteVisibility.EVERYONE);

        route.complete(LocalDate.now(), RouteVisibility.EVERYONE, List.of(creator, privateUser));
        assertThat(route.effectiveVisibility()).isEqualTo(RouteVisibility.FRIENDS);

        route.complete(LocalDate.now(), RouteVisibility.PARTICIPANTS, List.of(privateUser));
        assertThat(route.effectiveVisibility()).isEqualTo(RouteVisibility.PARTICIPANTS);
    }
}
