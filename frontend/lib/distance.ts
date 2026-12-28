const EARTH_RADIUS_METERS = 6_371_000;

type Point = {
  latitude: number;
  longitude: number;
};

export function getDistanceMeters(from: Point, to: Point): number {
  const fromLatitude = toRadians(from.latitude);
  const toLatitude = toRadians(to.latitude);
  const latitudeChange = toLatitude - fromLatitude;
  const longitudeChange = toRadians(to.longitude - from.longitude);

  const haversine =
    Math.sin(latitudeChange / 2) ** 2 +
    Math.cos(fromLatitude) *
      Math.cos(toLatitude) *
      Math.sin(longitudeChange / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(haversine));
}

function toRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}
