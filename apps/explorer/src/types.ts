export type TimeOfDay = 'day' | 'golden' | 'night';
export type CameraPresetKey = 'overview' | 'entrance' | 'road' | 'temple';
export type StatusFilter = 'all' | 'available' | 'sold';

export interface HoveredPlotInfo {
  plotNumber: string;
  sizeR: number;
  sizeSqFt: number;
  sizeSqM: number;
  status: 'available' | 'sold';
  screenX: number;
  screenY: number;
}
