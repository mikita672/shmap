package com.mdzvtt.shmap.route.dto;

import com.mdzvtt.shmap.directions.TravelMode;
import com.mdzvtt.shmap.validation.NoControlCharacters;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record CreateRouteRequest(
        @NotBlank(message = "Route name is required") @Size(max = 50, message = "Route name must be at most 50 characters") @NoControlCharacters(message = "Route name contains characters that aren't allowed") String name,
        TravelMode travelMode,

        @Size(max = 2000, message = "Message must be at most 2000 characters") @NoControlCharacters(multiline = true, message = "Message contains characters that aren't allowed") String message,

        UUID clientId) {

    public CreateRouteRequest {
        name = name == null ? null : name.strip();
        travelMode = travelMode == null ? TravelMode.WALKING : travelMode;
        message = message == null || message.isBlank() ? null : message.strip();
    }
}
