package com.mdzvtt.shmap.suggestion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.web.client.ResourceAccessException;

import com.mdzvtt.shmap.directions.TravelMode;
import com.mdzvtt.shmap.exception.SuggestionsUnavailableException;
import com.mdzvtt.shmap.place.PlaceCategory;
import com.mdzvtt.shmap.place.photon.PhotonApi;
import com.mdzvtt.shmap.place.photon.PhotonResponse;

class CandidateFinderTest {

        private final PhotonApi photon = mock(PhotonApi.class);
        private final CandidateFinder finder = new CandidateFinder(photon);
        private final SearchArea area = SearchArea.near(50, 20, TravelMode.WALKING);

        private static PhotonResponse.Feature feature(String type, Long id, String name, String street, String number,
                        String city) {
                return new PhotonResponse.Feature(new PhotonResponse.Geometry(List.of(20.0, 50.0)),
                                new PhotonResponse.Properties(type, id, "k", "v", null, name, street, number, null,
                                                null, null, city,
                                                null, null));
        }

        private static PhotonResponse places(String prefix, int count) {
                List<PhotonResponse.Feature> features = new ArrayList<>();
                for (int i = 0; i < count; i++) {
                        features.add(feature("N", (long) (prefix.hashCode() & 0xffff) * 1000 + i, prefix + i, null,
                                        null, null));
                }
                return new PhotonResponse(features);
        }

        @Test
        void asksNothingWithoutCategories() {
                assertThat(finder.find(area, Set.of(), Set.of())).isEmpty();
                verifyNoInteractions(photon);
        }

        @Test
        void takesTurnsBetweenCategoriesInEnumOrder() {
                when(photon.search(eq("osm.amenity.restaurant"), anyString(), anyInt(), anyString()))
                                .thenReturn(places("F", 3));
                when(photon.search(eq("osm.leisure.park,osm.leisure.garden"), anyString(), anyInt(), anyString()))
                                .thenReturn(places("P", 1));

                List<Candidate> candidates = finder.find(area, EnumSet.of(PlaceCategory.FOOD, PlaceCategory.PARKS),
                                Set.of());

                assertThat(candidates).extracting(c -> c.place().name()).containsExactly("P0", "F0", "F1", "F2");
                assertThat(candidates).extracting(Candidate::id).containsExactly("c1", "c2", "c3", "c4");
                assertThat(candidates).extracting(Candidate::category)
                                .containsExactly(PlaceCategory.PARKS, PlaceCategory.FOOD, PlaceCategory.FOOD,
                                                PlaceCategory.FOOD);
        }

        @Test
        void splitsTheFortyCandidatesAcrossCategories() {
                when(photon.search(anyString(), anyString(), anyInt(), anyString()))
                                .thenAnswer(invocation -> places(invocation.getArgument(0), invocation.getArgument(2)));

                List<Candidate> candidates = finder.find(area,
                                EnumSet.of(PlaceCategory.FOOD, PlaceCategory.PARKS, PlaceCategory.CAFES), Set.of());

                verify(photon).search(eq("osm.amenity.cafe"), anyString(), eq(14), eq("en"));
                assertThat(candidates).hasSize(CandidateFinder.MAX_CANDIDATES);
        }

        @Test
        void skipsDuplicatesAndPlacesAlreadyOnTheRoute() {
                PhotonResponse shared = new PhotonResponse(List.of(
                                feature("N", 1L, "On route", null, null, null),
                                feature("W", 2L, "Shared", null, null, null),
                                feature(null, null, "No id", null, null, null)));
                when(photon.search(anyString(), anyString(), anyInt(), anyString())).thenReturn(shared);

                List<Candidate> candidates = finder.find(area, EnumSet.of(PlaceCategory.FOOD, PlaceCategory.CAFES),
                                Set.of("N1"));

                assertThat(candidates).extracting(c -> c.place().name()).containsExactly("Shared", "No id", "No id");
        }

        @Test
        void ignoresFeaturesWithoutANameOrCoordinates() {
                when(photon.search(anyString(), anyString(), anyInt(), anyString()))
                                .thenReturn(new PhotonResponse(List.of(
                                                feature("N", 1L, "  ", null, null, null),
                                                new PhotonResponse.Feature(null, new PhotonResponse.Properties("N", 2L,
                                                                null, null, null, "No geo",
                                                                null, null, null, null, null, null, null, null)),
                                                new PhotonResponse.Feature(new PhotonResponse.Geometry(List.of(1.0)),
                                                                new PhotonResponse.Properties("N", 3L, null, null, null,
                                                                                "Half geo", null, null, null, null,
                                                                                null, null, null, null)),
                                                new PhotonResponse.Feature(
                                                                new PhotonResponse.Geometry(List.of(1.0, 2.0)), null),
                                                feature("N", 4L, " Kept ", "Main", "5", "Kraków"))));

                List<Candidate> candidates = finder.find(area, EnumSet.of(PlaceCategory.FOOD), Set.of());

                assertThat(candidates).hasSize(1);
                assertThat(candidates.getFirst().place().name()).isEqualTo("Kept");
                assertThat(candidates.getFirst().place().address()).isEqualTo("Main 5, Kraków");
                assertThat(candidates.getFirst().place().osmId()).isEqualTo("N4");
        }

        @Test
        void buildsAddressesFromWhatIsThere() {
                when(photon.search(anyString(), anyString(), anyInt(), anyString()))
                                .thenReturn(new PhotonResponse(List.of(
                                                feature("N", 1L, "A", null, "7", null),
                                                feature("N", 2L, "B", null, null, "Gdańsk"),
                                                feature("N", 3L, "C", null, null, null))));

                List<Candidate> candidates = finder.find(area, EnumSet.of(PlaceCategory.FOOD), Set.of());

                assertThat(candidates).extracting(c -> c.place().address()).containsExactly("7", "Gdańsk", null);
        }

        @Test
        void anEmptyAnswerGivesNoCandidates() {
                when(photon.search(anyString(), anyString(), anyInt(), anyString()))
                                .thenReturn(new PhotonResponse(null));

                assertThat(finder.find(area, EnumSet.of(PlaceCategory.FOOD), Set.of())).isEmpty();
        }

        @Test
        void aFailingPhotonMakesSuggestionsUnavailable() {
                when(photon.search(anyString(), anyString(), anyInt(), anyString()))
                                .thenThrow(new ResourceAccessException("down"));

                assertThatThrownBy(() -> finder.find(area, EnumSet.of(PlaceCategory.FOOD), Set.of()))
                                .isInstanceOf(SuggestionsUnavailableException.class);
        }
}
