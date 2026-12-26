import { PROJECT_INFO } from './constants';
import type { PlotGeometry, Point2D, SpineSample } from './types';

const ROAD_HALF = PROJECT_INFO.internalRoadWidthM / 2; // 3.048 m (exact 20 ft road)

/**
 * Exact digitized Survey No. 77 area table from the official printed sheet:
 * [plotNo, grossPlotAreaSqM, roadAreaSqM] -> netAreaSqM = gross + road
 * Verified totals: gross = 14,408.27 sq.m | road = 3,075.73 sq.m | net = 17,484.00 sq.m
 */
const SURVEY_TABLE: ReadonlyArray<readonly [number, number, number]> = [
  [1, 425.57, 94.43], [2, 165.19, 34.81], [3, 165.25, 34.75], [4, 165.46, 34.54],
  [5, 165.49, 34.51], [6, 165.66, 34.34], [7, 165.53, 34.47], [8, 165.48, 34.52],
  [9, 166.18, 33.82], [10, 166.1, 33.9], [11, 165.25, 34.75], [12, 165.12, 34.88],
  [13, 165.26, 34.74], [14, 165.63, 34.37], [15, 165.71, 34.29], [16, 165.84, 34.16],
  [17, 164.86, 35.14], [18, 163.96, 36.04], [19, 165.96, 34.04], [20, 165.49, 34.51],
  [21, 164.15, 35.85], [22, 164.45, 35.55], [23, 164.83, 35.17], [24, 164.9, 35.1],
  [25, 164.87, 35.13], [26, 165.06, 34.94], [27, 164.3, 35.7], [28, 164.59, 35.41],
  [29, 163.44, 36.56], [30, 162.88, 37.12], [31, 163.19, 36.81], [32, 163.24, 36.76],
  [33, 163.3, 36.7], [34, 163.62, 36.38], [35, 164.34, 35.66], [36, 164.12, 35.88],
  [37, 164.09, 35.91], [38, 164.78, 35.22], [39, 165.0, 35.0], [40, 165.19, 34.81],
  [41, 165.03, 34.97], [42, 165.27, 34.73],
  [43, 165.29, 34.71], [44, 165.2, 34.8], [45, 164.41, 35.59], [46, 164.03, 35.97],
  [47, 159.03, 40.97], [48, 163.21, 36.79], [49, 163.02, 36.98], [50, 163.05, 36.95],
  [51, 162.0, 38.0], [52, 162.0, 38.0], [53, 161.2, 38.8], [54, 161.2, 38.8],
  [55, 160.75, 39.25], [56, 160.71, 39.29], [57, 160.71, 39.29], [58, 161.62, 38.38],
  [59, 162.58, 37.42], [60, 163.85, 36.15], [61, 165.23, 34.77], [62, 166.43, 33.57],
  [63, 167.11, 32.89], [64, 167.5, 32.5], [65, 169.0, 31.0], [66, 169.33, 30.67],
  [67, 169.34, 30.66], [68, 169.13, 30.87], [69, 168.39, 31.61], [70, 168.04, 31.96],
  [71, 167.81, 32.19], [72, 167.79, 32.21], [73, 166.28, 33.72], [74, 165.52, 34.48],
  [75, 165.45, 34.55], [76, 165.46, 34.54], [77, 165.27, 34.73], [78, 165.53, 34.47],
  [79, 165.33, 34.67], [80, 165.17, 34.83], [81, 164.95, 35.05], [82, 165.09, 34.91],
  [83, 164.79, 35.21], [84, 466.84, 97.16],
];

const TABLE_MAP = new Map<number, { gross: number; road: number; net: number }>(
  SURVEY_TABLE.map(([no, gross, road]) => [no, { gross, road, net: Math.round((gross + road) * 100) / 100 }])
);

