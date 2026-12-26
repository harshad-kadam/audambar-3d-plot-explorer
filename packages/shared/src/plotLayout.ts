import { PROJECT_INFO } from './constants';
import type { PlotGeometry, Point2D, SpineSample } from './types';

const ROAD_HALF = PROJECT_INFO.internalRoadWidthM / 2; // 3.0 m
const DEPTH = PROJECT_INFO.plotDepthM; // 17.5 m

// Exact Survey No. 77 plot sizes (in R / Guntha)
const EAST_TOP_R = 5.2; // Plot 01
const WEST_TOP_R = 5.64; // Plot 84
const STD_R = 2.0; // Plots 02..83

function rToSqM(r: number): number {
  return Math.round(r * PROJECT_INFO.sqmPerR * 100) / 100;
}

function rToSqFt(r: number): number {
  return Math.round(r * PROJECT_INFO.sqmPerR * PROJECT_INFO.sqftPerSqm);
}

const EAST_TOP_LEN = rToSqM(EAST_TOP_R) / DEPTH; // 29.714 m
const WEST_TOP_LEN = rToSqM(WEST_TOP_R) / DEPTH; // 32.229 m
const STD_LEN = rToSqM(STD_R) / DEPTH; // 11.429 m

export const TOTAL_SPINE_LENGTH = Math.max(
  EAST_TOP_LEN + 41 * STD_LEN,
  WEST_TOP_LEN + 41 * STD_LEN
); // ~500.80 m

/** Smooth gentle curvature mirroring Survey No. 77 (SSE ~162.2°, subtle bend near plots 35–50) */
function spineBearingRad(s: number): number {
  const baseDeg = 162.2; // C1 -> C3 real GPS bearing
  const t = Math.max(0, Math.min(1, s / TOTAL_SPINE_LENGTH));
  // Subtle ~3.5° kink around 0.65..0.80 down the corridor (matches survey map near plots 35–50)
  const bend =
    3.4 * Math.exp(-Math.pow((t - 0.72) / 0.14, 2)) -
    1.8 * Math.exp(-Math.pow((t - 0.35) / 0.18, 2));
  return ((baseDeg + bend) * Math.PI) / 180;
}

const SAMPLES_COUNT = 200;
const RAW_SPINE: SpineSample[] = [];
(() => {
  let x = 0;
  let z = 0;
  const ds = TOTAL_SPINE_LENGTH / SAMPLES_COUNT;
  for (let i = 0; i <= SAMPLES_COUNT; i++) {
    const s = i * ds;
    const brg = spineBearingRad(s);
    const tx = Math.sin(brg);
    const tz = -Math.cos(brg); // North = -Z, South = +Z
    const nx = tz; // East normal (+X)
    const nz = -tx;
    RAW_SPINE.push({ s, x, z, tx, tz, nx, nz, angleRad: brg });
    if (i < SAMPLES_COUNT) {
      const midBrg = spineBearingRad(s + ds * 0.5);
      x += Math.sin(midBrg) * ds;
      z += -Math.cos(midBrg) * ds;
    }
  }
  // Center corridor around world origin (0, 0) — snapshot mid coords before mutating!
  const mid = RAW_SPINE[Math.floor(SAMPLES_COUNT / 2)];
  const midX = mid.x;
  const midZ = mid.z;
  for (const pt of RAW_SPINE) {
    pt.x -= midX;
    pt.z -= midZ;
  }
})();

export function sampleSpine(s: number): SpineSample {
  const clamped = Math.max(0, Math.min(TOTAL_SPINE_LENGTH, s));
  const f = (clamped / TOTAL_SPINE_LENGTH) * SAMPLES_COUNT;
  const i = Math.min(SAMPLES_COUNT - 1, Math.floor(f));
  const a = f - i;
  const p0 = RAW_SPINE[i];
  const p1 = RAW_SPINE[i + 1];
  const x = p0.x + (p1.x - p0.x) * a;
  const z = p0.z + (p1.z - p0.z) * a;
  const tx = p0.tx + (p1.tx - p0.tx) * a;
  const tz = p0.tz + (p1.tz - p0.tz) * a;
  const len = Math.hypot(tx, tz) || 1;
  const utx = tx / len;
  const utz = tz / len;
  return {
    s: clamped,
    x,
    z,
    tx: utx,
    tz: utz,
    nx: utz,
    nz: -utx,
    angleRad: p0.angleRad + (p1.angleRad - p0.angleRad) * a,
  };
}

