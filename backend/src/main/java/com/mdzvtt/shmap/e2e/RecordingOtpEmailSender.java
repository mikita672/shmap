package com.mdzvtt.shmap.e2e;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import com.mdzvtt.shmap.auth.passwordreset.OtpEmailSender;
import com.mdzvtt.shmap.user.UserIdentifiers;

@Component
@Profile("e2e")
public class RecordingOtpEmailSender implements OtpEmailSender {
    private final Map<String, String> lastCodes = new ConcurrentHashMap<>();

    @Override
    public void sendOtpEmail(String recipientEmail, String otp) {
        lastCodes.put(UserIdentifiers.normalizeEmail(recipientEmail), otp);
    }

    public Optional<String> lastCode(String email) {
        return Optional.ofNullable(lastCodes.get(UserIdentifiers.normalizeEmail(email)));
    }
}
