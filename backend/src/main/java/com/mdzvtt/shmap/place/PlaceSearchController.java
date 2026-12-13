package com.mdzvtt.shmap.place;

import com.mdzvtt.shmap.place.photon.PhotonResponse;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/places")
@RequiredArgsConstructor
public class PlaceSearchController {
    private static final String LATITUDE_RANGE = "Latitude must be between -90 and 90";
    private static final String LONGITUDE_RANGE = "Longitude must be between -180 and 180";
    private static final String LIMIT_RANGE = "Limit must be between 1 and 10";
    private static final String LANGUAGES = "default|de|en|fr";
    private static final String LANGUAGE_LIST = "Language must be one of default, de, en, fr";

    private final PlaceSearchService placeSearchService;

    @GetMapping("/search")
    public PhotonResponse search(
            @RequestParam @NotBlank(message = "Search text is required") @Size(max = 200, message = "Search text must be at most 200 characters") String q,
            @RequestParam(required = false) @DecimalMin(value = "-90", message = LATITUDE_RANGE) @DecimalMax(value = "90", message = LATITUDE_RANGE) Double lat,
            @RequestParam(required = false) @DecimalMin(value = "-180", message = LONGITUDE_RANGE) @DecimalMax(value = "180", message = LONGITUDE_RANGE) Double lon,
            @RequestParam(defaultValue = "5") @Min(value = 1, message = LIMIT_RANGE) @Max(value = 10, message = LIMIT_RANGE) int limit,
            @RequestParam(defaultValue = "en") @Pattern(regexp = LANGUAGES, message = LANGUAGE_LIST) String lang) {
        return placeSearchService.search(q, lat, lon, limit, lang);
    }

    @GetMapping("/reverse")
    public PhotonResponse reverse(
            @RequestParam @DecimalMin(value = "-90", message = LATITUDE_RANGE) @DecimalMax(value = "90", message = LATITUDE_RANGE) double lat,
            @RequestParam @DecimalMin(value = "-180", message = LONGITUDE_RANGE) @DecimalMax(value = "180", message = LONGITUDE_RANGE) double lon,
            @RequestParam(defaultValue = "en") @Pattern(regexp = LANGUAGES, message = LANGUAGE_LIST) String lang) {
        return placeSearchService.reverse(lat, lon, lang);
    }
}
