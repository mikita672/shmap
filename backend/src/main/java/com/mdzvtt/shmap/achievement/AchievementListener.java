package com.mdzvtt.shmap.achievement;

import com.mdzvtt.shmap.friend.FriendshipStarted;
import com.mdzvtt.shmap.route.RouteChanged;
import com.mdzvtt.shmap.user.UserRegistered;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.Set;

@Component
@RequiredArgsConstructor
public class AchievementListener {
    private final AchievementService achievementService;

    @EventListener
    public void onRouteChanged(RouteChanged event) {
        achievementService.awardForRoute(event.routeId());
    }

    @EventListener
    public void onFriendshipStarted(FriendshipStarted event) {
        achievementService.award(Set.of(event.userId(), event.otherUserId()));
    }

    @EventListener
    public void onUserRegistered(UserRegistered event) {
        achievementService.award(Set.of(event.userId()));
    }
}
