package com.mdzvtt.shmap.achievement;

import com.mdzvtt.shmap.achievement.dto.AchievementResponse;
import com.mdzvtt.shmap.friend.FriendshipRepository;
import com.mdzvtt.shmap.route.ProfileRouteStats;
import com.mdzvtt.shmap.route.RouteRepository;
import com.mdzvtt.shmap.user.User;
import com.mdzvtt.shmap.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AchievementService {
    private final UserAchievementRepository userAchievementRepository;
    private final UserRepository userRepository;
    private final RouteRepository routeRepository;
    private final FriendshipRepository friendshipRepository;

    @Transactional
    public void award(Collection<Integer> userIds) {
        if (userIds.isEmpty()) {
            return;
        }
        List<User> users = userRepository.findAllByIdForUpdate(userIds);
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        for (User user : users) {
            AchievementMetrics metrics = metricsOf(user);
            Set<Achievement> earned = earnedBy(user.getId());
            for (Achievement achievement : Achievement.values()) {
                if (!earned.contains(achievement) && achievement.isReachedBy(metrics)) {
                    userAchievementRepository.insertIfMissing(user.getId(), achievement, now);
                }
            }
        }
    }

    @Transactional
    public void awardForRoute(Long routeId) {
        routeRepository.findById(routeId)
                .filter(route -> route.getCompletion() != null)
                .ifPresent(route -> award(route.getParticipants().stream()
                        .map(participant -> participant.getId())
                        .toList()));
    }

    @Transactional(readOnly = true)
    public List<AchievementResponse> forProfile(User user, boolean self) {
        Map<Achievement, Instant> earnedAt = new EnumMap<>(Achievement.class);
        userAchievementRepository.findEarned(user.getId())
                .forEach(earned -> earnedAt.put(earned.achievement(), earned.earnedAt()));

        if (!self) {
            return Arrays.stream(Achievement.values())
                    .filter(achievement -> earnedAt.containsKey(achievement))
                    .map(achievement -> AchievementResponse.of(achievement, earnedAt.get(achievement), null))
                    .toList();
        }

        AchievementMetrics metrics = metricsOf(user);
        return Arrays.stream(Achievement.values())
                .map(achievement -> AchievementResponse.of(
                        achievement, earnedAt.get(achievement), achievement.currentValue(metrics)))
                .toList();
    }

    private AchievementMetrics metricsOf(User user) {
        Integer userId = user.getId();
        ProfileRouteStats routes = routeRepository.findProfileStats(userId, userId);
        long largestCrew = routeRepository.findCrewSizes(userId, Limit.of(1)).stream()
                .findFirst()
                .orElse(0L);
        return new AchievementMetrics(
                routes.routesCount(),
                routes.distanceMeters(),
                friendshipRepository.countByUserId(userId),
                largestCrew,
                user.getCreatedAt());
    }

    private Set<Achievement> earnedBy(Integer userId) {
        return userAchievementRepository.findEarned(userId).stream()
                .map(earnedAchievement -> earnedAchievement.achievement())
                .collect(Collectors.toCollection(() -> EnumSet.noneOf(Achievement.class)));
    }
}