export function getSpinePolyline(steps = 80): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const sp = sampleSpine((i / steps) * TOTAL_SPINE_LENGTH);
    pts.push({ x: sp.x, z: sp.z });
  }
  return pts;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function offsetPt(sp: SpineSample, lateral: number): Point2D {
  return {
    x: Number((sp.x + sp.nx * lateral).toFixed(3)),
    z: Number((sp.z + sp.nz * lateral).toFixed(3)),
  };
}

/** Generate the locked 84 plots matching Survey No. 77 */
export const LOCKED_PLOTS: PlotGeometry[] = (() => {
  const list: PlotGeometry[] = [];

  // East column: Plot 01 (5.20 R at north main road) .. Plot 42 (2.00 R at south/temple)
  let sEast = 0;
  for (let i = 0; i < 42; i++) {
    const num = i + 1;
    const sizeR = i === 0 ? EAST_TOP_R : STD_R;
    const len = i === 0 ? EAST_TOP_LEN : STD_LEN;
    const s0 = sEast;
    const s1 = sEast + len;
    sEast = s1;

    const sp0 = sampleSpine(s0);
    const sp1 = sampleSpine(s1);
    const spMid = sampleSpine((s0 + s1) * 0.5);

    const roadStart = offsetPt(sp0, ROAD_HALF);
    const outerStart = offsetPt(sp0, ROAD_HALF + DEPTH);
    const outerEnd = offsetPt(sp1, ROAD_HALF + DEPTH);
    const roadEnd = offsetPt(sp1, ROAD_HALF);
    const center = offsetPt(spMid, ROAD_HALF + DEPTH * 0.5);

    list.push({
      plotNumber: pad2(num),
      index: num,
      rowIndex: i,
      column: 'east',
      sizeR,
      sizeSqM: rToSqM(sizeR),
      sizeSqFt: rToSqFt(sizeR),
      frontageM: Number(len.toFixed(2)),
      depthM: DEPTH,
      facing: i === 0 ? 'North-West Corner (18m Road)' : 'West-Facing (6m Road)',
      corners: [roadStart, outerStart, outerEnd, roadEnd],
      center,
      roadAngleRad: spMid.angleRad,
      spineStart: Number(s0.toFixed(2)),
      spineEnd: Number(s1.toFixed(2)),
    });
  }

  // West column: Plot 84 (5.64 R at north main road) .. Plot 43 (2.00 R at south)
  let sWest = 0;
  for (let i = 0; i < 42; i++) {
    const num = 84 - i;
    const sizeR = i === 0 ? WEST_TOP_R : STD_R;
    const len = i === 0 ? WEST_TOP_LEN : STD_LEN;
    const s0 = sWest;
    const s1 = sWest + len;
    sWest = s1;

    const sp0 = sampleSpine(s0);
    const sp1 = sampleSpine(s1);
    const spMid = sampleSpine((s0 + s1) * 0.5);

    const roadStart = offsetPt(sp0, -ROAD_HALF);
    const roadEnd = offsetPt(sp1, -ROAD_HALF);
    const outerEnd = offsetPt(sp1, -(ROAD_HALF + DEPTH));
    const outerStart = offsetPt(sp0, -(ROAD_HALF + DEPTH));
    const center = offsetPt(spMid, -(ROAD_HALF + DEPTH * 0.5));

    list.push({
      plotNumber: pad2(num),
      index: num,
      rowIndex: i,
      column: 'west',
      sizeR,
      sizeSqM: rToSqM(sizeR),
      sizeSqFt: rToSqFt(sizeR),
      frontageM: Number(len.toFixed(2)),
      depthM: DEPTH,
      facing: i === 0 ? 'North-East Corner (18m Road)' : 'East-Facing (6m Road)',
      corners: [roadStart, roadEnd, outerEnd, outerStart],
      center,
      roadAngleRad: spMid.angleRad,
      spineStart: Number(s0.toFixed(2)),
      spineEnd: Number(s1.toFixed(2)),
    });
  }

  return list.sort((a, b) => a.index - b.index);
})();

