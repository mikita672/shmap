package com.mdzvtt.shmap.place.photon;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record PhotonResponse(List<Feature> features) {

    public record Feature(Geometry geometry, Properties properties) {
    }

    public record Geometry(List<Double> coordinates) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Properties(
            @JsonProperty("osm_type") String osmType,
            @JsonProperty("osm_id") Long osmId,
            @JsonProperty("osm_key") String osmKey,
            @JsonProperty("osm_value") String osmValue,
            String type,
            String name,
            String street,
            String housenumber,
            String postcode,
            String locality,
            String district,
            String city,
            String state,
            String country) {
    }
}
