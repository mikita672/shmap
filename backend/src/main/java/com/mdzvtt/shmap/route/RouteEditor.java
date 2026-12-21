package com.mdzvtt.shmap.route;

import com.mdzvtt.shmap.directions.RoutingEngine;
import com.mdzvtt.shmap.directions.RoutingRequest;
import com.mdzvtt.shmap.directions.TravelMode;
import com.mdzvtt.shmap.place.PlaceSnapshot;
import com.mdzvtt.shmap.route.dto.RouteResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class RouteEditor {
    private final RouteService routeService;
    private final RoutingEngine routingEngine;

    public RouteResponse update(Integer userId, Long routeId, String name, TravelMode travelMode) {
        routeService.update(userId, routeId, name, travelMode).ifPresent(request -> buildPath(routeId, request));
        return routeService.getRoute(userId, routeId);
    }

    public RouteResponse addStop(Integer userId, Long routeId, PlaceSnapshot place, UUID clientId) {
        routeService.addStop(userId, routeId, place, clientId).ifPresent(request -> buildPath(routeId, request));
        return routeService.getRoute(userId, routeId);
    }

    public RouteResponse removeStop(Integer userId, Long routeId, Long stopId) {
        routeService.removeStop(userId, routeId, stopId).ifPresent(request -> buildPath(routeId, request));
        return routeService.getRoute(userId, routeId);
    }

    public RouteResponse reorderStops(Integer userId, Long routeId, List<Long> stopIds) {
        routeService.reorderStops(userId, routeId, stopIds).ifPresent(request -> buildPath(routeId, request));
        return routeService.getRoute(userId, routeId);
    }

    public RouteResponse retryPath(Integer userId, Long routeId) {
        routeService.pathToRetry(userId, routeId).ifPresent(request -> buildPath(routeId, request));
        return routeService.getRoute(userId, routeId);
    }

    private void buildPath(Long routeId, RoutingRequest request) {
        routeService.savePath(routeId, request, routingEngine.route(request));
    }
}