export const PLOT_BY_NUMBER = new Map<string, PlotGeometry>(
  LOCKED_PLOTS.map((p) => [p.plotNumber, p])
);

/** Key architectural anchors derived directly from the spine so Blender & R3F match exactly */
export const SITE_ANCHORS = (() => {
  const north = sampleSpine(0);
  const south = sampleSpine(TOTAL_SPINE_LENGTH);
  const mid = sampleSpine(TOTAL_SPINE_LENGTH * 0.5);
  // Temple sits just SE past Plot 42 (mirroring user Temple pin 8.82 m SE of Corner 4)
  const templePos = {
    x: Number((south.x + south.nx * (ROAD_HALF + DEPTH * 0.85) + south.tx * 11).toFixed(2)),
    z: Number((south.z + south.nz * (ROAD_HALF + DEPTH * 0.85) + south.tz * 11).toFixed(2)),
  };
  // Entrance arch sits right where the 6 m concrete spine meets the 18 m black main road
  const archPos = {
    x: Number((north.x - north.tx * 1.0).toFixed(2)),
    z: Number((north.z - north.tz * 1.0).toFixed(2)),
  };
  // Main 18m black road centerline ~10 m north of plot 01/84 boundary (matching C1->C2 bearing ~79.9°)
  const mainRoadAngleRad = (79.9 * Math.PI) / 180;
  const mainRoadCenter = {
    x: Number((north.x - north.tx * (PROJECT_INFO.mainRoadWidthM * 0.5 + 1.5)).toFixed(2)),
    z: Number((north.z - north.tz * (PROJECT_INFO.mainRoadWidthM * 0.5 + 1.5)).toFixed(2)),
  };
  return {
    north,
    south,
    mid,
    archPos,
    templePos,
    mainRoadCenter,
    mainRoadAngleRad,
  };
})();

/** Street light placements alternating softly along both sides of the 6 m concrete spine road */
export const STREET_LIGHT_ANCHORS = (() => {
  const lights: { x: number; z: number; side: 'east' | 'west'; angleRad: number }[] = [];
  const spacing = 28;
  let idx = 0;
  for (let s = 14; s < TOTAL_SPINE_LENGTH - 10; s += spacing) {
    const sp = sampleSpine(s);
    const side = idx % 2 === 0 ? 'east' : 'west';
    const lat = side === 'east' ? ROAD_HALF + 0.55 : -(ROAD_HALF + 0.55);
    lights.push({
      x: Number((sp.x + sp.nx * lat).toFixed(2)),
      z: Number((sp.z + sp.nz * lat).toFixed(2)),
      side,
      angleRad: sp.angleRad,
    });
    idx++;
  }
  return lights;
})();

export function formatPlotSize(plot: { sizeR: number; sizeSqFt: number; sizeSqM?: number }): string {
  return `${plot.sizeR.toFixed(2)} R · ${plot.sizeSqFt.toLocaleString('en-IN')} sq.ft`;
}

export function buildWhatsAppLink(phoneDigits: string, plotNumber?: string): string | null {
  const cleaned = (phoneDigits || '').replace(/\D/g, '');
  if (cleaned.length < 8) return null;
  const msg = plotNumber
    ? `Namaste! I am interested in Plot ${plotNumber} at Audambar (Survey No. 77, Maan, Mulshi, Pune). Please share pricing and site visit details.`
    : `Namaste! I would like to know more about available plots at Audambar (Survey No. 77, Maan, Mulshi, Pune).`;
  return `https://wa.me/${cleaned}?text=${encodeURIComponent(msg)}`;
}