const EAST_LENGTH = SURVEY_TABLE.slice(0, 42).reduce((acc, r) => acc + r[2] / ROAD_HALF, 0); // 504.06 m
const WEST_LENGTH = SURVEY_TABLE.slice(42).reduce((acc, r) => acc + r[2] / ROAD_HALF, 0); // 505.04 m
export const TOTAL_SPINE_LENGTH = Math.max(EAST_LENGTH, WEST_LENGTH);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Exact piecewise bearing traced directly from the digital Survey No. 77 CAD:
 * - t=0.00..0.28 (Plots 01-14 / 71-84): 163.5° SSE
 * - t=0.28..0.44 (Plots 15-22 / 63-70): 161.8° SSE
 * - t=0.44..0.82 (Plots 23-35 / 50-62): 161.6° SSE
 * - t=0.82..1.00 (Plots 36-42 / 43-49): 157.7° gentle eastern kick matching survey sheet
 */
function spineBearingRad(s: number): number {
  const t = Math.max(0, Math.min(1, s / TOTAL_SPINE_LENGTH));
  let deg = 163.5;
  deg += (161.8 - 163.5) * smoothstep(0.24, 0.34, t);
  deg += (161.6 - 161.8) * smoothstep(0.42, 0.50, t);
  deg += (157.7 - 161.6) * smoothstep(0.79, 0.88, t);
  return (deg * Math.PI) / 180;
}

const SAMPLES_COUNT = 240;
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
  // Snapshot midpoint BEFORE mutating!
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

