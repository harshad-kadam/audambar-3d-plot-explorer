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
