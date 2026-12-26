export type PlotStatus = 'available' | 'sold';
export type PlotColumn = 'east' | 'west';
export type InquiryStatus = 'new' | 'contacted' | 'closed';

/** Public plot document stored at `plots/{plotNumber}` */
export interface PublicPlot {
  plotNumber: string; // "01" .. "84"
  status: PlotStatus;
  /** Locked survey area in R (Guntha) — immutable by admin */
  sizeR: number;
  /** Locked survey area in sq.m — immutable by admin */
  sizeSqM: number;
  /** Locked survey area in sq.ft — immutable by admin */
  sizeSqFt: number;
  column: PlotColumn;
  facing: string;
  updatedAt: string;
  updatedBy?: string;
}

/** Private admin-only metadata stored at `plotsPrivate/{plotNumber}` */
export interface PrivatePlotMeta {
  plotNumber: string;
  buyerName: string;
  buyerPhone: string;
  internalPrice: number | null;
  notes: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface Inquiry {
  id: string;
  plotNumber: string; // "01".."84" or "general"
  name: string;
  phone: string;
  message: string;
  status: InquiryStatus;
  adminNotes?: string;
  createdAt: string;
}

export interface PublicSettings {
  siteTitle: string;
  contactName: string;
  contactPhone: string;
  whatsappNumber: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface Point2D {
  x: number;
  z: number;
}

/** Locked 3D geometry definition for a single plot (1 unit = 1 meter, Y up, North = -Z) */
export interface PlotGeometry {
  plotNumber: string;
  index: number; // 1..84
  rowIndex: number; // 0 (north/main road) .. 41 (south/temple)
  column: PlotColumn;
  sizeR: number;
  sizeSqM: number;
  sizeSqFt: number;
  /** Exact buildable gross plot area outside the 20ft road (sq.m) from Survey No. 77 table */
  grossSqM: number;
  /** Exact proportional half-road area share (sq.m) from Survey No. 77 table */
  roadSqM: number;
  frontageM: number;
  depthM: number;
  facing: string;
  /** 4 corners in CCW order on XZ plane: [roadStart, outerStart, outerEnd, roadEnd] */
  corners: [Point2D, Point2D, Point2D, Point2D];
  center: Point2D;
  roadAngleRad: number;
  /** Distance along the spine from northern start (meters) */
  spineStart: number;
  spineEnd: number;
}

export interface SpineSample {
  s: number;
  x: number;
  z: number;
  tx: number; // unit tangent (north->south direction)
  tz: number;
  nx: number; // unit right/east normal
  nz: number;
  angleRad: number;
}
