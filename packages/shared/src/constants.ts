export const PROJECT_INFO = {
  name: 'Audambar',
  tagline: 'Beyond Land A Legacy',
  surveyNumber: '77',
  village: 'Maan',
  taluka: 'Mulshi',
  district: 'Pune',
  state: 'Maharashtra',
  pmrdaCertId: 'ZC-PU-03A-62B',
  totalPlots: 84,
  totalAreaR: 174.84, // Net plot+road area: 17,484 sq.m (14,408.27 gross + 3,075.73 internal road)
  totalGrossSqM: 14408.27,
  totalRoadSqM: 3075.73,
  totalNetSqM: 17484,
  internalRoadWidthM: 6.096, // Exact 20 ft concrete spine road from Survey No. 77 sheet
  mainRoadWidthM: 18.0, // 18 m black main road (north)
  riverBufferM: 42.0, // Clear open buffer between plotting/temple south edge and river bank
  sqmPerR: 100,
  sqftPerSqm: 10.7639104,
} as const;

export const GPS_COORDINATES = {
  visitUrl: 'https://maps.app.goo.gl/ZwEacyjLT6Az6F1w9?g_st=ac',
  entrancePin: {
    label: 'Audambar Entrance (Thakar Nagar Rd)',
    plusCode: 'HPCH+C83 Man, Maharashtra',
    lat: 18.571119,
    lng: 73.728292,
  },
  corner1: {
    label: 'Corner 1 (North-West)',
    plusCode: 'HPCH+C83 Man, Maharashtra',
    lat: 18.5710329,
    lng: 73.7281507,
  },
  corner2: {
    label: 'Corner 2 (North-East)',
    plusCode: 'HPCH+C9P Man, Maharashtra',
    lat: 18.5710844,
    lng: 73.7284565,
  },
  corner3: {
    label: 'Corner 3 (South-West)',
    plusCode: 'HP8H+WQ7 Man, Maharashtra',
    lat: 18.5672868,
    lng: 73.7294177,
  },
  corner4: {
    label: 'Corner 4 (South-East)',
    plusCode: 'HP8H+WVM Man, Maharashtra',
    lat: 18.5673465,
    lng: 73.7296588,
  },
  temple: {
    label: 'Audambar Temple',
    plusCode: 'HP8H+WV3 Man, Maharashtra',
    lat: 18.5672683,
    lng: 73.7296725,
  },
  center: {
    lat: 18.5691876,
    lng: 73.7289209,
  },
} as const;

export const PROJECT_HIGHLIGHTS = [
  'Prime location near VTP Monarque township',
  'On 18 m Thakar Nagar Road connecting directly to Mahalunge–Maan Road',
  'Nearest plotted project to Hinjawadi IT Park Phase 1, Phase 2 & Phase 3',
  'Peaceful, away from city pollution with open Sahyadri hill & riverside views',
  'Rapidly developing residential belt with completed apartments nearby',
  'Concrete 20 ft internal road, street lights, temple & clear survey demarcation',
] as const;

export interface LandmarkDistance {
  name: string;
  distance: string;
  category: 'Connectivity' | 'IT Hub' | 'Education' | 'Hospitality' | 'Lifestyle' | 'Healthcare';
}

export const NEARBY_DISTANCES: LandmarkDistance[] = [
  { name: 'Mahalunge–Maan Road', distance: '~0.5 km', category: 'Connectivity' },
  { name: 'VTP Monarque Township', distance: '~0.8 km', category: 'Lifestyle' },
  { name: 'Time Square Bridge (River Crossing)', distance: '~0.8 km', category: 'Connectivity' },
  { name: 'Blue Ridge Township', distance: '2.8 km', category: 'Lifestyle' },
  { name: 'Bliss International School', distance: '3.0 km', category: 'Education' },
  { name: 'Balewadi Sports Complex (Stadium)', distance: '~3.5 km', category: 'Lifestyle' },
  { name: 'Wipro Circle (Hinjawadi)', distance: '3.7 km', category: 'IT Hub' },
  { name: 'Shivaji Chowk (Hinjawadi)', distance: '4.0 km', category: 'Connectivity' },
  { name: 'Hinjawadi Phase 1 (Infosys Circle)', distance: '~4.5 km', category: 'IT Hub' },
  { name: 'The Orchid Hotel (Balewadi)', distance: '5.0 km', category: 'Hospitality' },
  { name: 'Ruby Hall Clinic (Hinjawadi)', distance: '~5.5 km', category: 'Healthcare' },
  { name: 'D-Mart Hinjawadi', distance: '~5.5 km', category: 'Lifestyle' },
  { name: 'Hinjawadi Phase 2 & Phase 3 IT Park', distance: '~4–6 km', category: 'IT Hub' },
  { name: 'Balewadi High Street', distance: '~8 km', category: 'Lifestyle' },
  { name: 'Mumbai–Pune Expressway (Wakad/Kiwale)', distance: '~12 km', category: 'Connectivity' },
];

export const BRAND_COLORS = {
  cream: '#FAF3E3',
  parchment: '#F3E5C8',
  gold: '#C6822A',
  goldBright: '#E5A84B',
  bronze: '#8C4D17',
  ink: '#2E1E12',
  inkMuted: '#6A4E37',
  // Plot status palette requested by user
  availableSoil: '#8E6240',
  availableSoilHover: '#AA7850',
  soldRed: '#B9342C',
  soldRedHover: '#D6453C',
  borderWhite: '#F7F1E6',
} as const;

export const DEFAULT_PUBLIC_SETTINGS = {
  siteTitle: 'Audambar — Survey No. 77, Maan',
  contactName: 'Audambar Sales Office',
  contactPhone: '',
  whatsappNumber: '',
};
