package com.mdzvtt.shmap.route;

import com.mdzvtt.shmap.chat.Chat;
import com.mdzvtt.shmap.chat.ChatChanged;
import com.mdzvtt.shmap.chat.ChatAccess;
import com.mdzvtt.shmap.chat.ChatMemberRepository;
import com.mdzvtt.shmap.chat.ChatMessageRepository;
import com.mdzvtt.shmap.chat.ChatService;
import com.mdzvtt.shmap.chat.ChatType;
import com.mdzvtt.shmap.directions.RoutingRequest;
import com.mdzvtt.shmap.directions.RoutingResult;
import com.mdzvtt.shmap.directions.TravelMode;
import com.mdzvtt.shmap.exception.ClientIdReusedException;
import com.mdzvtt.shmap.exception.NotChatMemberException;
import com.mdzvtt.shmap.exception.NotFriendsException;
import com.mdzvtt.shmap.exception.RouteNotFoundException;
import com.mdzvtt.shmap.place.PlaceCategory;
import com.mdzvtt.shmap.place.PlaceSnapshot;
import com.mdzvtt.shmap.place.dto.PlaceResponse;
import com.mdzvtt.shmap.route.dto.RouteCompletionResponse;
import com.mdzvtt.shmap.route.dto.RouteInterestResponse;
import com.mdzvtt.shmap.route.dto.RoutePathResponse;
import com.mdzvtt.shmap.route.dto.RouteResponse;
import com.mdzvtt.shmap.route.dto.RouteStopResponse;
import com.mdzvtt.shmap.route.dto.RouteSummaryResponse;
import com.mdzvtt.shmap.storage.StorageService;
import com.mdzvtt.shmap.user.User;
import com.mdzvtt.shmap.user.UserRepository;
import com.mdzvtt.shmap.user.dto.UserSummaryResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class RouteService {
    private final RouteRepository routeRepository;
    private final RouteInterestRepository routeInterestRepository;
    private final RouteRequestKeyRepository routeRequestKeyRepository;
    private final UserRepository userRepository;
    private final ChatAccess chatAccess;
    private final ChatMemberRepository chatMemberRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final ChatService chatService;
    private final StorageService storageService;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    public RouteResponse create(Integer userId, Long chatId, String name, TravelMode travelMode, String message,
            UUID clientId) {
        chatAccess.lock(chatId);
        Chat chat = chatAccess.findForMember(userId, chatId);
        if (clientId != null) {
            Optional<RouteRequestKey> used = routeRequestKeyRepository.findByUserIdAndClientId(userId, clientId);
            if (used.isPresent()) {
                return toResponse(createdBy(used.get(), chatId), userId);
            }
        }
        requireCanEdit(chat, userId);
        User creator = userRepository.getReferenceById(userId);
        Route route = routeRepository.save(new Route(chat, name, creator, travelMode));
        if (clientId != null) {
            routeRequestKeyRepository.save(new RouteRequestKey(creator, clientId, RequestKind.CREATE_ROUTE, route));
        }
        announceChanged(route);
        chatService.sendRoute(userId, chatId, route, message);
        return toResponse(route, userId);
    }

    @Transactional(readOnly = true)
    public List<RouteSummaryResponse> getRoutes(Integer userId, Long chatId) {
        chatAccess.findForMember(userId, chatId);
        return routeRepository.findSummaries(chatId).stream()
                .map(this::toSummaryResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public RouteResponse getRoute(Integer userId, Long routeId) {
        Optional<Route> asMember = routeRepository.findForMember(routeId, userId);
        if (asMember.isPresent()) {
            return toResponse(asMember.get(), userId);
        }
        Route route = routeRepository.findVisibleTo(routeId, userId).orElseThrow(RouteNotFoundException::new);
        return toResponse(route, null, false, false);
    }

    @Transactional
    public Optional<RoutingRequest> update(Integer userId, Long routeId, String name, TravelMode travelMode) {
        Route route = lockRoute(userId, routeId);
        if (name != null) {
            route.rename(name);
            chatMessageRepository.renameRoute(routeId, name);
        }
        if (travelMode != null) {
            route.changeTravelMode(travelMode);
        }
        announceChanged(route);
        return route.pathToBuild();
    }

    @Transactional
    public RouteResponse complete(Integer userId, Long routeId, LocalDate finishedOn, Set<Integer> participantIds,
            RouteVisibility visibility) {
        Route route = lockRoute(userId, routeId);
        Set<Integer> allowedIds = new HashSet<>(chatMemberRepository.findUserIdsByChatId(route.getChat().getId()));
        route.getParticipants().forEach(participant -> allowedIds.add(participant.getId()));
        if (!allowedIds.containsAll(participantIds)) {
            throw new NotChatMemberException();
        }
        route.complete(finishedOn, visibility, userRepository.findAllById(participantIds));
        announceChanged(route);
        return toResponse(route, userId);
    }

    @Transactional
    public RouteResponse reopen(Integer userId, Long routeId) {
        Route route = lockRoute(userId, routeId);
        if (route.reopen()) {
            announceChanged(route);
        }
        return toResponse(route, userId);
    }

    @Transactional
    public void delete(Integer userId, Long routeId) {
        Route route = lockRoute(userId, routeId);
        Chat chat = route.getChat();
        routeRepository.delete(route);
        eventPublisher.publishEvent(
                new RouteDeleted(chat.getId(), routeId, chatMemberRepository.findUserIdsByChatId(chat.getId())));
        announceDirectChat(chat);
    }

    @Transactional
    public RouteResponse setInterests(Integer userId, Long routeId, Set<PlaceCategory> categories) {
        Route route = lockRoute(userId, routeId);
        route.requirePlanned();
        routeInterestRepository.deleteByRouteIdAndUserId(routeId, userId);
        User user = userRepository.getReferenceById(userId);
        routeInterestRepository.saveAll(categories.stream()
                .map(category -> new RouteInterest(route, user, category))
                .toList());
        announceChanged(route);
        return toResponse(route, userId);
    }

    @Transactional
    public Optional<RoutingRequest> addStop(Integer userId, Long routeId, PlaceSnapshot place, UUID clientId) {
        Route route = lockMemberRoute(userId, routeId);
        if (clientId != null) {
            Optional<RouteRequestKey> used = routeRequestKeyRepository.findByUserIdAndClientId(userId, clientId);
            if (used.isPresent()) {
                requireStopKeyFor(used.get(), routeId);
                return Optional.empty();
            }
        }
        requireCanEdit(route.getChat(), userId);
        User addedBy = userRepository.getReferenceById(userId);
        route.addStop(new RouteStop(place, addedBy));
        if (clientId != null) {
            routeRequestKeyRepository.save(new RouteRequestKey(addedBy, clientId, RequestKind.ADD_STOP, route));
        }
        announceChanged(route);
        return route.pathToBuild();
    }

    @Transactional
    public Optional<RoutingRequest> removeStop(Integer userId, Long routeId, Long stopId) {
        Route route = lockRoute(userId, routeId);
        route.removeStop(stopId);
        announceChanged(route);
        return route.pathToBuild();
    }

    @Transactional
    public Optional<RoutingRequest> reorderStops(Integer userId, Long routeId, List<Long> stopIds) {
        Route route = lockRoute(userId, routeId);
        route.reorderStops(stopIds);
        announceChanged(route);
        return route.pathToBuild();
    }

    @Transactional
    public Optional<RoutingRequest> pathToRetry(Integer userId, Long routeId) {
        routeRepository.findByIdForUpdate(routeId).orElseThrow(RouteNotFoundException::new);
        Route route = findRoute(userId, routeId);
        PathStatus statusBefore = route.getPathStatus();
        Optional<RoutingRequest> request = route.pathToRetry();
        if (route.getPathStatus() != statusBefore) {
            announceChanged(route);
        }
        return request;
    }

    @Transactional
    public void savePath(Long routeId, RoutingRequest builtFor, RoutingResult result) {
        routeRepository.findByIdForUpdate(routeId)
                .filter(route -> route.applyPath(builtFor, result))
                .ifPresent(this::announceChanged);
    }

    public Route findEditable(Integer userId, Long routeId) {
        Route route = findRoute(userId, routeId);
        requireCanEdit(route.getChat(), userId);
        return route;
    }

    public Route lockEditable(Integer userId, Long routeId) {
        return lockRoute(userId, routeId);
    }

    private Route lockRoute(Integer userId, Long routeId) {
        Route route = lockMemberRoute(userId, routeId);
        requireCanEdit(route.getChat(), userId);
        return route;
    }

    private Route lockMemberRoute(Integer userId, Long routeId) {
        routeRepository.findByIdForUpdate(routeId).orElseThrow(RouteNotFoundException::new);
        return findRoute(userId, routeId);
    }

    private Route createdBy(RouteRequestKey key, Long chatId) {
        if (key.getKind() != RequestKind.CREATE_ROUTE) {
            throw new ClientIdReusedException();
        }
        Route route = key.getRoute();
        if (route == null) {
            throw new RouteNotFoundException();
        }
        if (route.getChat() == null || !route.getChat().getId().equals(chatId)) {
            throw new ClientIdReusedException();
        }
        return route;
    }

    private void requireStopKeyFor(RouteRequestKey key, Long routeId) {
        Route route = key.getRoute();
        if (key.getKind() != RequestKind.ADD_STOP || route == null || !route.getId().equals(routeId)) {
            throw new ClientIdReusedException();
        }
    }

    private Route findRoute(Integer userId, Long routeId) {
        return routeRepository.findForMember(routeId, userId).orElseThrow(RouteNotFoundException::new);
    }

    public void announceChanged(Route route) {
        Chat chat = route.getChat();
        Long chatId = chat == null ? null : chat.getId();
        Set<Integer> recipientIds = chat == null ? Set.of() : chatMemberRepository.findUserIdsByChatId(chatId);
        eventPublisher.publishEvent(new RouteChanged(chatId, route.getId(), recipientIds));
    }

    private void announceDirectChat(Chat chat) {
        if (chat.getType() == ChatType.DIRECT) {
            Set<Integer> memberIds = chatMemberRepository.findUserIdsByChatId(chat.getId());
            eventPublisher.publishEvent(new ChatChanged(chat.getId(), memberIds));
        }
    }

    private void requireCanEdit(Chat chat, Integer userId) {
        if (!chatAccess.canSend(chat, userId)) {
            throw new NotFriendsException("You can only plan routes with friends");
        }
    }

    private RouteResponse toResponse(Route route, Integer userId) {
        Chat chat = route.getChat();
        return toResponse(route, chat.getId(), true, chatAccess.canSend(chat, userId));
    }

    private RouteResponse toResponse(Route route, Long chatId, boolean member, boolean canEdit) {
        Predicate<User> mayShow = usersVisibleTo(route, member);
        return new RouteResponse(
                route.getId(),
                chatId,
                route.getName(),
                route.getTravelMode(),
                RoutePathResponse.from(route.getPathStatus(), route.getPath()),
                toSummaryIf(mayShow, route.getCreatedBy()),
                route.getCreatedAt(),
                route.getUpdatedAt(),
                member,
                canEdit,
                toCompletionResponse(route),
                member ? toInterestResponses(route) : List.of(),
                route.getStops().stream()
                        .map(stop -> toStopResponse(stop, mayShow))
                        .toList());
    }

    private List<RouteInterestResponse> toInterestResponses(Route route) {
        Map<User, Set<PlaceCategory>> byUser = routeInterestRepository.findForCurrentMembers(route.getId())
                .stream()
                .collect(Collectors.groupingBy(
                        RouteInterest::getUser,
                        () -> new TreeMap<>(Comparator.comparing(User::getId)),
                        Collectors.mapping(RouteInterest::getCategory,
                                Collectors.toCollection(() -> EnumSet.noneOf(PlaceCategory.class)))));
        return byUser.entrySet().stream()
                .map(entry -> new RouteInterestResponse(toSummary(entry.getKey()), List.copyOf(entry.getValue())))
                .toList();
    }

    private RouteCompletionResponse toCompletionResponse(Route route) {
        RouteCompletion completion = route.getCompletion();
        if (completion == null) {
            return null;
        }
        return new RouteCompletionResponse(
                completion.finishedOn(),
                completion.completedAt(),
                completion.visibility(),
                route.effectiveVisibility(),
                route.getParticipants().stream()
                        .sorted(Comparator.comparing(User::getId))
                        .map(this::toSummary)
                        .toList());
    }

    private RouteSummaryResponse toSummaryResponse(RouteListRow row) {
        return new RouteSummaryResponse(
                row.id(),
                row.name(),
                row.travelMode(),
                row.stopCount(),
                row.distanceMeters(),
                row.durationSeconds(),
                row.finishedOn(),
                toSummary(row.createdBy()),
                row.createdAt(),
                row.updatedAt());
    }

    private RouteStopResponse toStopResponse(RouteStop stop, Predicate<User> mayShow) {
        return new RouteStopResponse(
                stop.getId(),
                PlaceResponse.from(stop.getPlace()),
                toSummaryIf(mayShow, stop.getAddedBy()),
                stop.getCreatedAt());
    }

    private Predicate<User> usersVisibleTo(Route route, boolean member) {
        if (member) {
            return user -> true;
        }
        Set<Integer> participantIds = route.getParticipants().stream()
                .map(User::getId)
                .collect(Collectors.toSet());
        return user -> participantIds.contains(user.getId());
    }

    private UserSummaryResponse toSummaryIf(Predicate<User> mayShow, User user) {
        return mayShow.test(user) ? toSummary(user) : null;
    }

    private UserSummaryResponse toSummary(User user) {
        return UserSummaryResponse.from(user, storageService.publicUrl(user.getAvatarKey()));
    }
}
