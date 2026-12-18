"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { formatRelativeTime } from "@/lib/utils";

export interface MapDeviceMarker {
  id: string;
  deviceName: string;
  status: string;
  lastLocation: {
    latitude: number;
    longitude: number;
    accuracyMeters: number | null;
    batteryPercent: number | null;
    provider: string;
    recordedAt: string;
  } | null;
}

export function FamilyLocationMap({
  devices,
  selectedDeviceId,
}: {
  devices: MapDeviceMarker[];
  selectedDeviceId?: string | null;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [20, 0],
      zoom: 2,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const withCoords = devices.filter((d) => d.lastLocation !== null);
    if (withCoords.length === 0) return;

    const bounds: [number, number][] = [];

    for (const dev of withCoords) {
      const loc = dev.lastLocation!;
      const latLng: [number, number] = [loc.latitude, loc.longitude];
      bounds.push(latLng);

      const isSelected = selectedDeviceId && dev.id === selectedDeviceId;

      if (loc.accuracyMeters && loc.accuracyMeters > 0) {
        L.circle(latLng, {
          radius: Math.min(loc.accuracyMeters, 2000),
          color: "#2563eb",
          fillColor: "#3b82f6",
          fillOpacity: 0.12,
          weight: 1,
        }).addTo(group);
      }

      const marker = L.circleMarker(latLng, {
        radius: isSelected ? 10 : 8,
        color: "#ffffff",
        weight: 2.5,
        fillColor: dev.status === "online" ? "#16a34a" : "#2563eb",
        fillOpacity: 1,
      }).addTo(group);

      const batteryText =
        loc.batteryPercent !== null ? ` · ${loc.batteryPercent}% battery` : "";
      const accText =
        loc.accuracyMeters !== null
          ? ` (±${Math.round(loc.accuracyMeters)}m)`
          : "";
      marker.bindPopup(
        `<strong>${dev.deviceName}</strong><br/>Updated ${formatRelativeTime(loc.recordedAt)}${accText}${batteryText}`
      );
    }

    const focusDevice = selectedDeviceId
      ? withCoords.find((d) => d.id === selectedDeviceId)
      : null;

    if (focusDevice?.lastLocation) {
      map.setView(
        [focusDevice.lastLocation.latitude, focusDevice.lastLocation.longitude],
        15
      );
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    } else {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    }
  }, [devices, selectedDeviceId]);

  return (
    <div
      ref={containerRef}
      className="h-[380px] w-full rounded-xl border border-[var(--border)] z-10"
    />
  );
}
