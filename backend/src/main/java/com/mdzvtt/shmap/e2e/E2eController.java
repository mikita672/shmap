package com.mdzvtt.shmap.e2e;

import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/e2e")
@Profile("e2e")
@RequiredArgsConstructor
public class E2eController {
    private final RecordingOtpEmailSender otpEmailSender;

    @GetMapping("/password-reset-otp")
    public ResponseEntity<PasswordResetOtpResponse> passwordResetOtp(@RequestParam String email) {
        return otpEmailSender.lastCode(email)
                .map(otp -> ResponseEntity.ok(new PasswordResetOtpResponse(otp)))
                .orElse(ResponseEntity.notFound().build());
    }

    public record PasswordResetOtpResponse(String otp) {
    }
}
