import React, { useEffect, useState } from 'react';
import { X, Lock, Save, ShieldCheck } from 'lucide-react';
import type { PrivatePlotMeta, PublicPlot } from '@audambar/shared';

interface PrivateMetaModalProps {
  plot: PublicPlot | null;
  meta: PrivatePlotMeta | undefined;
  onClose: () => void;
  onSave: (data: Omit<PrivatePlotMeta, 'updatedAt' | 'updatedBy'>) => Promise<void>;
  onToggleStatus: (plot: PublicPlot) => Promise<void>;
}

export function PrivateMetaModal({
  plot,
  meta,
  onClose,
  onSave,
  onToggleStatus,
}: PrivateMetaModalProps) {
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [internalPrice, setInternalPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBuyerName(meta?.buyerName ?? '');
    setBuyerPhone(meta?.buyerPhone ?? '');
    setInternalPrice(
      meta?.internalPrice !== null && meta?.internalPrice !== undefined
        ? String(meta.internalPrice)
        : ''
    );
    setNotes(meta?.notes ?? '');
  }, [plot, meta]);

  if (!plot) return null;

  const isSold = plot.status === 'sold';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedPrice = internalPrice.trim() ? Number(internalPrice.replace(/,/g, '')) : null;
      await onSave({
        plotNumber: plot.plotNumber,
        buyerName: buyerName.trim(),
        buyerPhone: buyerPhone.trim(),
        internalPrice: parsedPrice !== null && Number.isFinite(parsedPrice) ? parsedPrice : null,
        notes: notes.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-label={`Manage Plot ${plot.plotNumber}`}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-[#FAF5EB] shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#C6822A]/20 px-5 py-4">
          <div>
            <h2 className="font-brand text-xl font-bold text-[#2E1E12]">
              Plot {plot.plotNumber}
            </h2>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-[#6A4E37]">
              <Lock className="h-3.5 w-3.5 text-[#C6822A]" />
              Size locked: {plot.sizeR.toFixed(2)} R · {plot.sizeSqFt.toLocaleString('en-IN')} sq.ft · {plot.sizeSqM.toFixed(0)} sq.m
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#6A4E37] hover:bg-[#C6822A]/15"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="safe-bottom space-y-4 overflow-y-auto p-5">
          {/* Status switcher */}
          <div className="flex items-center justify-between rounded-2xl bg-white p-3.5 ring-1 ring-[#C6822A]/20">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6A4E37]">
                Public Explorer Status
              </p>
              <p className={`mt-0.5 text-sm font-bold ${isSold ? 'text-[#B9342C]' : 'text-[#8E6240]'}`}>
                {isSold ? 'Sold (Red on 3D Map)' : 'Available (Brown Soil on 3D Map)'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleStatus(plot)}
              className={`min-h-11 rounded-xl px-4 text-xs font-bold text-white shadow-sm transition active:scale-95 ${
                isSold ? 'bg-[#8E6240] hover:bg-[#734E31]' : 'bg-[#B9342C] hover:bg-[#9C2821]'
              }`}
            >
              Mark {isSold ? 'Available' : 'Sold'}
            </button>
          </div>

          {/* Read-only locked plot size notice */}
          <div className="flex items-start gap-2.5 rounded-xl bg-[#F3E5C8]/70 px-3.5 py-2.5 text-xs text-[#6A4E37]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4D17]" />
            <span>
              <strong>Survey size is permanently locked</strong> ({plot.sizeR.toFixed(2)} R) and cannot be edited here or in Firestore rules. The fields below are strictly private to admins.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#6A4E37]">
                Buyer Name (Private)
              </label>
              <input
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Optional"
                className="min-h-11 w-full rounded-xl border border-[#C6822A]/25 bg-white px-3.5 text-sm focus:border-[#C6822A] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#6A4E37]">
                Buyer Phone (Private)
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                placeholder="Optional"
                className="min-h-11 w-full rounded-xl border border-[#C6822A]/25 bg-white px-3.5 text-sm focus:border-[#C6822A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#6A4E37]">
              Internal Price (₹ — Private)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="0"
              value={internalPrice}
              onChange={(e) => setInternalPrice(e.target.value)}
              placeholder="e.g. 2400000"
              className="min-h-11 w-full rounded-xl border border-[#C6822A]/25 bg-white px-3.5 text-sm focus:border-[#C6822A] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#6A4E37]">
              Internal Notes (Private)
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Booking date, payment stage, broker name..."
              className="w-full rounded-xl border border-[#C6822A]/25 bg-white px-3.5 py-2.5 text-sm focus:border-[#C6822A] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C6822A] to-[#8C4D17] px-4 text-sm font-semibold text-white shadow transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Private Records'}
          </button>
        </form>
      </div>
    </div>
  );
}
