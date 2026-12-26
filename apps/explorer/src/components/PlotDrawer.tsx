import React, { useState } from 'react';
import {
  X,
  MessageCircle,
  Send,
  CheckCircle2,
  MapPin,
  Ruler,
  Compass,
  Lock,
} from 'lucide-react';
import {
  buildWhatsAppLink,
  PLOT_BY_NUMBER,
  PROJECT_INFO,
  submitInquiry,
  type PublicPlot,
  type PublicSettings,
} from '@audambar/shared';

interface PlotDrawerProps {
  plot: PublicPlot | null;
  settings: PublicSettings;
  onClose: () => void;
  onFocusPlot: (plotNumber: string) => void;
}

export function PlotDrawer({ plot, settings, onClose, onFocusPlot }: PlotDrawerProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  if (!plot) return null;

  const geo = PLOT_BY_NUMBER.get(plot.plotNumber);
  const isSold = plot.status === 'sold';
  const waLink = buildWhatsAppLink(settings.whatsappNumber, plot.plotNumber);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError('Please enter your name.');
    if (phone.trim().replace(/\D/g, '').length < 8) {
      return setError('Please enter a valid mobile number.');
    }
    setSubmitting(true);
    try {
      await submitInquiry({
        plotNumber: plot.plotNumber,
        name,
        phone,
        message: message || `Inquiry for Plot ${plot.plotNumber} (${plot.sizeR.toFixed(2)} R).`,
      });
      setSubmitted(true);
      setName('');
      setPhone('');
      setMessage('');
    } catch {
      setError('Could not submit inquiry right now. Please try WhatsApp.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-20 sm:w-[360px]"
      role="dialog"
      aria-label={`Plot ${plot.plotNumber} details`}
    >
      {/* Mobile subtle backdrop tap-to-close */}
      <div
        className="fixed inset-0 -z-10 bg-black/20 sm:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="glass-cream flex max-h-[78dvh] flex-col overflow-hidden rounded-t-3xl sm:max-h-full sm:rounded-2xl">
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <span className="h-1.5 w-12 rounded-full bg-[#C6822A]/35" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#C6822A]/20 px-5 pb-3 pt-3 sm:pt-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-brand text-2xl font-bold text-[#2E1E12]">
                Plot {plot.plotNumber}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isSold
                    ? 'bg-[#B9342C]/15 text-[#9E241C]'
                    : 'bg-[#8E6240]/15 text-[#6D472A]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isSold ? 'bg-[#B9342C]' : 'bg-[#8E6240]'
                  }`}
                />
                {isSold ? 'Sold' : 'Available'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#6A4E37]">
              Survey No. {PROJECT_INFO.surveyNumber} · {PROJECT_INFO.village}, {PROJECT_INFO.taluka}
            </p>
          </div>

          <button
            onClick={onClose}
            aria-label="Close plot details"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#6A4E37] transition hover:bg-[#C6822A]/15 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="safe-bottom overflow-y-auto px-5 py-4">
          {/* Key specs */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-white/70 p-2.5 text-center ring-1 ring-[#C6822A]/15">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[#6A4E37]">
                Guntha
              </p>
              <p className="mt-0.5 text-base font-bold text-[#2E1E12]">
                {plot.sizeR.toFixed(2)} R
              </p>
            </div>
            <div className="rounded-xl bg-white/70 p-2.5 text-center ring-1 ring-[#C6822A]/15">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[#6A4E37]">
                Sq.ft
              </p>
              <p className="mt-0.5 text-base font-bold text-[#2E1E12]">
                {plot.sizeSqFt.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl bg-white/70 p-2.5 text-center ring-1 ring-[#C6822A]/15">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[#6A4E37]">
                Sq.m
              </p>
              <p className="mt-0.5 text-base font-bold text-[#2E1E12]">
                {plot.sizeSqM.toFixed(0)}
              </p>
            </div>
          </div>

          {/* Detail rows */}
          <div className="mt-3 space-y-2 rounded-xl bg-white/55 p-3 text-sm ring-1 ring-[#C6822A]/15">
            {geo && (
              <>
                <div className="flex items-center justify-between text-[#2E1E12]">
                  <span className="text-[#6A4E37]">Gross Plot Area (Usable)</span>
                  <span className="font-semibold">{geo.grossSqM.toFixed(2)} sq.m</span>
                </div>
                <div className="flex items-center justify-between text-[#2E1E12]">
                  <span className="text-[#6A4E37]">20 ft Road Share</span>
                  <span className="font-medium">{geo.roadSqM.toFixed(2)} sq.m</span>
                </div>
                <div className="flex items-center justify-between text-[#2E1E12]">
                  <span className="flex items-center gap-1.5 text-[#6A4E37]">
                    <Ruler className="h-4 w-4 text-[#C6822A]" /> Frontage × Depth
                  </span>
                  <span className="font-medium">
                    {geo.frontageM.toFixed(1)} m × {geo.depthM.toFixed(1)} m
                  </span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between text-[#2E1E12]">
              <span className="flex items-center gap-1.5 text-[#6A4E37]">
                <Compass className="h-4 w-4 text-[#C6822A]" /> Facing
              </span>
              <span className="text-right font-medium">{plot.facing}</span>
            </div>
            <div className="flex items-center justify-between text-[#2E1E12]">
              <span className="flex items-center gap-1.5 text-[#6A4E37]">
                <Lock className="h-4 w-4 text-[#C6822A]" /> Survey Record
              </span>
              <span className="font-medium">Locked · {PROJECT_INFO.pmrdaCertId}</span>
            </div>
          </div>

          <button
            onClick={() => onFocusPlot(plot.plotNumber)}
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#C6822A]/40 bg-white/75 px-4 text-sm font-semibold text-[#8C4D17] transition hover:bg-white active:scale-[0.98]"
          >
            <MapPin className="h-4 w-4" /> Zoom Camera to Plot {plot.plotNumber}
          </button>

          {/* Inquiry / WhatsApp CTA */}
          {!isSold ? (
            <div className="mt-4 border-t border-[#C6822A]/20 pt-4">
              {waLink && (
                <a
                  href={waLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mb-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1F8A4C] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#19723E] active:scale-[0.98]"
                >
                  <MessageCircle className="h-5 w-5" /> Enquire on WhatsApp
                </a>
              )}

              {submitted ? (
                <div className="rounded-xl bg-emerald-50 p-4 text-center ring-1 ring-emerald-200">
                  <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
                  <p className="mt-1.5 text-sm font-semibold text-emerald-900">
                    Inquiry received!
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-700">
                    Our Audambar team will reach out shortly about Plot {plot.plotNumber}.
                  </p>
                  <button
                    onClick={() => setSubmitted(false)}
                    className="mt-2.5 text-xs font-semibold text-emerald-800 underline"
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#8C4D17]">
                    Request Site Visit / Price
                  </p>
                  <input
                    type="text"
                    placeholder="Your Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-[#C6822A]/30 bg-white/90 px-3.5 text-sm text-[#2E1E12] placeholder-[#6A4E37]/60 focus:border-[#C6822A] focus:outline-none focus:ring-2 focus:ring-[#C6822A]/20"
                  />
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="Mobile Number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-[#C6822A]/30 bg-white/90 px-3.5 text-sm text-[#2E1E12] placeholder-[#6A4E37]/60 focus:border-[#C6822A] focus:outline-none focus:ring-2 focus:ring-[#C6822A]/20"
                  />
                  <textarea
                    rows={2}
                    placeholder={`Optional note about Plot ${plot.plotNumber}...`}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full rounded-xl border border-[#C6822A]/30 bg-white/90 px-3.5 py-2.5 text-sm text-[#2E1E12] placeholder-[#6A4E37]/60 focus:border-[#C6822A] focus:outline-none focus:ring-2 focus:ring-[#C6822A]/20"
                  />
                  {error && <p className="text-xs font-medium text-[#B9342C]">{error}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C6822A] to-[#8C4D17] px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Sending...' : 'Submit Inquiry'}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="mt-4 rounded-xl bg-[#B9342C]/10 p-3.5 text-center ring-1 ring-[#B9342C]/25">
              <p className="text-sm font-semibold text-[#9E241C]">
                This plot is already sold.
              </p>
              <p className="mt-0.5 text-xs text-[#6A4E37]">
                Tap any brown soil plot to explore available options nearby.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
