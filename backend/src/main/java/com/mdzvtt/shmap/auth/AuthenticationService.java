package com.mdzvtt.shmap.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mdzvtt.shmap.configuration.JwtService;
import com.mdzvtt.shmap.exception.ApiErrorResponse;
import com.mdzvtt.shmap.exception.DuplicateEmailException;
import com.mdzvtt.shmap.exception.DuplicateUsernameException;
import com.mdzvtt.shmap.exception.ErrorCode;
import com.mdzvtt.shmap.user.Role;
import com.mdzvtt.shmap.user.User;
import com.mdzvtt.shmap.user.UserRegistered;
import com.mdzvtt.shmap.user.UserRepository;

import com.mdzvtt.shmap.token.Token;
import com.mdzvtt.shmap.token.TokenType;
import com.mdzvtt.shmap.token.TokenRepository;
import com.mdzvtt.shmap.token.TokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;

import java.io.IOException;
import java.time.Instant;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthenticationService {
    private final UserRepository repository;
    private final TokenRepository tokenRepository;
    private final TokenService tokenService;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    public AuthenticationResponse register(RegisterRequest request) {
        if (repository.findByEmail(request.email()).isPresent()) {
            throw new DuplicateEmailException("An account with this email already exists");
        }
        if (repository.findByUsername(request.username()).isPresent()) {
            throw new DuplicateUsernameException("This username is already taken");
        }

        var user = User.builder()
                .firstName(request.firstname())
                .lastName(request.lastname())
                .email(request.email())
                .username(request.username())
                .password(passwordEncoder.encode(request.password()))
                .role(Role.USER)
                .build();

        var savedUser = repository.save(user);
        eventPublisher.publishEvent(new UserRegistered(savedUser.getId()));
        var jwtToken = jwtService.generateToken(savedUser);
        var refreshToken = jwtService.generateRefreshToken(savedUser);

        saveUserToken(savedUser, jwtToken, TokenType.BEARER);
        saveUserToken(savedUser, refreshToken, TokenType.REFRESH);

        return AuthenticationResponse.builder().accessToken(jwtToken).refreshToken(refreshToken).build();
    }

    @Transactional
    public AuthenticationResponse authenticate(AuthenticationRequest request) {
        repository.findByEmailForUpdate(request.email());
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(
                        request.email(),
                        request.password()));

        var user = repository.findByEmail(request.email()).orElseThrow();

        return issueTokens(user);
    }

    public AuthenticationResponse issueTokens(User user) {
        var jwtToken = jwtService.generateToken(user);
        var refreshToken = jwtService.generateRefreshToken(user);

        tokenService.revokeAllUserTokens(user.getId());
        saveUserToken(user, jwtToken, TokenType.BEARER);
        saveUserToken(user, refreshToken, TokenType.REFRESH);

        return AuthenticationResponse.builder().accessToken(jwtToken).refreshToken(refreshToken).build();
    }

    private void saveUserToken(User user, String jwtToken, TokenType tokenType) {
        var token = Token.builder()
                .user(user)
                .token(jwtToken)
                .tokenType(tokenType)
                .expired(false)
                .revoked(false)
                .expiresAt(jwtService.extractClaim(jwtToken, claims -> claims.getExpiration()).toInstant())
                .build();

        tokenRepository.save(token);
    }

    @Transactional
    public void refreshToken(HttpServletRequest request, HttpServletResponse response) throws IOException {
        final String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
        final String refreshToken;
        final String userEmail;

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            writeErrorResponse(response, request.getRequestURI(), HttpServletResponse.SC_UNAUTHORIZED,
                    ErrorCode.UNAUTHORIZED, "Missing or invalid Authorization header");
            return;
        }

        refreshToken = authHeader.substring(7);
        try {
            userEmail = jwtService.extractUserEmail(refreshToken);
        } catch (Exception e) {
            writeErrorResponse(response, request.getRequestURI(), HttpServletResponse.SC_UNAUTHORIZED,
                    ErrorCode.INVALID_REFRESH_TOKEN, "Invalid or expired refresh token");
            return;
        }

        if (userEmail != null) {
            var user = this.repository.findByEmailForUpdate(userEmail).orElse(null);
            if (user == null) {
                writeErrorResponse(response, request.getRequestURI(), HttpServletResponse.SC_UNAUTHORIZED,
                        ErrorCode.USER_NOT_FOUND, "User not found");
                return;
            }

            var storedToken = tokenRepository.findByToken(refreshToken).orElse(null);
            if (storedToken == null || storedToken.isExpired() || storedToken.isRevoked()) {
                writeErrorResponse(response, request.getRequestURI(), HttpServletResponse.SC_UNAUTHORIZED,
                        ErrorCode.INVALID_REFRESH_TOKEN, "Refresh token is invalid or revoked");
                return;
            }

            if (storedToken.getTokenType() != TokenType.REFRESH) {
                writeErrorResponse(response, request.getRequestURI(), HttpServletResponse.SC_BAD_REQUEST,
                        ErrorCode.VALIDATION_FAILED, "Provided token is not a refresh token");
                return;
            }

            if (jwtService.isTokenValid(refreshToken, user)) {
                var authResponse = issueTokens(user);

                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                objectMapper.writeValue(response.getOutputStream(), authResponse);
            } else {
                writeErrorResponse(response, request.getRequestURI(), HttpServletResponse.SC_UNAUTHORIZED,
                        ErrorCode.INVALID_REFRESH_TOKEN, "Refresh token is invalid");
            }
        } else {
            writeErrorResponse(response, request.getRequestURI(), HttpServletResponse.SC_UNAUTHORIZED,
                    ErrorCode.INVALID_REFRESH_TOKEN, "Could not extract user from token");
        }
    }

    private void writeErrorResponse(HttpServletResponse response, String path, int status, ErrorCode code,
            String message) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        ApiErrorResponse errorResponse = ApiErrorResponse.builder()
                .timestamp(Instant.now())
                .status(status)
                .code(code)
                .message(message)
                .error(message)
                .path(path)
                .build();
        objectMapper.writeValue(response.getOutputStream(), errorResponse);
    }
}
