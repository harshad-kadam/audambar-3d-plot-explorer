import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  Sun,
  Sunset,
  Moon,
  RotateCcw,
  Compass,
  Landmark,
  Route,
  Eye,
  X,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_PUBLIC_SETTINGS,
  formatPlotSize,
  isLiveFirebase,
  PROJECT_INFO,
  subscribePublicPlots,
  subscribePublicSettings,
  type PublicPlot,
  type PublicSettings,
} from '@audambar/shared';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Scene3D } from './components/Scene3D';
import { PlotDrawer } from './components/PlotDrawer';
import { LocationModal } from './components/LocationModal';
import type { CameraPresetKey, HoveredPlotInfo, StatusFilter, TimeOfDay } from './types';

export default function App() {
  const [plots, setPlots] = useState<PublicPlot[]>([]);
  const [settings, setSettings] = useState<PublicSettings>(DEFAULT_PUBLIC_SETTINGS);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('night');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedPlotNumber, setSelectedPlotNumber] = useState<string | null>(null);
  const [hoveredPlot, setHoveredPlot] = useState<HoveredPlotInfo | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [locationOpen, setLocationOpen] = useState(false);
  const [modalInitialTab, setModalInitialTab] = useState<'map' | 'highlights'>('map');
  const [cameraRequest, setCameraRequest] = useState<{
    key: CameraPresetKey | 'plot';
    plotNumber?: string;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    const u1 = subscribePublicPlots(setPlots);
    const u2 = subscribePublicSettings(setSettings);
    return () => {
      u1();
      u2();
    };
  }, []);

  const counts = useMemo(() => {
    let available = 0;
    let sold = 0;
    for (const p of plots) {
      if (p.status === 'sold') sold++;
      else available++;
    }
    return { available, sold, total: plots.length || PROJECT_INFO.totalPlots };
  }, [plots]);

  const selectedPlot = useMemo(
    () => plots.find((p) => p.plotNumber === selectedPlotNumber) ?? null,
    [plots, selectedPlotNumber]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().replace(/^plot\s*/i, '');
    if (!q) return plots.slice(0, 8);
    return plots
      .filter((p) => p.plotNumber.includes(q) || p.plotNumber.replace(/^0/, '') === q)
      .slice(0, 10);
  }, [plots, searchQuery]);

  const triggerCamera = (key: CameraPresetKey | 'plot', plotNumber?: string) => {
    setCameraRequest({ key, plotNumber, nonce: Date.now() });
  };

  const handleSelectPlot = (plotNumber: string) => {
    setSelectedPlotNumber(plotNumber);
    setHoveredPlot(null);
    setSearchOpen(false);
    setSearchQuery('');
  };

  const handleFocusPlot = (plotNumber: string) => {
    triggerCamera('plot', plotNumber);
  };

  const isNight = timeOfDay === 'night';
  const hudClass = isNight ? 'glass-dark text-[#FAF3E3]' : 'glass-cream text-[#2E1E12]';
  const mutedText = isNight ? 'text-[#E5C998]' : 'text-[#6A4E37]';

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* 3D Plot Explorer Canvas */}
      <ErrorBoundary>
        <Scene3D
          plots={plots}
          timeOfDay={timeOfDay}
          statusFilter={statusFilter}
          selectedPlotNumber={selectedPlotNumber}
          cameraRequest={cameraRequest}
          onHoverPlot={setHoveredPlot}
          onSelectPlot={handleSelectPlot}
          onBackgroundClick={() => {
            if (window.innerWidth >= 640) return;
            // On mobile, tapping empty ground dismisses open drawer cleanly
            setSelectedPlotNumber(null);
          }}
        />
      </ErrorBoundary>

      {/* Desktop Hover Tooltip (Plot Size + Available/Sold) */}
      {hoveredPlot && (
        <div
          className="pointer-events-none fixed z-30 hidden sm:block"
          style={{
            left: Math.min(window.innerWidth - 220, hoveredPlot.screenX + 16),
            top: Math.max(76, hoveredPlot.screenY - 12),
          }}
        >
          <div className="glass-cream rounded-xl px-3.5 py-2.5 text-[#2E1E12]">
            <div className="flex items-center gap-2">
              <span className="font-brand text-sm font-bold">
                Plot {hoveredPlot.plotNumber}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  hoveredPlot.status === 'sold'
                    ? 'bg-[#B9342C] text-white'
                    : 'bg-[#8E6240] text-white'
                }`}
              >
                {hoveredPlot.status === 'sold' ? 'Sold' : 'Available'}
              </span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-[#6A4E37]">
              {formatPlotSize(hoveredPlot)}
            </p>
          </div>
        </div>
      )}

      {/* Top HUD Bar (Responsive & thumb-friendly on phones) */}
      <header className="safe-top pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-3 sm:px-4">
        {/* Brand Badge */}
        <div
          className={`${hudClass} pointer-events-auto flex items-center gap-2.5 rounded-2xl px-3 py-2 sm:px-4`}
        >
          <img
            src="/brand/audambar-emblem.png"
            alt="Audambar Logo"
            className="h-9 w-9 shrink-0 rounded-lg object-contain sm:h-10 sm:w-10"
          />
          <div className="leading-tight">
            <h1 className="font-brand text-sm font-bold tracking-wide sm:text-base">
              {PROJECT_INFO.name}
            </h1>
            <p className={`text-[10px] font-medium sm:text-[11px] ${mutedText}`}>
              Survey No. {PROJECT_INFO.surveyNumber} · Maan, Pune
            </p>
          </div>
        </div>

        {/* Right Controls: Live Counter + Search + Location */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          {/* Desktop live availability pill */}
          <div
            className={`${hudClass} hidden items-center gap-3 rounded-2xl px-3.5 py-2 text-xs font-semibold md:flex`}
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#8E6240]" />
              {counts.available} Available
            </span>
            <span className="h-3.5 w-px bg-[#C6822A]/30" />
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#B9342C]" />
              {counts.sold} Sold
            </span>
            {!isLiveFirebase() && (
              <span
                title="Running in local sync mode until Firebase env keys are added"
                className="rounded-md bg-[#C6822A]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#C6822A]"
              >
                DEMO
              </span>
            )}
          </div>

          <button
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search plot number"
            className={`${hudClass} flex h-11 w-11 items-center justify-center rounded-2xl transition active:scale-95`}
          >
            <Search className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>

          <button
            onClick={() => {
              setModalInitialTab('highlights');
              setLocationOpen(true);
            }}
            aria-label="Open project highlights and distances"
            className={`${hudClass} flex h-11 items-center gap-1.5 rounded-2xl px-3 text-xs font-semibold transition active:scale-95 sm:px-3.5`}
          >
            <Sparkles className="h-4 w-4 text-[#C6822A]" />
            <span className="hidden sm:inline">Highlights</span>
          </button>

          <button
            onClick={() => {
              setModalInitialTab('map');
              setLocationOpen(true);
            }}
            aria-label="Open Google Maps location and directions"
            className={`${hudClass} flex h-11 items-center gap-1.5 rounded-2xl px-3 text-xs font-semibold transition active:scale-95 sm:px-3.5`}
          >
            <MapPin className="h-4 w-4 text-[#C6822A]" />
            <span className="hidden sm:inline">Location</span>
          </button>
        </div>
      </header>

      {/* Mobile compact availability strip right under top bar */}
      {!selectedPlot && (
        <div className="pointer-events-none fixed left-3 right-3 top-[68px] z-20 flex items-center justify-center md:hidden">
          <div
            className={`${hudClass} pointer-events-auto inline-flex items-center gap-2.5 rounded-full px-3 py-1 text-[11px] font-semibold`}
          >
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#8E6240]" />
              {counts.available} Avail.
            </span>
            <span className="h-3 w-px bg-[#C6822A]/30" />
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#B9342C]" />
              {counts.sold} Sold
            </span>
            {!isLiveFirebase() && (
              <span className="rounded bg-[#C6822A]/20 px-1 text-[9px] font-bold text-[#C6822A]">
                DEMO
              </span>
            )}
          </div>
        </div>
      )}

      {/* Plot Search Popover */}
      {searchOpen && (
        <div className="fixed inset-x-3 top-20 z-30 sm:inset-x-auto sm:right-4 sm:top-20 sm:w-72">
          <div className="glass-cream overflow-hidden rounded-2xl p-3">
            <div className="flex items-center gap-2 rounded-xl bg-white/90 px-3 py-2 ring-1 ring-[#C6822A]/30">
              <Search className="h-4 w-4 text-[#8C4D17]" />
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                placeholder="Search Plot # (01–84)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-sm text-[#2E1E12] placeholder-[#6A4E37]/60 focus:outline-none"
              />
              <button
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="p-0.5 text-[#6A4E37]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-2 max-h-56 space-y-1 overflow-y-auto">
              {searchResults.map((p) => (
                <button
                  key={p.plotNumber}
                  onClick={() => {
                    handleSelectPlot(p.plotNumber);
                    handleFocusPlot(p.plotNumber);
                  }}
                  className="flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition hover:bg-[#C6822A]/12 active:scale-[0.99]"
                >
                  <div>
                    <span className="font-semibold text-[#2E1E12]">
                      Plot {p.plotNumber}
                    </span>
                    <span className="ml-2 text-xs text-[#6A4E37]">
                      {p.sizeR.toFixed(2)} R
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      p.status === 'sold'
                        ? 'bg-[#B9342C]/15 text-[#9E241C]'
                        : 'bg-[#8E6240]/15 text-[#6D472A]'
                    }`}
                  >
                    {p.status === 'sold' ? 'Sold' : 'Available'}
                  </span>
                </button>
              ))}
              {searchResults.length === 0 && (
                <p className="py-4 text-center text-xs text-[#6A4E37]">
                  No matching plots found.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Dock: Camera Presets + Lighting Toggle + Status Filter (scrollable on narrow phones!) */}
      {!selectedPlot && (
        <nav
          aria-label="3D explorer controls"
          className="safe-bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-3"
        >
          {/* Status filter chips */}
          <div
            className={`${hudClass} pointer-events-auto inline-flex items-center gap-1 rounded-full p-1 text-xs font-semibold`}
          >
            {(['all', 'available', 'sold'] as StatusFilter[]).map((f) => {
              const active = statusFilter === f;
              return (
                <button
                  key={f}
                  onClick={() => setStatusFilter(f)}
                  className={`min-h-8 rounded-full px-3 capitalize transition ${
                    active
                      ? f === 'sold'
                        ? 'bg-[#B9342C] text-white'
                        : f === 'available'
                          ? 'bg-[#8E6240] text-white'
                          : 'bg-[#C6822A] text-white'
                      : 'hover:bg-[#C6822A]/15'
                  }`}
                >
                  {f}
                </button>
              );
            })}
          </div>

          {/* Primary camera & lighting pill bar */}
          <div
            className={`${hudClass} no-scrollbar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl p-1.5`}
          >
            <button
              onClick={() => triggerCamera('overview')}
              className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition hover:bg-[#C6822A]/15 active:scale-95"
            >
              <Eye className="h-4 w-4 text-[#C6822A]" /> Bird&apos;s Eye
            </button>
            <button
              onClick={() => triggerCamera('entrance')}
              className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition hover:bg-[#C6822A]/15 active:scale-95"
            >
              <Compass className="h-4 w-4 text-[#C6822A]" /> Entrance
            </button>
            <button
              onClick={() => triggerCamera('road')}
              className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition hover:bg-[#C6822A]/15 active:scale-95"
            >
              <Route className="h-4 w-4 text-[#C6822A]" /> Spine Rd
            </button>
            <button
              onClick={() => triggerCamera('temple')}
              className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition hover:bg-[#C6822A]/15 active:scale-95"
            >
              <Landmark className="h-4 w-4 text-[#C6822A]" /> Temple
            </button>

            <span className="mx-0.5 h-6 w-px shrink-0 bg-[#C6822A]/30" />

            {/* Day / Golden-Hour / Night toggle */}
            {(
              [
                { id: 'day', icon: Sun, label: 'Day' },
                { id: 'golden', icon: Sunset, label: 'Dusk' },
                { id: 'night', icon: Moon, label: 'Night' },
              ] as const
            ).map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                onClick={() => setTimeOfDay(id)}
                title={`${label} lighting`}
                aria-label={`${label} lighting`}
                className={`flex min-h-10 shrink-0 items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition active:scale-95 ${
                  timeOfDay === id
                    ? 'bg-[#C6822A] text-white'
                    : 'hover:bg-[#C6822A]/15'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}

            <button
              onClick={() => triggerCamera('overview')}
              title="Reset view"
              aria-label="Reset camera view"
              className="flex min-h-10 w-10 shrink-0 items-center justify-center rounded-xl transition hover:bg-[#C6822A]/15 active:scale-95"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </nav>
      )}

      {/* Plot Detail Drawer (Bottom sheet on mobile, side panel on desktop) */}
      <PlotDrawer
        plot={selectedPlot}
        settings={settings}
        onClose={() => setSelectedPlotNumber(null)}
        onFocusPlot={handleFocusPlot}
      />

      {/* Google Maps Platform Location, Highlights & Distances Modal */}
      <LocationModal
        open={locationOpen}
        initialTab={modalInitialTab}
        onClose={() => setLocationOpen(false)}
      />
    </div>
  );
}
