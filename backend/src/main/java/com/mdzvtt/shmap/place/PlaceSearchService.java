package com.mdzvtt.shmap.place;

import com.mdzvtt.shmap.exception.InvalidPlaceSearchException;
import com.mdzvtt.shmap.exception.PlaceSearchUnavailableException;
import com.mdzvtt.shmap.place.photon.PhotonApi;
import com.mdzvtt.shmap.place.photon.PhotonLimits;
import com.mdzvtt.shmap.place.photon.PhotonResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;

import java.util.List;
import java.util.function.Supplier;

@Slf4j
@Service
@RequiredArgsConstructor
public class PlaceSearchService {
    static final int MIN_QUERY_LENGTH = 2;
    private static final int REVERSE_LIMIT = 1;

    private final PhotonApi photon;

    public PhotonResponse search(String q, Double lat, Double lon, int limit, String lang) {
        String text = q.strip();
        if (text.length() < MIN_QUERY_LENGTH) {
            throw new InvalidPlaceSearchException(
                    "Search text must be at least " + MIN_QUERY_LENGTH + " characters", "q");
        }
        if ((lat == null) != (lon == null)) {
            throw new InvalidPlaceSearchException("Give both lat and lon, or neither", lat == null ? "lat" : "lon");
        }
        return call("search", () -> photon.searchText(text, lat, lon, limit, lang));
    }

    public PhotonResponse reverse(double lat, double lon, String lang) {
        return call("reverse", () -> photon.reverse(lat, lon, REVERSE_LIMIT, lang));
    }

    private PhotonResponse call(String action, Supplier<PhotonResponse> request) {
        PhotonResponse response;
        try {
            response = request.get();
        } catch (RestClientException e) {
            log.warn("photon {} failed: {}", action, e.getMessage());
            throw new PlaceSearchUnavailableException(PhotonLimits.retryAfterSeconds(e));
        }
        return response == null || response.features() == null ? new PhotonResponse(List.of()) : response;
    }
}
