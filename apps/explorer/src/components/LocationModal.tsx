import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Navigation,
  MapPin,
  ExternalLink,
  Sparkles,
  CheckCircle2,
  Route,
} from 'lucide-react';
import {
  GPS_COORDINATES,
  NEARBY_DISTANCES,
  PROJECT_HIGHLIGHTS,
  PROJECT_INFO,
} from '@audambar/shared';

interface LocationModalProps {
  open: boolean;
  initialTab?: 'map' | 'highlights';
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

export function LocationModal({ open, initialTab = 'map', onClose }: LocationModalProps) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const [jsMapReady, setJsMapReady] = useState(false);
  const [tab, setTab] = useState<'map' | 'highlights'>(initialTab);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || tab !== 'map' || !apiKey || !mapRef.current) return;

    const initMap = () => {
      if (!window.google?.maps || !mapRef.current) return;
      const map = new window.google.maps.Map(mapRef.current, {
        center: { lat: GPS_COORDINATES.center.lat, lng: GPS_COORDINATES.center.lng },
        zoom: 16,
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
        position: { lat: GPS_COORDINATES.entrancePin.lat, lng: GPS_COORDINATES.entrancePin.lng },
        map,
        title: 'Audambar — Survey No. 77 Entrance (Thakar Nagar Rd)',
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
  }, [open, tab, apiKey]);

  if (!open) return null;

  const templeDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${GPS_COORDINATES.temple.lat},${GPS_COORDINATES.temple.lng}`;
  const embedSrc = `https://maps.google.com/maps?q=${GPS_COORDINATES.entrancePin.lat},${GPS_COORDINATES.entrancePin.lng}&z=16&t=k&output=embed`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-label="Audambar Location, Highlights and Distances"
    >
      <div
        className="glass-cream flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#C6822A]/20 px-5 py-3.5">
          <div>
            <h2 className="font-brand text-lg font-bold text-[#2E1E12]">
              Location & Highlights
            </h2>
            <p className="text-xs text-[#6A4E37]">
              Near VTP Monarque · Thakar Nagar Rd → Mahalunge–Maan Rd
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#6A4E37] hover:bg-[#C6822A]/15"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-[#C6822A]/15 bg-white/40 px-4 pt-2">
          <button
            onClick={() => setTab('map')}
            className={`flex min-h-10 items-center gap-1.5 rounded-t-xl border-b-2 px-4 text-xs font-bold transition sm:text-sm ${
              tab === 'map'
                ? 'border-[#C6822A] bg-white/80 text-[#8C4D17]'
                : 'border-transparent text-[#6A4E37] hover:text-[#2E1E12]'
            }`}
          >
            <MapPin className="h-4 w-4" /> Map & Visit
          </button>
          <button
            onClick={() => setTab('highlights')}
            className={`flex min-h-10 items-center gap-1.5 rounded-t-xl border-b-2 px-4 text-xs font-bold transition sm:text-sm ${
              tab === 'highlights'
                ? 'border-[#C6822A] bg-white/80 text-[#8C4D17]'
                : 'border-transparent text-[#6A4E37] hover:text-[#2E1E12]'
            }`}
          >
            <Sparkles className="h-4 w-4" /> Highlights & Distances
          </button>
        </div>

        {/* Body */}
        <div className="safe-bottom overflow-y-auto p-4 sm:p-5">
          {tab === 'map' ? (
            <>
              <div className="relative h-64 w-full overflow-hidden rounded-2xl border border-[#C6822A]/25 bg-[#EAE0CC] sm:h-72">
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
                  href={GPS_COORDINATES.visitUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C6822A] to-[#8C4D17] px-4 text-sm font-semibold text-white shadow-sm active:scale-[0.98]"
                >
                  <Navigation className="h-4 w-4" /> Visit Plot on Google Maps
                  <ExternalLink className="h-3.5 w-3.5 opacity-80" />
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
                  GPS_COORDINATES.entrancePin,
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
            </>
          ) : (
            <div className="space-y-4">
              {/* Project Highlights */}
              <div>
                <h3 className="font-brand mb-2.5 flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-[#8C4D17]">
                  <Sparkles className="h-4 w-4 text-[#C6822A]" /> Why Audambar (Survey No. {PROJECT_INFO.surveyNumber})
                </h3>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PROJECT_HIGHLIGHTS.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 rounded-xl bg-white/75 p-3 text-xs leading-relaxed text-[#2E1E12] ring-1 ring-[#C6822A]/15 sm:text-sm"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#C6822A]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Nearby Distances */}
              <div>
                <h3 className="font-brand mb-2.5 flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-[#8C4D17]">
                  <Route className="h-4 w-4 text-[#C6822A]" /> Key Landmark Distances
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {NEARBY_DISTANCES.map((lm) => (
                    <div
                      key={lm.name}
                      className="flex items-center justify-between gap-3 rounded-xl bg-white/75 px-3.5 py-2.5 ring-1 ring-[#C6822A]/15"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#2E1E12] sm:text-sm">
                          {lm.name}
                        </p>
                        <p className="text-[10px] font-medium uppercase tracking-wide text-[#8C4D17]">
                          {lm.category}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#F3E5C8] px-2.5 py-1 text-xs font-bold text-[#6D3B10]">
                        {lm.distance}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-[#6A4E37]">
                  Distances marked with <code className="rounded bg-white/60 px-1">~</code> are approximate driving estimates from Thakar Nagar Road, Maan.
                </p>
              </div>

              {/* Quick Visit Button inside Highlights tab too */}
              <a
                href={GPS_COORDINATES.visitUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C6822A] to-[#8C4D17] px-4 text-sm font-semibold text-white shadow-sm active:scale-[0.98]"
              >
                <Navigation className="h-4 w-4" /> Visit Audambar Site on Google Maps
                <ExternalLink className="h-3.5 w-3.5 opacity-80" />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
