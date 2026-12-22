package com.mdzvtt.shmap.auth;

import java.util.Locale;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.mdzvtt.shmap.user.Role;
import com.mdzvtt.shmap.user.User;
import com.mdzvtt.shmap.user.UserRegistered;
import com.mdzvtt.shmap.user.UserRepository;

@Service
public class GoogleAuthService {
    private static final int MIN_USERNAME_LENGTH = 3;
    private static final int MAX_USERNAME_LENGTH = 30;

    private final UserRepository userRepository;
    private final AuthenticationService authenticationService;
    private final PasswordEncoder passwordEncoder;
    private final ApplicationEventPublisher eventPublisher;

    public GoogleAuthService(UserRepository userRepository, AuthenticationService authenticationService,
            PasswordEncoder passwordEncoder, ApplicationEventPublisher eventPublisher) {
        this.userRepository = userRepository;
        this.authenticationService = authenticationService;
        this.passwordEncoder = passwordEncoder;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public AuthenticationResponse login(GoogleIdentity identity) {
        User user = userRepository.findByEmail(identity.email()).orElseGet(() -> register(identity));
        return authenticationService.issueTokens(user);
    }

    private User register(GoogleIdentity identity) {
        String username = generateUniqueUsername(identity.email());
        User newUser = User.builder()
                .firstName(identity.firstName().isEmpty() ? username : identity.firstName())
                .lastName(identity.lastName())
                .email(identity.email())
                .username(username)
                .password(passwordEncoder.encode(UUID.randomUUID().toString()))
                .role(Role.USER)
                .build();

        User savedUser = userRepository.save(newUser);
        eventPublisher.publishEvent(new UserRegistered(savedUser.getId()));
        return savedUser;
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
