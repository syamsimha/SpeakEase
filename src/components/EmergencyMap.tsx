import type * as LeafletTypes from 'leaflet';
import { MapPin, WifiOff } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { EmergencyLocation } from '../types';

export function EmergencyMap({
  location,
  isOnline,
}: {
  location: EmergencyLocation;
  isOnline: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletTypes.Map | null>(null);

  const hasCoords =
    location.status === 'detected' &&
    typeof location.latitude === 'number' &&
    typeof location.longitude === 'number';

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !hasCoords || !isOnline) return;

    const lat = location.latitude!;
    const lon = location.longitude!;
    let cancelled = false;

    void Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]).then(
      ([leafletMod]) => {
        if (cancelled || !containerRef.current) return;
        const L = leafletMod.default ?? leafletMod;

        if (mapRef.current) {
          mapRef.current.remove();
          mapRef.current = null;
        }

        const map = L.map(containerRef.current, {
          center: [lat, lon],
          zoom: 16,
          attributionControl: true,
        });

        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors',
        }).addTo(map);

        const marker = L.circleMarker([lat, lon], {
          radius: 10,
          color: '#b91c1c',
          fillColor: '#ef4444',
          fillOpacity: 0.9,
          weight: 3,
        }).addTo(map);

        marker.bindPopup(`Emergency GPS: ${lat.toFixed(5)}, ${lon.toFixed(5)}`).openPopup();
        mapRef.current = map;
      },
    );

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [hasCoords, isOnline, location.latitude, location.longitude]);

  if (!hasCoords) {
    return null;
  }

  if (!isOnline) {
    return (
      <div className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>
          Offline: OpenStreetMap tiles require internet, but your GPS coordinates (
          {location.latitude!.toFixed(5)}, {location.longitude!.toFixed(5)}) are saved and
          ready to share.
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--se-text-muted)]">
        <MapPin className="h-4 w-4 text-[var(--se-danger)]" aria-hidden="true" />
        <span>OpenStreetMap Live Location</span>
      </div>
      <div
        ref={containerRef}
        aria-label="OpenStreetMap emergency location map"
        className="h-56 w-full overflow-hidden rounded-2xl border-2 border-[var(--se-border)]"
      />
    </div>
  );
}
