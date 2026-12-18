package com.mdzvtt.shmap.push;

import java.time.Instant;

record PendingReceipt(String ticketId, String token, Instant sentAt) {
}
