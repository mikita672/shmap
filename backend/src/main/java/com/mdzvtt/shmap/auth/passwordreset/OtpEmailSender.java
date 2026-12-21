package com.mdzvtt.shmap.auth.passwordreset;

public interface OtpEmailSender {
    void sendOtpEmail(String recipientEmail, String otp) throws Exception;
}
