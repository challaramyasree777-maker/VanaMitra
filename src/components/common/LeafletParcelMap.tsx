import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { useTranslation } from 'react-i18next';

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  label: string;
  subtitle?: string;
  approximateCircleMeters?: number;
  tone?: 'parcel' | 'facility';
}

export const LeafletParcelMap: React.FC<{
  centerLat: number;
  centerLng: number;
  zoom?: number;
  markers: MapMarkerItem[];
  onPickLocation?: (lat: number, lng: number) => void;
  heightClass?: string;
}> = ({ centerLat, centerLng, zoom = 9, markers, onPickLocation, heightClass = 'h-64' }) => {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const popupZoneText = t('map.popupZone');

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [centerLat, centerLng],
      zoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    if (onPickLocation) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onPickLocation(e.latlng.lat, e.latlng.lng);
      });
    }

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
    map.setView([centerLat, centerLng], zoom);

    markers.forEach((m) => {
      const isFacility = m.tone === 'facility';
      const circle = L.circle([m.lat, m.lng], {
        color: isFacility ? '#1565C0' : '#1B5E20',
        fillColor: isFacility ? '#1E88E5' : '#43A047',
        fillOpacity: isFacility ? 0.35 : 0.22,
        radius: m.approximateCircleMeters || (isFacility ? 450 : 2500),
      });
      circle.bindPopup(
        `<div style="font-family:sans-serif;font-size:13px;"><strong>${m.label}</strong>${
          m.subtitle ? `<br/><span>${m.subtitle}</span>` : ''
        }${isFacility ? '' : `<br/><span style="color:#526050;font-size:11px;">${popupZoneText}</span>`}</div>`
      );
      circle.addTo(group);
    });
  }, [centerLat, centerLng, zoom, markers, popupZoneText]);

  return (
    <div className="relative z-0 w-full min-w-0 rounded-xl overflow-hidden border border-[#E2DFD5]">
      <div
        ref={containerRef}
        className={`w-full ${heightClass}`}
        aria-label={t('map.ariaLabel')}
      />
      <div className="bg-[#FAF6EC] px-3 py-2 text-xs text-[#526050] border-t border-[#E2DFD5] flex flex-wrap items-center justify-between gap-2">
        <span>{t('map.privacyNote')}</span>
        {onPickLocation && <span className="font-semibold text-[#1B5E20]">{t('map.tapToPick')}</span>}
      </div>
    </div>
  );
};

