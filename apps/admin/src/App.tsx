import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  LayoutGrid,
  Inbox,
  Settings,
  Search,
  Lock,
  ExternalLink,
  CheckSquare,
  Square,
  LogOut,
  Phone,
  MessageCircle,
  Save,
  Database,
  CheckCircle2,
  Pencil,
} from 'lucide-react';
import {
  bulkUpdatePlotStatus,
  buildWhatsAppLink,
  DEFAULT_PUBLIC_SETTINGS,
  getFirebaseServices,
  isLiveFirebase,
  PROJECT_INFO,
  savePrivatePlotMeta,
  savePublicSettings,
  seedAllPlotsInFirestore,
  subscribeInquiries,
  subscribePrivatePlotMeta,
  subscribePublicPlots,
  subscribePublicSettings,
  updateInquiryStatus,
  updatePlotStatus,
  type Inquiry,
  type InquiryStatus,
  type PlotStatus,
  type PrivatePlotMeta,
  type PublicPlot,
  type PublicSettings,
} from '@audambar/shared';
import { LoginView } from './components/LoginView';
import { PrivateMetaModal } from './components/PrivateMetaModal';

type TabKey = 'plots' | 'inquiries' | 'settings';

export default function App() {
  const liveMode = isLiveFirebase();
  const [authReady, setAuthReady] = useState(!liveMode);
  const [userEmail, setUserEmail] = useState<string | null>(liveMode ? null : 'demo-admin@local');

  const [tab, setTab] = useState<TabKey>('plots');
  const [plots, setPlots] = useState<PublicPlot[]>([]);
  const [privateMeta, setPrivateMeta] = useState<Record<string, PrivatePlotMeta>>({});
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [settings, setSettings] = useState<PublicSettings>(DEFAULT_PUBLIC_SETTINGS);
  const [settingsDraft, setSettingsDraft] = useState<PublicSettings>(DEFAULT_PUBLIC_SETTINGS);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | PlotStatus>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingPlot, setEditingPlot] = useState<PublicPlot | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const explorerUrl =
    (import.meta.env.VITE_EXPLORER_URL as string | undefined) ||
    (typeof window !== 'undefined' && window.location.port === '4174'
      ? `${window.location.protocol}//${window.location.hostname}:4173`
      : 'http://localhost:5173');

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  useEffect(() => {
    const fb = getFirebaseServices();
    if (!fb) return;
    return onAuthStateChanged(fb.auth, (user) => {
      setUserEmail(user?.email ?? null);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    if (!userEmail) return;
    const u1 = subscribePublicPlots(setPlots);
    const u2 = subscribePrivatePlotMeta(setPrivateMeta);
    const u3 = subscribeInquiries(setInquiries);
    const u4 = subscribePublicSettings((s) => {
      setSettings(s);
      setSettingsDraft(s);
    });
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [userEmail]);

  const counts = useMemo(() => {
    let available = 0;
    let sold = 0;
    for (const p of plots) {
      if (p.status === 'sold') sold++;
      else available++;
    }
    const newInquiries = inquiries.filter((i) => i.status === 'new').length;
    return { available, sold, total: plots.length || PROJECT_INFO.totalPlots, newInquiries };
  }, [plots, inquiries]);

  const filteredPlots = useMemo(() => {
    const q = query.trim().replace(/^plot\s*/i, '').toLowerCase();
    return plots.filter((p) => {
      if (filter !== 'all' && p.status !== filter) return false;
      if (!q) return true;
      const meta = privateMeta[p.plotNumber];
      return (
        p.plotNumber.includes(q) ||
        p.column.includes(q) ||
        (meta?.buyerName || '').toLowerCase().includes(q)
      );
    });
  }, [plots, filter, query, privateMeta]);

  const toggleSelect = (num: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(num)) next.delete(num);
      else next.add(num);
      return next;
    });
  };

  const handleTogglePlot = async (plot: PublicPlot) => {
    const next: PlotStatus = plot.status === 'sold' ? 'available' : 'sold';
    setBusy(true);
    try {
      await updatePlotStatus(plot.plotNumber, next, userEmail || 'admin');
      if (editingPlot?.plotNumber === plot.plotNumber) {
        setEditingPlot({ ...plot, status: next });
      }
      flash(`Plot ${plot.plotNumber} marked ${next === 'sold' ? 'Sold' : 'Available'}.`);
    } catch {
      flash('Failed to update plot status. Check admin permissions.');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkStatus = async (status: PlotStatus) => {
    if (selected.size === 0) return;
    setBusy(true);
    try {
      await bulkUpdatePlotStatus(Array.from(selected), status, userEmail || 'admin');
      flash(`${selected.size} plot(s) marked ${status === 'sold' ? 'Sold' : 'Available'}.`);
      setSelected(new Set());
    } catch {
      flash('Bulk update failed. Check admin permissions.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMeta = async (data: Omit<PrivatePlotMeta, 'updatedAt' | 'updatedBy'>) => {
    await savePrivatePlotMeta(data, userEmail || 'admin');
    flash(`Private records saved for Plot ${data.plotNumber}.`);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await savePublicSettings(settingsDraft, userEmail || 'admin');
      setSettingsSaved(true);
      flash('Project settings updated.');
      setTimeout(() => setSettingsSaved(false), 2500);
    } catch {
      flash('Could not save settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedFirestore = async () => {
    if (!window.confirm('Seed all 84 locked plots as Available in Firestore? This resets existing plot statuses.')) return;
    setBusy(true);
    try {
      await seedAllPlotsInFirestore(userEmail || 'admin');
      flash('Seeded all 84 plots to Firestore.');
    } catch {
      flash('Seed failed. Ensure your admin doc is allowlisted.');
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#FAF5EB] text-sm text-[#6A4E37]">
        Checking admin session...
      </div>
    );
  }

  if (liveMode && !userEmail) {
    return <LoginView onSignedIn={(email) => setUserEmail(email)} />;
  }

  return (
    <div className="min-h-[100dvh] bg-[#FAF5EB] pb-24 md:pb-8">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#C6822A]/20 bg-[#2E1E12] text-[#FAF3E3] shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/brand/audambar-emblem.png"
              alt="Audambar"
              className="h-9 w-9 rounded-lg bg-[#FAF3E3] object-contain p-0.5"
            />
            <div className="leading-tight">
              <div className="flex items-center gap-2">
                <h1 className="font-brand text-sm font-bold tracking-wide text-[#F2C166] sm:text-base">
                  Audambar Admin
                </h1>
                {!liveMode && (
                  <span className="rounded bg-[#E5A84B]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#F2C166]">
                    LOCAL SYNC
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#E5D5B8]">
                Survey No. {PROJECT_INFO.surveyNumber} · {PROJECT_INFO.totalPlots} Plots (Sizes Locked)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={explorerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-10 items-center gap-1.5 rounded-xl bg-[#C6822A]/25 px-3 text-xs font-semibold text-[#F2C166] transition hover:bg-[#C6822A]/40"
            >
              <span className="hidden sm:inline">Open 3D Explorer</span>
              <ExternalLink className="h-4 w-4" />
            </a>
            {liveMode && (
              <button
                onClick={() => {
                  const fb = getFirebaseServices();
                  if (fb) signOut(fb.auth);
                }}
                aria-label="Sign out"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-[#FAF3E3] hover:bg-white/20"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Desktop tab nav */}
        <div className="mx-auto hidden max-w-6xl gap-1 px-4 md:flex">
          {(
            [
              { id: 'plots', label: `Plots (${counts.total})`, icon: LayoutGrid },
              {
                id: 'inquiries',
                label: counts.newInquiries ? `Inquiries (${counts.newInquiries} new)` : 'Inquiries',
                icon: Inbox,
              },
              { id: 'settings', label: 'Settings', icon: Settings },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                tab === id
                  ? 'border-[#F2C166] text-[#F2C166]'
                  : 'border-transparent text-[#E5D5B8]/80 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5">
        {!liveMode && (
          <div className="mb-4 rounded-2xl border border-[#C6822A]/30 bg-[#F3E5C8]/65 px-4 py-3 text-xs text-[#6A4E37]">
            <strong className="text-[#2E1E12]">Local Live-Sync Mode:</strong> Status changes sync instantly across open tabs with the 3D Explorer. Add your Firebase config in <code className="rounded bg-white/70 px-1">.env.local</code> to enable multi-device cloud sync & Email/Password Auth.
          </div>
        )}

        {/* KPI Cards */}
        <div className="mb-5 grid grid-cols-3 gap-2.5 sm:gap-4">
          <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-[#C6822A]/15 sm:p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6A4E37]">
              Available
            </p>
            <p className="mt-1 text-2xl font-bold text-[#8E6240] sm:text-3xl">
              {counts.available}
            </p>
          </div>
          <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-[#C6822A]/15 sm:p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6A4E37]">
              Sold
            </p>
            <p className="mt-1 text-2xl font-bold text-[#B9342C] sm:text-3xl">
              {counts.sold}
            </p>
          </div>
          <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-[#C6822A]/15 sm:p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6A4E37]">
              New Leads
            </p>
            <p className="mt-1 text-2xl font-bold text-[#C6822A] sm:text-3xl">
              {counts.newInquiries}
            </p>
          </div>
        </div>

        {/* PLOTS TAB */}
        {tab === 'plots' && (
          <section className="space-y-4">
            {/* Search & Filter */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6A4E37]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search plot # or private buyer..."
                  className="min-h-11 w-full rounded-xl border border-[#C6822A]/25 bg-white pl-10 pr-4 text-sm focus:border-[#C6822A] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1.5 rounded-xl bg-white p-1 ring-1 ring-[#C6822A]/20">
                {(['all', 'available', 'sold'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`min-h-9 flex-1 rounded-lg px-3.5 text-xs font-semibold capitalize transition sm:flex-none ${
                      filter === f
                        ? f === 'sold'
                          ? 'bg-[#B9342C] text-white'
                          : f === 'available'
                            ? 'bg-[#8E6240] text-white'
                            : 'bg-[#2E1E12] text-[#F2C166]'
                        : 'text-[#6A4E37] hover:bg-[#FAF3E3]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {/* Bulk Action Bar */}
            {selected.size > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#2E1E12] px-4 py-3 text-white shadow">
                <span className="text-sm font-semibold">
                  {selected.size} plot(s) selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={busy}
                    onClick={() => handleBulkStatus('available')}
                    className="min-h-10 rounded-xl bg-[#8E6240] px-3.5 text-xs font-bold hover:brightness-110"
                  >
                    Mark Available
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => handleBulkStatus('sold')}
                    className="min-h-10 rounded-xl bg-[#B9342C] px-3.5 text-xs font-bold hover:brightness-110"
                  >
                    Mark Sold
                  </button>
                  <button
                    onClick={() => setSelected(new Set())}
                    className="min-h-10 rounded-xl bg-white/10 px-3 text-xs"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Mobile Card List (< md) */}
            <div className="grid grid-cols-1 gap-2.5 md:hidden">
              {filteredPlots.map((p) => {
                const isSold = p.status === 'sold';
                const isSel = selected.has(p.plotNumber);
                const meta = privateMeta[p.plotNumber];
                return (
                  <div
                    key={p.plotNumber}
                    className={`rounded-2xl bg-white p-3.5 shadow-sm ring-1 transition ${
                      isSel ? 'ring-2 ring-[#C6822A]' : 'ring-[#C6822A]/15'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => toggleSelect(p.plotNumber)}
                        className="flex items-center gap-2.5 text-left"
                      >
                        {isSel ? (
                          <CheckSquare className="h-5 w-5 text-[#C6822A]" />
                        ) : (
                          <Square className="h-5 w-5 text-[#C6822A]/45" />
                        )}
                        <div>
                          <p className="font-brand text-base font-bold text-[#2E1E12]">
                            Plot {p.plotNumber}
                          </p>
                          <p className="flex items-center gap-1 text-xs text-[#6A4E37]">
                            <Lock className="h-3 w-3 text-[#C6822A]" />
                            {p.sizeR.toFixed(2)} R · {p.sizeSqFt.toLocaleString('en-IN')} sq.ft
                          </p>
                        </div>
                      </button>

                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          isSold
                            ? 'bg-[#B9342C]/15 text-[#9E241C]'
                            : 'bg-[#8E6240]/15 text-[#6D472A]'
                        }`}
                      >
                        {isSold ? 'Sold' : 'Available'}
                      </span>
                    </div>

                    {meta?.buyerName && (
                      <p className="mt-2 rounded-lg bg-[#FAF5EB] px-2.5 py-1 text-xs text-[#6A4E37]">
                        Buyer: <strong className="text-[#2E1E12]">{meta.buyerName}</strong>
                      </p>
                    )}

                    <div className="mt-3 flex gap-2">
                      <button
                        disabled={busy}
                        onClick={() => handleTogglePlot(p)}
                        className={`min-h-11 flex-1 rounded-xl text-xs font-bold text-white transition active:scale-[0.98] ${
                          isSold ? 'bg-[#8E6240]' : 'bg-[#B9342C]'
                        }`}
                      >
                        Mark {isSold ? 'Available' : 'Sold'}
                      </button>
                      <button
                        onClick={() => setEditingPlot(p)}
                        className="flex min-h-11 items-center gap-1.5 rounded-xl border border-[#C6822A]/35 px-3.5 text-xs font-semibold text-[#8C4D17]"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Details
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-[#C6822A]/15 md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#C6822A]/20 bg-[#FAF3E3] text-xs font-semibold uppercase tracking-wide text-[#6A4E37]">
                    <tr>
                      <th className="w-10 px-4 py-3">
                        <button
                          aria-label="Toggle select visible"
                          onClick={() => {
                            if (selected.size === filteredPlots.length && filteredPlots.length > 0) {
                              setSelected(new Set());
                            } else {
                              setSelected(new Set(filteredPlots.map((p) => p.plotNumber)));
                            }
                          }}
                        >
                          {selected.size > 0 && selected.size === filteredPlots.length ? (
                            <CheckSquare className="h-4 w-4 text-[#C6822A]" />
                          ) : (
                            <Square className="h-4 w-4 text-[#C6822A]/50" />
                          )}
                        </button>
                      </th>
                      <th className="px-4 py-3">Plot #</th>
                      <th className="px-4 py-3">
                        <span className="inline-flex items-center gap-1">
                          <Lock className="h-3 w-3 text-[#C6822A]" /> Locked Size
                        </span>
                      </th>
                      <th className="px-4 py-3">Side</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Private Buyer / Notes</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#C6822A]/10">
                    {filteredPlots.map((p) => {
                      const isSold = p.status === 'sold';
                      const meta = privateMeta[p.plotNumber];
                      return (
                        <tr key={p.plotNumber} className="transition hover:bg-[#FAF5EB]/70">
                          <td className="px-4 py-3">
                            <button onClick={() => toggleSelect(p.plotNumber)}>
                              {selected.has(p.plotNumber) ? (
                                <CheckSquare className="h-4 w-4 text-[#C6822A]" />
                              ) : (
                                <Square className="h-4 w-4 text-[#C6822A]/40" />
                              )}
                            </button>
                          </td>
                          <td className="font-brand px-4 py-3 font-bold text-[#2E1E12]">
                            {p.plotNumber}
                          </td>
                          <td className="px-4 py-3 text-[#6A4E37]">
                            <span className="font-semibold text-[#2E1E12]">
                              {p.sizeR.toFixed(2)} R
                            </span>{' '}
                            <span className="text-xs">
                              ({p.sizeSqFt.toLocaleString('en-IN')} sq.ft)
                            </span>
                          </td>
                          <td className="px-4 py-3 capitalize text-[#6A4E37]">{p.column}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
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
                          </td>
                          <td className="max-w-[200px] truncate px-4 py-3 text-xs text-[#6A4E37]">
                            {meta?.buyerName ? (
                              <span className="font-medium text-[#2E1E12]">
                                {meta.buyerName}
                                {meta.buyerPhone ? ` · ${meta.buyerPhone}` : ''}
                              </span>
                            ) : (
                              meta?.notes || '—'
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                disabled={busy}
                                onClick={() => handleTogglePlot(p)}
                                className={`rounded-lg px-3 py-1.5 text-xs font-bold text-white transition active:scale-95 ${
                                  isSold
                                    ? 'bg-[#8E6240] hover:bg-[#734E31]'
                                    : 'bg-[#B9342C] hover:bg-[#9C2821]'
                                }`}
                              >
                                Mark {isSold ? 'Available' : 'Sold'}
                              </button>
                              <button
                                onClick={() => setEditingPlot(p)}
                                className="rounded-lg border border-[#C6822A]/35 px-2.5 py-1.5 text-xs font-semibold text-[#8C4D17] hover:bg-[#FAF3E3]"
                              >
                                Edit Note
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* INQUIRIES TAB */}
        {tab === 'inquiries' && (
          <section className="space-y-3">
            {inquiries.length === 0 ? (
              <div className="rounded-2xl bg-white p-10 text-center shadow-sm ring-1 ring-[#C6822A]/15">
                <Inbox className="mx-auto h-10 w-10 text-[#C6822A]/50" />
                <p className="mt-2 font-semibold text-[#2E1E12]">No inquiries yet</p>
                <p className="mt-0.5 text-sm text-[#6A4E37]">
                  Leads submitted from the 3D Plot Explorer will appear here in real time.
                </p>
              </div>
            ) : (
              inquiries.map((inq) => {
                const wa = buildWhatsAppLink(inq.phone, inq.plotNumber === 'general' ? undefined : inq.plotNumber);
                return (
                  <div
                    key={inq.id}
                    className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#C6822A]/15"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#2E1E12]">{inq.name}</span>
                          <span className="rounded-full bg-[#F3E5C8] px-2 py-0.5 text-[11px] font-bold text-[#8C4D17]">
                            {inq.plotNumber === 'general' ? 'General' : `Plot ${inq.plotNumber}`}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#6A4E37]">
                          {inq.phone} · {new Date(inq.createdAt).toLocaleString('en-IN')}
                        </p>
                      </div>

                      <select
                        value={inq.status}
                        onChange={(e) =>
                          updateInquiryStatus(inq.id, e.target.value as InquiryStatus, inq.adminNotes || '')
                        }
                        className="min-h-9 rounded-lg border border-[#C6822A]/30 bg-[#FAF5EB] px-2.5 text-xs font-semibold text-[#2E1E12]"
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>
                    {inq.message && (
                      <p className="mt-2.5 rounded-xl bg-[#FAF5EB] p-3 text-sm text-[#2E1E12]">
                        {inq.message}
                      </p>
                    )}
                    <div className="mt-3 flex gap-2">
                      <a
                        href={`tel:${inq.phone}`}
                        className="flex min-h-10 items-center gap-1.5 rounded-xl border border-[#C6822A]/30 px-3 text-xs font-semibold text-[#8C4D17]"
                      >
                        <Phone className="h-3.5 w-3.5" /> Call
                      </a>
                      {wa && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-h-10 items-center gap-1.5 rounded-xl bg-[#1F8A4C] px-3 text-xs font-semibold text-white"
                        >
                          <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* SETTINGS TAB */}
        {tab === 'settings' && (
          <section className="mx-auto max-w-xl space-y-4">
            <form
              onSubmit={handleSaveSettings}
              className="space-y-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-[#C6822A]/15"
            >
              <h2 className="font-brand text-lg font-bold text-[#2E1E12]">
                Public Explorer Contact Settings
              </h2>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6A4E37]">
                  Site Title
                </label>
                <input
                  type="text"
                  value={settingsDraft.siteTitle}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, siteTitle: e.target.value })}
                  className="min-h-11 w-full rounded-xl border border-[#C6822A]/25 px-3.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6A4E37]">
                  Contact Person / Office Name
                </label>
                <input
                  type="text"
                  value={settingsDraft.contactName}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, contactName: e.target.value })}
                  className="min-h-11 w-full rounded-xl border border-[#C6822A]/25 px-3.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6A4E37]">
                  WhatsApp Number (digits only with country code, e.g. 9198XXXXXXXX)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={settingsDraft.whatsappNumber}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      whatsappNumber: e.target.value.replace(/\D/g, ''),
                    })
                  }
                  placeholder="9198XXXXXXXX"
                  className="min-h-11 w-full rounded-xl border border-[#C6822A]/25 px-3.5 text-sm"
                />
                <p className="mt-1 text-[11px] text-[#6A4E37]">
                  Used for the &ldquo;Enquire on WhatsApp&rdquo; button in the public 3D explorer. Current:{' '}
                  {settings.whatsappNumber || 'Not set yet'}.
                </p>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C6822A] to-[#8C4D17] px-4 text-sm font-semibold text-white shadow transition active:scale-[0.98]"
              >
                {settingsSaved ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" /> Saved
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" /> Save Settings
                  </>
                )}
              </button>
            </form>

            {liveMode && (
              <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-[#C6822A]/15">
                <h3 className="font-brand text-base font-bold text-[#2E1E12]">
                  First-Time Firestore Setup
                </h3>
                <p className="mt-1 text-xs text-[#6A4E37]">
                  Seeds all 84 Survey No. 77 plots with their locked sizes as <code className="rounded bg-[#FAF5EB] px-1">available</code>.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSeedFirestore}
                  className="mt-3 flex min-h-11 items-center gap-2 rounded-xl border border-[#C6822A]/40 px-4 text-xs font-bold text-[#8C4D17] hover:bg-[#FAF3E3]"
                >
                  <Database className="h-4 w-4" /> Seed 84 Plots to Firestore
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Admin navigation"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[#C6822A]/20 bg-white/95 backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-3">
          {(
            [
              { id: 'plots', label: 'Plots', icon: LayoutGrid },
              {
                id: 'inquiries',
                label: counts.newInquiries ? `Leads (${counts.newInquiries})` : 'Leads',
                icon: Inbox,
              },
              { id: 'settings', label: 'Settings', icon: Settings },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
                tab === id ? 'text-[#C6822A]' : 'text-[#6A4E37]'
              }`}
            >
              <Icon className="h-5 w-5" />
              {label}
            </button>
          ))}
        </div>
      </nav>

      {/* Private Meta Modal */}
      <PrivateMetaModal
        plot={editingPlot}
        meta={editingPlot ? privateMeta[editingPlot.plotNumber] : undefined}
        onClose={() => setEditingPlot(null)}
        onSave={handleSaveMeta}
        onToggleStatus={handleTogglePlot}
      />

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#2E1E12] px-4 py-2 text-xs font-semibold text-[#F2C166] shadow-lg md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
