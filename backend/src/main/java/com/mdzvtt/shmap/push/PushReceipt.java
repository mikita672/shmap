package com.mdzvtt.shmap.push;

public sealed interface PushReceipt {
    String ticketId();

    record Delivered(String ticketId) implements PushReceipt {
    }

    record DeviceNotRegistered(String ticketId) implements PushReceipt {
    }

    record CredentialsRejected(String ticketId, String error, String message) implements PushReceipt {
    }

    record Failed(String ticketId, String error, String message) implements PushReceipt {
    }
}
