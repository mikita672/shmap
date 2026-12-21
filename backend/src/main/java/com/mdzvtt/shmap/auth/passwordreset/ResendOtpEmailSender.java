package com.mdzvtt.shmap.auth.passwordreset;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

import com.resend.Resend;
import com.resend.services.emails.model.CreateEmailOptions;

@Service
@Profile("!e2e")
public class ResendOtpEmailSender implements OtpEmailSender {
    private final Resend resend;

    public ResendOtpEmailSender(Resend resend) {
        this.resend = resend;
    }

    @Override
    public void sendOtpEmail(String recipientEmail, String otp) throws Exception {
        CreateEmailOptions options = CreateEmailOptions.builder()
                .from("No Reply <no-reply@shmap.dev>")
                .to(recipientEmail)
                .subject("Your Password Reset Code")
                .text("Your password reset code is: " + otp + ". It expires in 15 minutes")
                .build();

        try {
            resend.emails().send(options);
        } catch (Exception e) {
            throw new Exception("Failed to send otp code");
        }
    }
}
