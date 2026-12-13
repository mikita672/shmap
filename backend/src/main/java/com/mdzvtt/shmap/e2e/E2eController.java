package com.mdzvtt.shmap.e2e;

import java.time.Instant;
import java.time.LocalDateTime;

import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.mdzvtt.shmap.auth.passwordreset.PasswordResetTokenRepository;
import com.mdzvtt.shmap.user.UserIdentifiers;
import com.mdzvtt.shmap.user.UserRepository;

import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/e2e")
@Profile("e2e")
@RequiredArgsConstructor
public class E2eController {
    private final RecordingOtpEmailSender otpEmailSender;
    private final UserRepository userRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;

    @Transactional
    @PutMapping("/users/{username}/verified")
    public ResponseEntity<Void> markVerified(@PathVariable String username) {
        return userRepository.findByUsername(UserIdentifiers.normalizeUsername(username))
                .map(user -> {
                    if (user.getVerifiedAt() == null) {
                        user.setVerifiedAt(Instant.now());
                    }
                    return ResponseEntity.noContent().<Void>build();
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/password-reset-otp")
    public ResponseEntity<PasswordResetOtpResponse> passwordResetOtp(@RequestParam String email) {
        return otpEmailSender.lastCode(email)
                .map(otp -> ResponseEntity.ok(new PasswordResetOtpResponse(otp)))
                .orElse(ResponseEntity.notFound().build());
    }

    @Transactional
    @PutMapping("/password-reset-otp/expired")
    public ResponseEntity<Void> expirePasswordResetOtp(@RequestParam String email) {
        return userRepository.findByEmail(UserIdentifiers.normalizeEmail(email))
                .flatMap(passwordResetTokenRepository::findByUser)
                .map(token -> {
                    token.setExpiryDate(LocalDateTime.now().minusMinutes(1));
                    return ResponseEntity.noContent().<Void>build();
                })
                .orElse(ResponseEntity.notFound().build());
    }

    public record PasswordResetOtpResponse(String otp) {
    }
}
