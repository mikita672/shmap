package com.mdzvtt.shmap.chat;

import com.mdzvtt.shmap.block.UserBlockRepository;
import com.mdzvtt.shmap.chat.dto.ChatMessageResponse;
import com.mdzvtt.shmap.chat.dto.ChatResponse;
import com.mdzvtt.shmap.chat.dto.ChatSummaryResponse;
import com.mdzvtt.shmap.chat.dto.ChatUnreadCountResponse;
import com.mdzvtt.shmap.chat.dto.MessageRouteResponse;
import com.mdzvtt.shmap.exception.ChatMessageNotFoundException;
import com.mdzvtt.shmap.exception.GroupWithoutMembersException;
import com.mdzvtt.shmap.exception.NotFriendsException;
import com.mdzvtt.shmap.exception.NotGroupChatException;
import com.mdzvtt.shmap.exception.SelfChatException;
import com.mdzvtt.shmap.exception.UserNotFoundException;
import com.mdzvtt.shmap.friend.FriendshipRepository;
import com.mdzvtt.shmap.place.PlaceSnapshot;
import com.mdzvtt.shmap.place.dto.PlaceResponse;
import com.mdzvtt.shmap.route.Route;
import com.mdzvtt.shmap.route.RouteRepository;
import com.mdzvtt.shmap.storage.StorageService;
import com.mdzvtt.shmap.user.User;
import com.mdzvtt.shmap.user.UserRepository;
import com.mdzvtt.shmap.user.dto.UserSummaryResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiFunction;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ChatService {
    private static final Limit PAGE_SIZE = Limit.of(30);

    private final ChatRepository chatRepository;
    private final ChatMemberRepository chatMemberRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final UserRepository userRepository;
    private final FriendshipRepository friendshipRepository;
    private final UserBlockRepository userBlockRepository;
    private final RouteRepository routeRepository;
    private final StorageService storageService;
    private final ChatAccess chatAccess;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    public ChatResponse openDirect(Integer userId, Integer otherUserId) {
        if (userId.equals(otherUserId)) {
            throw new SelfChatException();
        }

        userRepository.findAllByIdForUpdate(List.of(userId, otherUserId));

        User other = userRepository.findById(otherUserId).orElseThrow(UserNotFoundException::new);

        if (userBlockRepository.existsBetween(userId, otherUserId)) {
            throw new UserNotFoundException();
        }

        Chat chat = chatRepository
                .findByDirectUserLowIdAndDirectUserHighId(Math.min(userId, otherUserId),
                        Math.max(userId, otherUserId))
                .orElseGet(() -> startDirect(userId, other));

        return toResponse(chat, userId);
    }

    @Transactional
    public ChatResponse createGroup(Integer userId, String name, Set<Integer> memberIds) {
        Set<Integer> otherIds = new LinkedHashSet<>(memberIds);
        otherIds.remove(userId);
        if (otherIds.isEmpty()) {
            throw new GroupWithoutMembersException();
        }

        List<User> others = findUsers(otherIds);
        requireFriends(userId, otherIds);

        Chat chat = chatRepository.save(Chat.group(name));
        List<ChatMember> members = new ArrayList<>();
        members.add(new ChatMember(chat, userRepository.getReferenceById(userId)));
        for (User other : others) {
            members.add(new ChatMember(chat, other));
        }
        chatMemberRepository.saveAll(members);
        Set<Integer> recipientIds = new LinkedHashSet<>(otherIds);
        recipientIds.add(userId);
        eventPublisher.publishEvent(new ChatChanged(chat.getId(), recipientIds));
        eventPublisher.publishEvent(new ChatMembersAdded(chat.getId(), userId, otherIds));

        return toResponse(chat, userId);
    }

    @Transactional
    public ChatResponse addMembers(Integer userId, Long chatId, Set<Integer> userIds) {
        chatAccess.lock(chatId);
        Chat chat = findGroupChat(userId, chatId);

        Set<Integer> newIds = new LinkedHashSet<>(userIds);
        newIds.removeAll(chatMemberRepository.findUserIdsByChatId(chatId));

        List<User> newUsers = findUsers(newIds);
        requireFriends(userId, newIds);

        Long latestMessageId = chatMessageRepository.findLatestId(chatId);
        List<ChatMember> newMembers = newUsers.stream()
                .map(user -> new ChatMember(chat, user, latestMessageId))
                .toList();
        chatMemberRepository.saveAll(newMembers);
        eventPublisher.publishEvent(new ChatChanged(chatId, chatMemberRepository.findUserIdsByChatId(chatId)));
        if (!newIds.isEmpty()) {
            eventPublisher.publishEvent(new ChatMembersAdded(chatId, userId, newIds));
        }

        return toResponse(chat, userId);
    }

    @Transactional
    public void leave(Integer userId, Long chatId) {
        chatAccess.lock(chatId);
        Chat chat = findGroupChat(userId, chatId);
        chatMemberRepository.deleteByChatIdAndUserId(chatId, userId);

        if (!chatMemberRepository.existsByChatId(chatId)) {
            routeRepository.lockByChatId(chatId);
            routeRepository.deletePlannedByChatId(chatId);
            chatRepository.delete(chat);
        } else {
            eventPublisher.publishEvent(new ChatChanged(chatId, chatMemberRepository.findUserIdsByChatId(chatId)));
        }
    }

    @Transactional(readOnly = true)
    public List<ChatSummaryResponse> getChats(Integer userId) {
        List<ChatListRow> rows = chatRepository.findMyChats(userId);
        if (rows.isEmpty()) {
            return List.of();
        }

        List<Long> chatIds = rows.stream().map(row -> row.chat().getId()).toList();
        Map<Long, List<Integer>> memberIds = chatMemberRepository.findOtherMemberIds(chatIds, userId).stream()
                .collect(Collectors.groupingBy(row -> row.chatId(),
                        Collectors.mapping(row -> row.userId(), Collectors.toList())));

        return rows.stream()
                .map(row -> toSummaryResponse(row, userId,
                        memberIds.getOrDefault(row.chat().getId(), List.of())))
                .toList();
    }

    @Transactional(readOnly = true)
    public ChatUnreadCountResponse countUnread(Integer userId) {
        return new ChatUnreadCountResponse(chatMessageRepository.countUnread(userId));
    }

    @Transactional(readOnly = true)
    public ChatResponse getChat(Integer userId, Long chatId) {
        return toResponse(chatAccess.findForMember(userId, chatId), userId);
    }

    @Transactional(readOnly = true)
    public List<ChatMessageResponse> getMessages(Integer userId, Long chatId, Long before) {
        chatAccess.findForMember(userId, chatId);
        List<ChatMessage> messages = before == null
                ? chatMessageRepository.findByChatIdOrderByIdDesc(chatId, PAGE_SIZE)
                : chatMessageRepository.findByChatIdAndIdLessThanOrderByIdDesc(chatId, before, PAGE_SIZE);
        return messages.stream()
                .map(this::toMessageResponse)
                .toList();
    }

    @Transactional
    public ChatMessageResponse sendText(Integer userId, Long chatId, String text, UUID clientId) {
        return post(userId, chatId, clientId, (chat, sender) -> ChatMessage.text(chat, sender, text, clientId));
    }

    @Transactional
    public ChatMessageResponse sendPlace(Integer userId, Long chatId, PlaceSnapshot place, UUID clientId) {
        return post(userId, chatId, clientId, (chat, sender) -> ChatMessage.place(chat, sender, place, clientId));
    }

    @Transactional
    public ChatMessageResponse sendRoute(Integer userId, Long chatId, Route route, String text) {
        return post(userId, chatId, null, (chat, sender) -> ChatMessage.route(chat, sender, route, text));
    }

    private ChatMessageResponse post(Integer userId, Long chatId, UUID clientId,
            BiFunction<Chat, User, ChatMessage> create) {
        chatAccess.lock(chatId);
        Chat chat = chatAccess.findForMember(userId, chatId);
        if (clientId != null) {
            var sent = chatMessageRepository.findByChatIdAndSenderIdAndClientId(chatId, userId, clientId);
            if (sent.isPresent()) {
                return toMessageResponse(sent.get());
            }
        }
        if (!chatAccess.canSend(chat, userId)) {
            throw new NotFriendsException("You can only message friends");
        }
        User sender = userRepository.getReferenceById(userId);
        ChatMessage message = chatMessageRepository.save(create.apply(chat, sender));
        ChatMessageResponse response = toMessageResponse(message);
        eventPublisher
                .publishEvent(new ChatMessageSent(chatId, chatMemberRepository.findUserIdsByChatId(chatId), response));
        advanceReadPosition(chatId, userId, message.getId());
        return response;
    }

    @Transactional
    public void markRead(Integer userId, Long chatId, Long messageId) {
        chatAccess.findForMember(userId, chatId);
        if (!chatMessageRepository.existsByIdAndChatId(messageId, chatId)) {
            throw new ChatMessageNotFoundException();
        }
        advanceReadPosition(chatId, userId, messageId);
    }

    private void advanceReadPosition(Long chatId, Integer userId, Long messageId) {
        userRepository.findAllByIdForUpdate(List.of(userId));
        if (chatMemberRepository.markRead(chatId, userId, messageId) == 0) {
            return;
        }
        long unreadCount = chatMessageRepository.countByChatIdAndIdGreaterThanAndSenderIdNot(chatId, messageId, userId);
        long totalUnreadCount = chatMessageRepository.countUnread(userId);
        eventPublisher.publishEvent(new ChatRead(chatId, userId, messageId, unreadCount, totalUnreadCount));
    }

    private Chat findGroupChat(Integer userId, Long chatId) {
        Chat chat = chatAccess.findForMember(userId, chatId);
        if (chat.getType() != ChatType.GROUP) {
            throw new NotGroupChatException();
        }
        return chat;
    }

    private List<User> findUsers(Set<Integer> ids) {
        List<User> users = userRepository.findAllById(ids);
        if (users.size() != ids.size()) {
            throw new UserNotFoundException();
        }
        return users;
    }

    private void requireFriends(Integer userId, Set<Integer> ids) {
        if (!friendshipRepository.findFriendIdsAmong(userId, ids).containsAll(ids)) {
            throw new NotFriendsException("You can only add friends to a group");
        }
    }

    private Chat startDirect(Integer userId, User other) {
        if (!friendshipRepository.existsByUserIdAndFriendId(userId, other.getId())) {
            throw new NotFriendsException();
        }
        return createDirect(userRepository.getReferenceById(userId), other);
    }

    private Chat createDirect(User user, User other) {
        Chat chat = chatRepository.save(Chat.direct(user, other));
        chatMemberRepository.saveAll(List.of(
                new ChatMember(chat, user),
                new ChatMember(chat, other)));
        return chat;
    }

    private ChatResponse toResponse(Chat chat, Integer userId) {
        List<UserSummaryResponse> members = chatMemberRepository.findOtherMembers(chat.getId(), userId).stream()
                .map(this::toSummary)
                .toList();
        return new ChatResponse(chat.getId(), chat.getType(), chat.getName(), members,
                chatAccess.canSend(chat, userId), chatMemberRepository.findLastReadMessageId(chat.getId(), userId));
    }

    private ChatSummaryResponse toSummaryResponse(ChatListRow row, Integer userId, List<Integer> memberIds) {
        Chat chat = row.chat();
        User otherUser = null;
        if (chat.getType() == ChatType.DIRECT) {
            otherUser = row.directUserLow().getId().equals(userId)
                    ? row.directUserHigh()
                    : row.directUserLow();
        }
        ChatMessage lastMessage = row.lastMessage();
        return new ChatSummaryResponse(
                chat.getId(),
                chat.getType(),
                chat.getName(),
                otherUser == null ? null : toSummary(otherUser),
                lastMessage == null ? null : toMessageResponse(lastMessage, row.lastMessageSender()),
                row.unreadCount(),
                memberIds);
    }

    private ChatMessageResponse toMessageResponse(ChatMessage message) {
        return toMessageResponse(message, message.getSender());
    }

    private ChatMessageResponse toMessageResponse(ChatMessage message, User sender) {
        return new ChatMessageResponse(
                message.getId(),
                toSummary(sender),
                message.getType(),
                message.getText(),
                PlaceResponse.from(message.getPlace()),
                MessageRouteResponse.from(message),
                message.getCreatedAt(),
                message.getClientId());
    }

    private UserSummaryResponse toSummary(User user) {
        return UserSummaryResponse.from(user, storageService.publicUrl(user.getAvatarKey()));
    }
}
