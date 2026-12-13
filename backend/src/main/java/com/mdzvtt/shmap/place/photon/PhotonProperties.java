package com.mdzvtt.shmap.place.photon;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("place.photon")
public record PhotonProperties(@NotBlank String apiKey) {
}