export function getSpinePolyline(steps = 100): Point2D[] {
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

function toSqFt(sqm: number): number {
  return Math.round(sqm * PROJECT_INFO.sqftPerSqm);
}

function buildOuterDepths(plotNums: number[]): number[] {
  return plotNums.map((num) => {
    const row = TABLE_MAP.get(num)!;
    const len = row.road / ROAD_HALF;
    return row.gross / len;
  });
}

/** Generate the locked 84 plots matching the exact Survey No. 77 table and CAD shape */
export const LOCKED_PLOTS: PlotGeometry[] = (() => {
  const list: PlotGeometry[] = [];

  // East column: Plot 01 (at north 18m main road) .. Plot 42 (at south near temple)
  const eastNums = Array.from({ length: 42 }, (_, i) => i + 1);
  const eastDepths = buildOuterDepths(eastNums);
  let sEast = 0;
  for (let i = 0; i < 42; i++) {
    const num = eastNums[i];
    const row = TABLE_MAP.get(num)!;
    const len = row.road / ROAD_HALF;
    const s0 = sEast;
    const s1 = sEast + len;
    sEast = s1;

    const d0 = i === 0 ? eastDepths[0] : (eastDepths[i - 1] + eastDepths[i]) * 0.5;
    const d1 = i === 41 ? eastDepths[41] : (eastDepths[i] + eastDepths[i + 1]) * 0.5;
    const dMid = eastDepths[i];

    const sp0 = sampleSpine(s0);
    const sp1 = sampleSpine(s1);
    const spMid = sampleSpine((s0 + s1) * 0.5);

    const roadStart = offsetPt(sp0, ROAD_HALF);
    const outerStart = offsetPt(sp0, ROAD_HALF + d0);
    const outerEnd = offsetPt(sp1, ROAD_HALF + d1);
    const roadEnd = offsetPt(sp1, ROAD_HALF);
    const center = offsetPt(spMid, ROAD_HALF + dMid * 0.5);

    list.push({
      plotNumber: pad2(num),
      index: num,
      rowIndex: i,
      column: 'east',
      sizeR: Number((row.net / 100).toFixed(2)),
      sizeSqM: row.net,
      sizeSqFt: toSqFt(row.net),
      grossSqM: row.gross,
      roadSqM: row.road,
      frontageM: Number(len.toFixed(2)),
      depthM: Number(dMid.toFixed(2)),
      facing: i === 0 ? 'North-West Corner (18m Road)' : 'West-Facing (20ft Road)',
      corners: [roadStart, outerStart, outerEnd, roadEnd],
      center,
      roadAngleRad: spMid.angleRad,
      spineStart: Number(s0.toFixed(2)),
      spineEnd: Number(s1.toFixed(2)),
    });
  }

  // West column: Plot 84 (at north 18m main road) .. Plot 43 (at south)
  const westNums = Array.from({ length: 42 }, (_, i) => 84 - i);
  const westDepths = buildOuterDepths(westNums);
  let sWest = 0;
  for (let i = 0; i < 42; i++) {
    const num = westNums[i];
    const row = TABLE_MAP.get(num)!;
    const len = row.road / ROAD_HALF;
    const s0 = sWest;
    const s1 = sWest + len;
    sWest = s1;

    const d0 = i === 0 ? westDepths[0] : (westDepths[i - 1] + westDepths[i]) * 0.5;
    const d1 = i === 41 ? westDepths[41] : (westDepths[i] + westDepths[i + 1]) * 0.5;
    const dMid = westDepths[i];

    const sp0 = sampleSpine(s0);
    const sp1 = sampleSpine(s1);
    const spMid = sampleSpine((s0 + s1) * 0.5);

    const roadStart = offsetPt(sp0, -ROAD_HALF);
    const roadEnd = offsetPt(sp1, -ROAD_HALF);
    const outerEnd = offsetPt(sp1, -(ROAD_HALF + d1));
    const outerStart = offsetPt(sp0, -(ROAD_HALF + d0));
    const center = offsetPt(spMid, -(ROAD_HALF + dMid * 0.5));

    list.push({
      plotNumber: pad2(num),
      index: num,
      rowIndex: i,
      column: 'west',
      sizeR: Number((row.net / 100).toFixed(2)),
      sizeSqM: row.net,
      sizeSqFt: toSqFt(row.net),
      grossSqM: row.gross,
      roadSqM: row.road,
      frontageM: Number(len.toFixed(2)),
      depthM: Number(dMid.toFixed(2)),
      facing: i === 0 ? 'North-East Corner (18m Road)' : 'East-Facing (20ft Road)',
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
  // Temple sits neatly past Plot 42 with clear open setback before the southern river
  const templePos = {
    x: Number((south.x + south.nx * (ROAD_HALF + 13.5) + south.tx * 12.5).toFixed(2)),
    z: Number((south.z + south.nz * (ROAD_HALF + 13.5) + south.tz * 12.5).toFixed(2)),
  };
  // Entrance arch sits right where the 20ft concrete spine meets the 18m black main road
  const archPos = {
    x: Number((north.x - north.tx * 1.2).toFixed(2)),
    z: Number((north.z - north.tz * 1.2).toFixed(2)),
  };
  // Main 18m black road centerline ~10.8 m north of plot 01/84 boundary (bearing ~79.9°)
  const mainRoadAngleRad = (79.9 * Math.PI) / 180;
  const mainRoadCenter = {
    x: Number((north.x - north.tx * (PROJECT_INFO.mainRoadWidthM * 0.5 + 1.8)).toFixed(2)),
    z: Number((north.z - north.tz * (PROJECT_INFO.mainRoadWidthM * 0.5 + 1.8)).toFixed(2)),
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

/** Street light placements alternating softly along both sides of the 20 ft concrete spine road */
export const STREET_LIGHT_ANCHORS = (() => {
  const lights: { x: number; z: number; side: 'east' | 'west'; angleRad: number }[] = [];
  const spacing = 26;
  let idx = 0;
  for (let s = 14; s < TOTAL_SPINE_LENGTH - 10; s += spacing) {
    const sp = sampleSpine(s);
    const side = idx % 2 === 0 ? 'east' : 'west';
    const lat = side === 'east' ? ROAD_HALF + 0.52 : -(ROAD_HALF + 0.52);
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
