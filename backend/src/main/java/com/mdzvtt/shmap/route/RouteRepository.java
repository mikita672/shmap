package com.mdzvtt.shmap.route;

import com.mdzvtt.shmap.feed.FeedCursor;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.NativeQuery;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface RouteRepository extends JpaRepository<Route, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Route r where r.id = :id")
    Optional<Route> findByIdForUpdate(Long id);

    @NativeQuery("select id from route where chat_id = :chatId order by id for update")
    List<Long> lockByChatId(Long chatId);

    @Modifying
    @Query("delete from Route r where r.chat.id = :chatId and r.completion.finishedOn is null")
    int deletePlannedByChatId(Long chatId);

    @Query("""
            select new com.mdzvtt.shmap.route.RouteListRow(
                r.id, r.name, r.travelMode, size(r.stops),
                r.path.distanceMeters, r.path.durationSeconds, r.completion.finishedOn,
                u, r.createdAt, r.updatedAt)
            from Route r
            join r.createdBy u
            where r.chat.id = :chatId
            order by r.updatedAt desc, r.id desc
            """)
    List<RouteListRow> findSummaries(Long chatId);

    @EntityGraph(attributePaths = { "createdBy", "stops", "stops.addedBy" })
    @Query("""
            select r from Route r
            join ChatMember m on m.chat = r.chat
            where r.id = :routeId
              and m.user.id = :userId
            """)
    Optional<Route> findForMember(Long routeId, Integer userId);

    @EntityGraph(attributePaths = { "createdBy", "stops", "stops.addedBy" })
    @Query("select r from Route r where r.id = :routeId and " + RouteQueries.VISIBLE_TO_VIEWER)
    Optional<Route> findVisibleTo(Long routeId, Integer viewerId);

    String FEED_KEYS = "select new com.mdzvtt.shmap.feed.FeedCursor(r.completion.completedAt, r.id)"
            + " from Route r where r.completion.completedAt is not null and "
            + RouteQueries.IN_FRIENDS_FEED;

    String NEWEST_DONE_FIRST = " order by r.completion.completedAt desc, r.id desc";

    @Query(FEED_KEYS + NEWEST_DONE_FIRST)
    List<FeedCursor> findFeedKeys(Integer viewerId, Limit limit);

    @Query(FEED_KEYS + " and (r.completion.completedAt, r.id) < (:completedAt, :routeId)" + NEWEST_DONE_FIRST)
    List<FeedCursor> findFeedKeysBefore(Integer viewerId, Instant completedAt, Long routeId, Limit limit);

    String PROFILE_KEYS = "select new com.mdzvtt.shmap.feed.FeedCursor(r.completion.completedAt, r.id)"
            + " from Route r where r.completion.completedAt is not null and "
            + RouteQueries.ON_PROFILE;

    @Query(PROFILE_KEYS + NEWEST_DONE_FIRST)
    List<FeedCursor> findProfileKeys(Integer viewerId, Integer ownerId, Limit limit);

    @Query(PROFILE_KEYS + " and (r.completion.completedAt, r.id) < (:completedAt, :routeId)" + NEWEST_DONE_FIRST)
    List<FeedCursor> findProfileKeysBefore(Integer viewerId, Integer ownerId, Instant completedAt, Long routeId,
            Limit limit);

    @Query("""
            select new com.mdzvtt.shmap.route.ProfileRouteStats(
                count(r),
                coalesce(sum(case when r.pathStatus = com.mdzvtt.shmap.route.PathStatus.READY
                                  then r.path.distanceMeters else 0 end), 0))
            from Route r
            where
            """ + RouteQueries.ON_PROFILE)
    ProfileRouteStats findProfileStats(Integer viewerId, Integer ownerId);

    @Query("""
            select count(p) from Route r
            join r.participants p
            where r.completion.finishedOn is not null
              and exists (select 1 from r.participants me where me.id = :userId)
            group by r.id
            order by count(p) desc
            """)
    List<Long> findCrewSizes(Integer userId, Limit limit);

    @EntityGraph(attributePaths = { "participants", "stops" })
    List<Route> findWithParticipantsAndStopsByIdIn(Collection<Long> ids);
}
