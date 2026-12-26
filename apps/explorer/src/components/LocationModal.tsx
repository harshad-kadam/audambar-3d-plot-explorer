import React, { useEffect, useRef, useState } from 'react';
import { X, Navigation, MapPin, ExternalLink } from 'lucide-react';
import { GPS_COORDINATES, PROJECT_INFO } from '@audambar/shared';

interface LocationModalProps {
  open: boolean;
  onClose: () => void;
}

declare global {
  interface Window {
    google?: {
      maps: {
        Map: new (el: HTMLElement, opts: Record<string, unknown>) => unknown;
        Marker: new (opts: Record<string, unknown>) => unknown;
        Polygon: new (opts: Record<string, unknown>) => { setMap: (m: unknown) => void };
      };
    };
  }
}

export function LocationModal({ open, onClose }: LocationModalProps) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const [jsMapReady, setJsMapReady] = useState(false);

  useEffect(() => {
    if (!open || !apiKey || !mapRef.current) return;

    const initMap = () => {
      if (!window.google?.maps || !mapRef.current) return;
      const map = new window.google.maps.Map(mapRef.current, {
        center: { lat: GPS_COORDINATES.center.lat, lng: GPS_COORDINATES.center.lng },
        zoom: 17,
        mapTypeId: 'satellite',
        disableDefaultUI: false,
      });

      const boundary = [
        { lat: GPS_COORDINATES.corner1.lat, lng: GPS_COORDINATES.corner1.lng },
        { lat: GPS_COORDINATES.corner2.lat, lng: GPS_COORDINATES.corner2.lng },
        { lat: GPS_COORDINATES.corner4.lat, lng: GPS_COORDINATES.corner4.lng },
        { lat: GPS_COORDINATES.corner3.lat, lng: GPS_COORDINATES.corner3.lng },
      ];
      new window.google.maps.Polygon({
        paths: boundary,
        strokeColor: '#E5A84B',
        strokeOpacity: 0.95,
        strokeWeight: 3,
        fillColor: '#C6822A',
        fillOpacity: 0.22,
      }).setMap(map);

      new window.google.maps.Marker({
        position: { lat: GPS_COORDINATES.center.lat, lng: GPS_COORDINATES.center.lng },
        map,
        title: 'Audambar — Survey No. 77, Maan',
      });
      new window.google.maps.Marker({
        position: { lat: GPS_COORDINATES.temple.lat, lng: GPS_COORDINATES.temple.lng },
        map,
        title: 'Audambar Temple',
      });
      setJsMapReady(true);
    };

    if (window.google?.maps) {
      initMap();
      return;
    }

    const scriptId = 'audambar-gmaps-js';
    const existing = document.getElementById(scriptId);
    if (!existing) {
      const s = document.createElement('script');
      s.id = scriptId;
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
      s.async = true;
      s.defer = true;
      s.onload = initMap;
      document.head.appendChild(s);
    } else {
      existing.addEventListener('load', initMap);
    }
  }, [open, apiKey]);

  if (!open) return null;

  const siteDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${GPS_COORDINATES.corner1.lat},${GPS_COORDINATES.corner1.lng}`;
  const templeDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${GPS_COORDINATES.temple.lat},${GPS_COORDINATES.temple.lng}`;
  const embedSrc = `https://maps.google.com/maps?q=${GPS_COORDINATES.center.lat},${GPS_COORDINATES.center.lng}&z=17&t=k&output=embed`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-label="Audambar Location and Directions"
    >
      <div
        className="glass-cream flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#C6822A]/20 px-5 py-3.5">
          <div>
            <h2 className="font-brand text-lg font-bold text-[#2E1E12]">
              Location & Directions
            </h2>
            <p className="text-xs text-[#6A4E37]">
              Survey No. {PROJECT_INFO.surveyNumber}, Mouje {PROJECT_INFO.village}, Mulshi, Pune
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close location modal"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#6A4E37] hover:bg-[#C6822A]/15"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="safe-bottom overflow-y-auto p-4 sm:p-5">
          {/* Interactive Google Maps JS view when key provided, otherwise satellite embed fallback */}
          <div className="relative h-64 w-full overflow-hidden rounded-2xl border border-[#C6822A]/25 bg-[#EAE0CC] sm:h-80">
            {apiKey ? (
              <>
                <div ref={mapRef} className="h-full w-full" />
                {!jsMapReady && (
                  <div className="absolute inset-0 flex items-center justify-center text-sm text-[#6A4E37]">
                    Loading Google Maps...
                  </div>
                )}
              </>
            ) : (
              <iframe
                title="Audambar Survey No. 77 Satellite Map"
                src={embedSrc}
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <a
              href={siteDirUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C6822A] to-[#8C4D17] px-4 text-sm font-semibold text-white shadow-sm active:scale-[0.98]"
            >
              <Navigation className="h-4 w-4" /> Navigate to Entrance (18m Rd)
            </a>
            <a
              href={templeDirUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#C6822A]/40 bg-white/80 px-4 text-sm font-semibold text-[#8C4D17] active:scale-[0.98]"
            >
              <MapPin className="h-4 w-4" /> Navigate to Temple
              <ExternalLink className="h-3.5 w-3.5 opacity-70" />
            </a>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            {[
              GPS_COORDINATES.corner1,
              GPS_COORDINATES.corner2,
              GPS_COORDINATES.corner3,
              GPS_COORDINATES.corner4,
              GPS_COORDINATES.temple,
            ].map((c) => (
              <div
                key={c.label}
                className="rounded-xl bg-white/65 px-3 py-2 ring-1 ring-[#C6822A]/15"
              >
                <p className="font-semibold text-[#2E1E12]">{c.label}</p>
                <p className="font-mono text-[11px] text-[#6A4E37]">
                  {c.lat.toFixed(6)}, {c.lng.toFixed(6)}
                </p>
                <p className="text-[11px] text-[#8C4D17]">{c.plusCode}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
