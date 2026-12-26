import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  addDoc,
  updateDoc,
  serverTimestamp,
  writeBatch,
  query,
  orderBy,
  getDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { DEFAULT_PUBLIC_SETTINGS } from './constants';
import { LOCKED_PLOTS } from './plotLayout';
import { getFirebaseServices, isFirebaseConfigured } from './firebase';
import type {
  Inquiry,
  InquiryStatus,
  PlotStatus,
  PrivatePlotMeta,
  PublicPlot,
  PublicSettings,
} from './types';

const LS_PLOTS = 'audambar_local_plots_v1';
const LS_PRIVATE = 'audambar_local_private_v1';
const LS_INQUIRIES = 'audambar_local_inquiries_v1';
const LS_SETTINGS = 'audambar_local_settings_v1';
const BC_CHANNEL = 'audambar_sync_v1';

function buildDefaultPlots(): PublicPlot[] {
  const now = new Date().toISOString();
  return LOCKED_PLOTS.map((p) => ({
    plotNumber: p.plotNumber,
    status: 'available' as PlotStatus,
    sizeR: p.sizeR,
    sizeSqM: p.sizeSqM,
    sizeSqFt: p.sizeSqFt,
    column: p.column,
    facing: p.facing,
    updatedAt: now,
  }));
}

function getDefaultWhatsApp(): string {
  const meta = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  return (meta.VITE_DEFAULT_WHATSAPP_NUMBER ?? '').replace(/\D/g, '');
}

function buildDefaultSettings(): PublicSettings {
  const wa = getDefaultWhatsApp();
  return {
    ...DEFAULT_PUBLIC_SETTINGS,
    whatsappNumber: wa,
    contactPhone: wa ? `+${wa}` : '',
  };
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function broadcast(topic: string): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(BC_CHANNEL);
      ch.postMessage({ topic, at: Date.now() });
      ch.close();
    }
  } catch {
    // ignore
  }
}

function listenLocal(topic: string, cb: () => void): Unsubscribe {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith('audambar_local_')) cb();
  };
  window.addEventListener('storage', onStorage);
  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    ch = new BroadcastChannel(BC_CHANNEL);
    ch.onmessage = (ev) => {
      if (!ev.data?.topic || ev.data.topic === topic) cb();
    };
  }
  return () => {
    window.removeEventListener('storage', onStorage);
    ch?.close();
  };
}

/** Merge live status updates safely onto locked Survey No. 77 geometry so plot sizes can never drift. */
function mergeOntoLocked(incoming: Map<string, Partial<PublicPlot>>): PublicPlot[] {
  const now = new Date().toISOString();
  return LOCKED_PLOTS.map((p) => {
    const row = incoming.get(p.plotNumber);
    return {
      plotNumber: p.plotNumber,
      status: row?.status === 'sold' ? 'sold' : 'available',
      sizeR: p.sizeR,
      sizeSqM: p.sizeSqM,
      sizeSqFt: p.sizeSqFt,
      column: p.column,
      facing: p.facing,
      updatedAt: row?.updatedAt ?? now,
      updatedBy: row?.updatedBy,
    };
  });
}

