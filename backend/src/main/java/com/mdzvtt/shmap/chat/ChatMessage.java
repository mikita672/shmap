package com.mdzvtt.shmap.chat;

import com.mdzvtt.shmap.place.PlaceSnapshot;
import com.mdzvtt.shmap.route.Route;
import com.mdzvtt.shmap.user.User;
import jakarta.persistence.CheckConstraint;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.EmbeddedColumnNaming;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "chat_message", indexes = {
        @Index(name = "idx_chat_message_chat_id", columnList = "chat_id, id desc"),
        @Index(name = "uk_chat_message_client_id", columnList = "chat_id, sender_id, client_id", unique = true),
        @Index(name = "idx_chat_message_route", columnList = "route_id", options = "where route_id is not null") }, check = @CheckConstraint(name = "ck_chat_message_content", constraint = """
                (type = 'TEXT' and text is not null
                    and place_name is null and place_latitude is null and place_longitude is null
                    and route_id is null and route_name is null)
                or (type = 'PLACE' and text is null
                    and place_name is not null and place_latitude is not null and place_longitude is not null
                    and route_id is null and route_name is null)
                or (type = 'ROUTE'
                    and place_name is null and place_latitude is null and place_longitude is null
                    and route_name is not null)
                """))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ChatMessage {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "chat_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Chat chat;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id")
    private User sender;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @ColumnDefault("'TEXT'")
    private ChatMessageType type;

    @Column(length = 2000)
    private String text;

    @Embedded
    @EmbeddedColumnNaming("place_%s")
    private PlaceSnapshot place;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "route_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private Route route;

    @Column(length = 50)
    private String routeName;

    @CreationTimestamp
    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(updatable = false)
    private UUID clientId;

    private ChatMessage(Chat chat, User sender, ChatMessageType type, String text, PlaceSnapshot place,
            Route route, String routeName, UUID clientId) {
        this.chat = chat;
        this.sender = sender;
        this.type = type;
        this.text = text;
        this.place = place;
        this.route = route;
        this.routeName = routeName;
        this.clientId = clientId;
    }

    public static ChatMessage text(Chat chat, User sender, String text, UUID clientId) {
        return new ChatMessage(chat, sender, ChatMessageType.TEXT, text, null, null, null, clientId);
    }

    public static ChatMessage place(Chat chat, User sender, PlaceSnapshot place, UUID clientId) {
        return new ChatMessage(chat, sender, ChatMessageType.PLACE, null, place, null, null, clientId);
    }

    public static ChatMessage route(Chat chat, User sender, Route route, String text) {
        return new ChatMessage(chat, sender, ChatMessageType.ROUTE, text, null, route, route.getName(), null);
    }
}
