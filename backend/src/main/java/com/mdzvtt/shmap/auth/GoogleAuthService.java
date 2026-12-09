package com.mdzvtt.shmap.auth;

import java.util.Locale;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mdzvtt.shmap.user.Role;
import com.mdzvtt.shmap.user.UserRepository;
import com.mdzvtt.shmap.user.User;
import com.mdzvtt.shmap.user.UserIdentifiers;
import com.mdzvtt.shmap.user.UserNames;
import com.mdzvtt.shmap.user.UserRegistered;

import org.springframework.transaction.annotation.Transactional;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

@Service
public class GoogleAuthService {
    private static final int MIN_USERNAME_LENGTH = 3;
    private static final int MAX_USERNAME_LENGTH = 30;

    private final OkHttpClient httpClient;
    private final ObjectMapper objectMapper;
    private final UserRepository userRepository;
    private final AuthenticationService authenticationService;
    private final PasswordEncoder passwordEncoder;
    private final ApplicationEventPublisher eventPublisher;

    @Value("${app.google.client-id:}")
    private String googleClientId;

    public GoogleAuthService(OkHttpClient httpClient, ObjectMapper objectMapper, UserRepository userRepository,
            AuthenticationService authenticationService, PasswordEncoder passwordEncoder,
            ApplicationEventPublisher eventPublisher) {
        this.httpClient = httpClient;
        this.objectMapper = objectMapper;
        this.userRepository = userRepository;
        this.authenticationService = authenticationService;
        this.passwordEncoder = passwordEncoder;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public AuthenticationResponse verifyAndLogin(String idTokenString) throws Exception {
        Request request = new Request.Builder()
                .url("https://oauth2.googleapis.com/tokeninfo?id_token=" + idTokenString)
                .build();

        try (Response response = httpClient.newCall(request).execute()) {
            if (!response.isSuccessful()) {
                throw new IllegalArgumentException("Invalid Google token");
            }

            JsonNode payload = objectMapper.readTree(response.body().string());

            if (googleClientId != null && !googleClientId.isEmpty()
                    && !googleClientId.equals(payload.get("aud").asText())) {
                throw new IllegalArgumentException("Audience mismatch. Expected: " + googleClientId);
            }

            String email = UserIdentifiers.normalizeEmail(payload.path("email").asText());
            String firstName = payload.path("given_name").asText(null);
            String lastName = payload.path("family_name").asText("");

            if (firstName == null) {
                String name = payload.path("name").asText(null);
                if (name != null) {
                    String[] parts = name.split(" ", 2);
                    firstName = parts[0];
                    lastName = parts.length > 1 ? parts[1] : "";
                } else {
                    firstName = "";
                    lastName = "";
                }
            }

            final String finalFirstName = UserNames.stripAndCap(firstName);
            final String finalLastName = UserNames.stripAndCap(lastName);

            User user = userRepository.findByEmail(email).orElseGet(() -> {
                User newUser = User.builder()
                        .firstName(finalFirstName)
                        .lastName(finalLastName)
                        .email(email)
                        .username(generateUniqueUsername(email))
                        .password(passwordEncoder.encode(UUID.randomUUID().toString()))
                        .role(Role.USER)
                        .build();

                User savedUser = userRepository.save(newUser);
                eventPublisher.publishEvent(new UserRegistered(savedUser.getId()));
                return savedUser;
            });

            return authenticationService.issueTokens(user);
        }
    }

    private String generateUniqueUsername(String email) {
        String base = toUsernameBase(email);
        String candidate = base;
        int suffix = 1;

        while (userRepository.existsByUsername(candidate)) {
            String number = String.valueOf(suffix++);
            candidate = base.substring(0, Math.min(base.length(), MAX_USERNAME_LENGTH - number.length())) + number;
        }

        return candidate;
    }

    private String toUsernameBase(String email) {
        String localPart = email.substring(0, email.indexOf('@'));
        String base = localPart.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_.-]", "");

        if (base.length() < MIN_USERNAME_LENGTH) {
            base = "user" + base;
        }

        return base.substring(0, Math.min(base.length(), MAX_USERNAME_LENGTH));
    }
}