function formatTs(v: unknown): string {
  if (!v) return new Date().toISOString();
  if (typeof v === 'string') return v;
  if (typeof v === 'object' && v !== null && 'toDate' in v && typeof (v as { toDate: () => Date }).toDate === 'function') {
    return (v as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export const isLiveFirebase = (): boolean => isFirebaseConfigured();

export function subscribePublicPlots(cb: (plots: PublicPlot[]) => void): Unsubscribe {
  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const saved = safeRead<PublicPlot[]>(LS_PLOTS, []);
      const map = new Map(saved.map((r) => [r.plotNumber, r]));
      cb(mergeOntoLocked(map));
    };
    emit();
    return listenLocal('plots', emit);
  }

  return onSnapshot(
    collection(fb.db, 'plots'),
    (snap) => {
      const map = new Map<string, Partial<PublicPlot>>();
      snap.forEach((d) => {
        const data = d.data();
        map.set(d.id, {
          status: data.status === 'sold' ? 'sold' : 'available',
          updatedAt: formatTs(data.updatedAt),
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
        });
      });
      cb(mergeOntoLocked(map));
    },
    () => {
      cb(buildDefaultPlots());
    }
  );
}

export async function updatePlotStatus(
  plotNumber: string,
  status: PlotStatus,
  actorEmail = 'admin'
): Promise<void> {
  return bulkUpdatePlotStatus([plotNumber], status, actorEmail);
}

export async function bulkUpdatePlotStatus(
  plotNumbers: string[],
  status: PlotStatus,
  actorEmail = 'admin'
): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    const current = safeRead<PublicPlot[]>(LS_PLOTS, buildDefaultPlots());
    const map = new Map(current.map((p) => [p.plotNumber, p]));
    const now = new Date().toISOString();
    for (const num of plotNumbers) {
      const base = LOCKED_PLOTS.find((l) => l.plotNumber === num);
      if (!base) continue;
      map.set(num, {
        plotNumber: base.plotNumber,
        status,
        sizeR: base.sizeR,
        sizeSqM: base.sizeSqM,
        sizeSqFt: base.sizeSqFt,
        column: base.column,
        facing: base.facing,
        updatedAt: now,
        updatedBy: actorEmail,
      });
    }
    safeWrite(LS_PLOTS, Array.from(map.values()));
    broadcast('plots');
    return;
  }

  // Only ever mutate status / updatedAt / updatedBy on existing docs; sizes are immutable!
  const batch = writeBatch(fb.db);
  for (const num of plotNumbers) {
    const base = LOCKED_PLOTS.find((l) => l.plotNumber === num);
    if (!base) continue;
    const ref = doc(fb.db, 'plots', num);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      batch.update(ref, {
        status,
        updatedAt: serverTimestamp(),
        updatedBy: actorEmail.slice(0, 120),
      });
    } else {
      batch.set(ref, {
        plotNumber: base.plotNumber,
        status,
        sizeR: base.sizeR,
        sizeSqM: base.sizeSqM,
        sizeSqFt: base.sizeSqFt,
        column: base.column,
        facing: base.facing,
        updatedAt: serverTimestamp(),
        updatedBy: actorEmail.slice(0, 120),
      });
    }
  }
  await batch.commit();
}

export async function seedAllPlotsInFirestore(actorEmail = 'admin'): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) return;
  const batch = writeBatch(fb.db);
  for (const p of LOCKED_PLOTS) {
    const ref = doc(fb.db, 'plots', p.plotNumber);
    batch.set(
      ref,
      {
        plotNumber: p.plotNumber,
        status: 'available',
        sizeR: p.sizeR,
        sizeSqM: p.sizeSqM,
        sizeSqFt: p.sizeSqFt,
        column: p.column,
        facing: p.facing,
        updatedAt: serverTimestamp(),
        updatedBy: actorEmail.slice(0, 120),
      },
      { merge: false }
    );
  }
  await batch.commit();
}

export function subscribePrivatePlotMeta(
  cb: (meta: Record<string, PrivatePlotMeta>) => void
): Unsubscribe {
  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => cb(safeRead<Record<string, PrivatePlotMeta>>(LS_PRIVATE, {}));
    emit();
    return listenLocal('private', emit);
  }
  return onSnapshot(collection(fb.db, 'plotsPrivate'), (snap) => {
    const out: Record<string, PrivatePlotMeta> = {};
    snap.forEach((d) => {
      const data = d.data();
      out[d.id] = {
        plotNumber: d.id,
        buyerName: String(data.buyerName ?? ''),
        buyerPhone: String(data.buyerPhone ?? ''),
        internalPrice: typeof data.internalPrice === 'number' ? data.internalPrice : null,
        notes: String(data.notes ?? ''),
        updatedAt: formatTs(data.updatedAt),
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
      };
    });
    cb(out);
  });
}

export async function savePrivatePlotMeta(
  meta: Omit<PrivatePlotMeta, 'updatedAt' | 'updatedBy'>,
  actorEmail = 'admin'
): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    const current = safeRead<Record<string, PrivatePlotMeta>>(LS_PRIVATE, {});
    current[meta.plotNumber] = {
      ...meta,
      updatedAt: new Date().toISOString(),
      updatedBy: actorEmail,
    };
    safeWrite(LS_PRIVATE, current);
    broadcast('private');
    return;
  }

  await setDoc(doc(fb.db, 'plotsPrivate', meta.plotNumber), {
    plotNumber: meta.plotNumber,
    buyerName: meta.buyerName.slice(0, 120),
    buyerPhone: meta.buyerPhone.slice(0, 25),
    internalPrice: meta.internalPrice === null ? null : Math.max(0, Number(meta.internalPrice)),
    notes: meta.notes.slice(0, 2000),
    updatedAt: serverTimestamp(),
    updatedBy: actorEmail.slice(0, 120),
  });
}

