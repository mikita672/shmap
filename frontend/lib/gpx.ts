import { cleanLine } from "@/lib/clean-text";
import { toLocalDateString } from "@/lib/local-date";
import { decodePath } from "@/lib/polyline";
import type { RouteResponse, RouteStopResponse } from "@/lib/types/api";

const GPX_NAMESPACE = "http://www.topografix.com/GPX/1/1";
const MAP_DATA_OWNER = "OpenStreetMap contributors";
const MAP_DATA_LICENSE_URL = "https://www.openstreetmap.org/copyright";
const MAP_DATA_CREDIT = `Map data © ${MAP_DATA_OWNER}`;
const PATH_CREDIT = "© openrouteservice.org by HeiGIT";
const COORDINATE_DECIMALS = 6;

const HALF_CHARACTER =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const NOT_A_CHARACTER = /[\uFFFE\uFFFF]/g;
const XML_SPECIAL_CHARACTER = /[&<>"']/g;
const XML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

export function getGpxFileName(date: Date) {
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
  return `shmap_export_${toLocalDateString(date)}_${time}.gpx`;
}

export function buildGpx({ name, stops, path }: RouteResponse) {
  const hasPath = path.status === "READY";
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<gpx version="1.1" creator="Shmap" xmlns="${GPX_NAMESPACE}">`,
    ...buildMetadata(name, hasPath),
    ...stops.flatMap(buildWaypoint),
    ...(hasPath ? buildTrack(name, path.polyline) : []),
    "</gpx>",
    "",
  ].join("\n");
}

function buildMetadata(routeName: string, hasPath: boolean) {
  const credit = hasPath
    ? `${PATH_CREDIT} | ${MAP_DATA_CREDIT}`
    : MAP_DATA_CREDIT;
  return [
    "  <metadata>",
    `    <name>${toXmlText(routeName)}</name>`,
    `    <desc>${credit}</desc>`,
    `    <copyright author="${MAP_DATA_OWNER}">`,
    `      <license>${MAP_DATA_LICENSE_URL}</license>`,
    "    </copyright>",
    "  </metadata>",
  ];
}

function buildWaypoint({ place }: RouteStopResponse, index: number) {
  const address = toXmlText(place.address ?? "");
  return [
    `  <wpt ${formatPosition(place.latitude, place.longitude)}>`,
    `    <name>${toXmlText(`${index + 1}. ${place.name}`)}</name>`,
    ...(address ? [`    <desc>${address}</desc>`] : []),
    "  </wpt>",
  ];
}

function buildTrack(routeName: string, polyline: string) {
  const points = decodePath(polyline).coordinates;
  return [
    "  <trk>",
    `    <name>${toXmlText(routeName)}</name>`,
    `    <src>${PATH_CREDIT}</src>`,
    "    <trkseg>",
    ...points.map(
      ([longitude, latitude]) =>
        `      <trkpt ${formatPosition(latitude, longitude)}/>`,
    ),
    "    </trkseg>",
    "  </trk>",
  ];
}

function formatPosition(latitude: number, longitude: number) {
  const lat = latitude.toFixed(COORDINATE_DECIMALS);
  const lon = longitude.toFixed(COORDINATE_DECIMALS);
  return `lat="${lat}" lon="${lon}"`;
}

function toXmlText(text: string) {
  const allowed = text.replace(HALF_CHARACTER, "").replace(NOT_A_CHARACTER, "");
  return cleanLine(allowed).replace(
    XML_SPECIAL_CHARACTER,
    (character) => XML_ENTITIES[character],
  );
}
