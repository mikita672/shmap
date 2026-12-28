/**
 * Jest mock for @maplibre/maplibre-react-native (v11). The library ships no mock and its
 * components are native views, so each component renders a host <View> that keeps all of
 * its props. Tests can find them by testID (`maplibre.<Component>[.<id>]`) and call their
 * callbacks (onPress, onRegionDidChange, ...) directly.
 *
 * Ref methods and native managers are shared jest.fn()s, exported so tests can assert calls
 * or change results. `resetMapLibreMock()` restores the default results; test/setup.ts calls
 * it before every test.
 */
import React, { forwardRef, useImperativeHandle } from "react";
import { View, type ViewInstance } from "react-native";

type HostProps = Record<string, unknown> & {
  id?: string;
  testID?: string;
  children?: React.ReactNode;
};

export const DEFAULT_CENTER: [number, number] = [21.0122, 52.2297];
export const DEFAULT_ZOOM = 14;

export const mapRefMethods = {
  getCenter: jest.fn(),
  getZoom: jest.fn(),
  getBearing: jest.fn(),
  getPitch: jest.fn(),
  getBounds: jest.fn(),
  getViewState: jest.fn(),
  project: jest.fn(),
  unproject: jest.fn(),
  queryRenderedFeatures: jest.fn(),
  takeSnap: jest.fn(),
  showAttribution: jest.fn(),
};

export const cameraRefMethods = {
  jumpTo: jest.fn(),
  easeTo: jest.fn(),
  flyTo: jest.fn(),
  fitBounds: jest.fn(),
  zoomTo: jest.fn(),
  setStop: jest.fn(),
};

export const LocationManager = {
  getCurrentPosition: jest.fn(),
  addListener: jest.fn(),
  removeListener: jest.fn(),
  removeAllListeners: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  setMinDisplacement: jest.fn(),
  requestPermissions: jest.fn(),
};

export const StaticMapImageManager = {
  createImage: jest.fn(),
};

export const LogManager = {
  onLog: jest.fn(),
  setLogLevel: jest.fn(),
};

export function mockPosition(
  longitude = DEFAULT_CENTER[0],
  latitude = DEFAULT_CENTER[1],
) {
  return {
    coords: {
      longitude,
      latitude,
      accuracy: 5,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
    timestamp: 1_700_000_000_000,
  };
}

export function resetMapLibreMock(): void {
  mapRefMethods.getCenter.mockResolvedValue(DEFAULT_CENTER);
  mapRefMethods.getZoom.mockResolvedValue(DEFAULT_ZOOM);
  mapRefMethods.getBearing.mockResolvedValue(0);
  mapRefMethods.getPitch.mockResolvedValue(0);
  mapRefMethods.getBounds.mockResolvedValue([21.0, 52.2, 21.03, 52.25]);
  mapRefMethods.getViewState.mockResolvedValue({
    center: DEFAULT_CENTER,
    zoom: DEFAULT_ZOOM,
    bearing: 0,
    pitch: 0,
    bounds: [21.0, 52.2, 21.03, 52.25],
  });
  mapRefMethods.project.mockResolvedValue([0, 0]);
  mapRefMethods.unproject.mockResolvedValue(DEFAULT_CENTER);
  mapRefMethods.queryRenderedFeatures.mockResolvedValue([]);
  mapRefMethods.takeSnap.mockResolvedValue("file:///snapshot.png");
  mapRefMethods.showAttribution.mockResolvedValue(undefined);

  for (const method of Object.values(cameraRefMethods)) {
    method.mockReturnValue(undefined);
  }
  cameraRefMethods.setStop.mockResolvedValue(undefined);

  LocationManager.getCurrentPosition.mockResolvedValue(mockPosition());
  LocationManager.requestPermissions.mockResolvedValue(true);
  StaticMapImageManager.createImage.mockResolvedValue("file:///static-map.png");
  LogManager.onLog.mockReturnValue(undefined);
}

function testIdFor(name: string, props: HostProps): string {
  if (props.testID) return props.testID;
  return props.id ? `maplibre.${name}.${props.id}` : `maplibre.${name}`;
}

function hostComponent(name: string) {
  const Component = forwardRef<ViewInstance, HostProps>(
    function MockMapLibreComponent(props, ref) {
      return <View {...props} ref={ref} testID={testIdFor(name, props)} />;
    },
  );
  Component.displayName = name;
  return Component;
}

export const Map = forwardRef<typeof mapRefMethods, HostProps>(
  function MockMap(props, ref) {
    useImperativeHandle(ref, () => mapRefMethods);
    return <View {...props} testID={testIdFor("Map", props)} />;
  },
);

export const Camera = forwardRef<typeof cameraRefMethods, HostProps>(
  function MockCamera(props, ref) {
    useImperativeHandle(ref, () => cameraRefMethods);
    return <View {...props} testID={testIdFor("Camera", props)} />;
  },
);

export const GeoJSONSource = hostComponent("GeoJSONSource");
export const Layer = hostComponent("Layer");
export const ViewAnnotation = hostComponent("ViewAnnotation");
export const UserLocation = hostComponent("UserLocation");
export const Marker = hostComponent("Marker");
export const Images = hostComponent("Images");
export const ImageSource = hostComponent("ImageSource");
export const RasterSource = hostComponent("RasterSource");
export const VectorSource = hostComponent("VectorSource");
export const Callout = hostComponent("Callout");