export async function submitInquiry(input: {
  plotNumber: string;
  name: string;
  phone: string;
  message: string;
}): Promise<void> {
  const payload = {
    plotNumber: input.plotNumber || 'general',
    name: input.name.trim().slice(0, 120),
    phone: input.phone.trim().slice(0, 25),
    message: input.message.trim().slice(0, 1000),
    status: 'new' as InquiryStatus,
  };
  const fb = getFirebaseServices();
  if (!fb) {
    const current = safeRead<Inquiry[]>(LS_INQUIRIES, []);
    current.unshift({
      ...payload,
      id: `inq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    });
    safeWrite(LS_INQUIRIES, current);
    broadcast('inquiries');
    return;
  }
  await addDoc(collection(fb.db, 'inquiries'), {
    ...payload,
    createdAt: serverTimestamp(),
  });
}

export function subscribeInquiries(cb: (items: Inquiry[]) => void): Unsubscribe {
  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => cb(safeRead<Inquiry[]>(LS_INQUIRIES, []));
    emit();
    return listenLocal('inquiries', emit);
  }
  const q = query(collection(fb.db, 'inquiries'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    const list: Inquiry[] = [];
    snap.forEach((d) => {
      const data = d.data();
      list.push({
        id: d.id,
        plotNumber: String(data.plotNumber ?? 'general'),
        name: String(data.name ?? ''),
        phone: String(data.phone ?? ''),
        message: String(data.message ?? ''),
        status: (data.status === 'contacted' || data.status === 'closed' ? data.status : 'new') as InquiryStatus,
        adminNotes: typeof data.adminNotes === 'string' ? data.adminNotes : undefined,
        createdAt: formatTs(data.createdAt),
      });
    });
    cb(list);
  });
}

export async function updateInquiryStatus(
  id: string,
  status: InquiryStatus,
  adminNotes = ''
): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    const current = safeRead<Inquiry[]>(LS_INQUIRIES, []);
    const idx = current.findIndex((i) => i.id === id);
    if (idx !== -1) {
      current[idx] = { ...current[idx], status, adminNotes };
      safeWrite(LS_INQUIRIES, current);
      broadcast('inquiries');
    }
    return;
  }
  await updateDoc(doc(fb.db, 'inquiries', id), {
    status,
    adminNotes: adminNotes.slice(0, 1000),
    updatedAt: serverTimestamp(),
  });
}

export function subscribePublicSettings(cb: (settings: PublicSettings) => void): Unsubscribe {
  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => cb(safeRead<PublicSettings>(LS_SETTINGS, buildDefaultSettings()));
    emit();
    return listenLocal('settings', emit);
  }
  return onSnapshot(
    doc(fb.db, 'settings', 'public'),
    (snap) => {
      if (!snap.exists()) {
        cb(buildDefaultSettings());
        return;
      }
      const d = snap.data();
      cb({
        siteTitle: String(d.siteTitle ?? DEFAULT_PUBLIC_SETTINGS.siteTitle),
        contactName: String(d.contactName ?? DEFAULT_PUBLIC_SETTINGS.contactName),
        contactPhone: String(d.contactPhone ?? ''),
        whatsappNumber: String(d.whatsappNumber ?? ''),
        updatedAt: formatTs(d.updatedAt),
        updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
      });
    },
    () => cb(buildDefaultSettings())
  );
}

export async function savePublicSettings(
  settings: PublicSettings,
  actorEmail = 'admin'
): Promise<void> {
  const cleanedWa = (settings.whatsappNumber || '').replace(/\D/g, '').slice(0, 15);
  const payload = {
    siteTitle: settings.siteTitle.trim().slice(0, 120) || DEFAULT_PUBLIC_SETTINGS.siteTitle,
    contactName: settings.contactName.trim().slice(0, 120) || DEFAULT_PUBLIC_SETTINGS.contactName,
    contactPhone: settings.contactPhone.trim().slice(0, 25),
    whatsappNumber: cleanedWa,
  };
  const fb = getFirebaseServices();
  if (!fb) {
    safeWrite(LS_SETTINGS, {
      ...payload,
      updatedAt: new Date().toISOString(),
      updatedBy: actorEmail,
    });
    broadcast('settings');
    return;
  }
  await setDoc(doc(fb.db, 'settings', 'public'), {
    ...payload,
    updatedAt: serverTimestamp(),
    updatedBy: actorEmail.slice(0, 120),
  });
}
