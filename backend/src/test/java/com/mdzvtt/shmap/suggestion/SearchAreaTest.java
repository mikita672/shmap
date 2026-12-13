package com.mdzvtt.shmap.suggestion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.directions.TravelMode;
import com.mdzvtt.shmap.directions.Waypoint;

class SearchAreaTest {

    @Test
    void padsAPointByTwoKilometresWhenWalking() {
        SearchArea area = SearchArea.near(0, 0, TravelMode.WALKING);

        assertThat(area.minLatitude()).isCloseTo(-2000 / 111_320.0, within(1e-9));
        assertThat(area.maxLatitude()).isCloseTo(2000 / 111_320.0, within(1e-9));
        assertThat(area.westLongitude()).isCloseTo(-2000 / 111_320.0, within(1e-9));
        assertThat(area.eastLongitude()).isCloseTo(2000 / 111_320.0, within(1e-9));
        assertThat(area.crossesAntimeridian()).isFalse();
    }

    @Test
    void padsByTenKilometresWhenDriving() {
        SearchArea area = SearchArea.near(0, 0, TravelMode.DRIVING);

        assertThat(area.maxLatitude()).isCloseTo(10_000 / 111_320.0, within(1e-9));
    }

    @Test
    void widensLongitudePaddingAwayFromTheEquator() {
        SearchArea area = SearchArea.near(60, 10, TravelMode.WALKING);

        assertThat(area.eastLongitude() - 10).isCloseTo(2 * (area.maxLatitude() - 60), within(1e-6));
    }

    @Test
    void coversAllStops() {
        SearchArea area = SearchArea.around(List.of(new Waypoint(50, 19), new Waypoint(51, 21), new Waypoint(50.5, 20)),
                TravelMode.WALKING);

        assertThat(area.minLatitude()).isLessThan(50);
        assertThat(area.maxLatitude()).isGreaterThan(51);
        assertThat(area.westLongitude()).isLessThan(19);
        assertThat(area.eastLongitude()).isGreaterThan(21);
        assertThat(area.bboxes()).hasSize(1);
        assertThat(area.bboxes().getFirst()).startsWith(area.westLongitude() + "," + area.minLatitude() + ",");
    }

    @Test
    void splitsTheBoxAtTheAntimeridian() {
        SearchArea area = SearchArea.around(List.of(new Waypoint(-17, 179.9), new Waypoint(-17.1, -179.9)),
                TravelMode.WALKING);

        assertThat(area.crossesAntimeridian()).isTrue();
        assertThat(area.westLongitude()).isGreaterThan(179);
        assertThat(area.eastLongitude()).isLessThan(-179);
        assertThat(area.bboxes()).hasSize(2);
        assertThat(area.bboxes().get(0)).contains(",180.0,");
        assertThat(area.bboxes().get(1)).startsWith("-180.0,");
        assertThat(Math.abs(area.centre().longitude())).isCloseTo(180, within(0.2));
    }

    @Test
    void keepsLatitudesOnTheGlobe() {
        SearchArea area = SearchArea.near(89.99, 0, TravelMode.DRIVING);

        assertThat(area.maxLatitude()).isEqualTo(90);
        assertThat(area.minLatitude()).isLessThan(89.99);
        assertThat(area.westLongitude()).isBetween(-180.0, 0.0);
        assertThat(area.eastLongitude()).isBetween(0.0, 180.0);
    }

    @Test
    void measuresDistanceFromTheCentre() {
        SearchArea area = SearchArea.near(50.0, 19.0, TravelMode.WALKING);

        assertThat(area.distanceFromCentre(50.0, 19.0)).isZero();
        assertThat(area.distanceFromCentre(50.01, 19.0)).isBetween(1100, 1125);
    }

    @Test
    void needsAPoint() {
        assertThatThrownBy(() -> SearchArea.around(List.of(), TravelMode.WALKING))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
