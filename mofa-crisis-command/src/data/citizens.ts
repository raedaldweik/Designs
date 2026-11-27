/**
 * SYNTHETIC — consular registry snapshot.
 * Mirrors a future BigQuery table `consular.registered_citizens_by_city` fed from the ministry's
 * travel-registration and embassy-registration systems. `crisisId` marks cities inside an active
 * crisis footprint (in production: a BigQuery GIS ST_DWITHIN / ST_INTERSECTS join, not a column).
 */
export interface CitizenCity {
  city: string;
  iso2: string;
  country: string;
  lat: number;
  lng: number;
  count: number;
  crisisId?: string;
}

const c = (city: string, iso2: string, country: string, lat: number, lng: number, count: number, crisisId?: string): CitizenCity => ({
  city, iso2, country, lat, lng, count, crisisId,
});

export const CITIZEN_CITIES: CitizenCity[] = [
  // United Kingdom
  c('London', 'GB', 'United Kingdom', 51.507, -0.128, 5210, 'GBR-WS'),
  c('Manchester', 'GB', 'United Kingdom', 53.48, -2.24, 640),
  c('Edinburgh', 'GB', 'United Kingdom', 55.95, -3.19, 310),
  c('Birmingham', 'GB', 'United Kingdom', 52.49, -1.89, 280),
  c('Cardiff', 'GB', 'United Kingdom', 51.48, -3.18, 500),
  // Gulf neighbours
  c('Makkah', 'SA', 'Saudi Arabia', 21.39, 39.86, 2650),
  c('Madinah', 'SA', 'Saudi Arabia', 24.47, 39.61, 1180),
  c('Riyadh', 'SA', 'Saudi Arabia', 24.71, 46.68, 940),
  c('Al Khobar', 'SA', 'Saudi Arabia', 26.28, 50.21, 430),
  c('Dubai', 'AE', 'United Arab Emirates', 25.2, 55.27, 2380),
  c('Abu Dhabi', 'AE', 'United Arab Emirates', 24.45, 54.38, 1020),
  c('Kuwait City', 'KW', 'Kuwait', 29.38, 47.99, 2300),
  c('Muscat', 'OM', 'Oman', 23.59, 58.41, 980),
  c('Salalah', 'OM', 'Oman', 17.02, 54.09, 620),
  c('Manama', 'BH', 'Bahrain', 26.23, 50.59, 870),
  // United States & Canada
  c('Los Angeles', 'US', 'United States', 34.05, -118.24, 760),
  c('Houston', 'US', 'United States', 29.76, -95.37, 690),
  c('New York', 'US', 'United States', 40.71, -74.01, 620),
  c('Washington DC', 'US', 'United States', 38.9, -77.04, 540),
  c('Boston', 'US', 'United States', 42.36, -71.06, 480),
  c('Chicago', 'US', 'United States', 41.88, -87.63, 1210),
  c('Toronto', 'CA', 'Canada', 43.65, -79.38, 330),
  c('Montreal', 'CA', 'Canada', 45.5, -73.57, 170),
  // Türkiye
  c('Istanbul', 'TR', 'Türkiye', 41.01, 28.98, 1420),
  c('Antalya', 'TR', 'Türkiye', 36.9, 30.7, 380),
  c('Trabzon', 'TR', 'Türkiye', 41.0, 39.72, 310),
  c('İzmir', 'TR', 'Türkiye', 38.42, 27.14, 268, 'TUR-EQ'),
  c('Ankara', 'TR', 'Türkiye', 39.93, 32.86, 180),
  c('Bodrum', 'TR', 'Türkiye', 37.03, 27.43, 168),
  c('Çeşme', 'TR', 'Türkiye', 38.32, 26.3, 97, 'TUR-EQ'),
  c('Kuşadası', 'TR', 'Türkiye', 37.86, 27.26, 47, 'TUR-EQ'),
  // Levant & North Africa
  c('Beirut', 'LB', 'Lebanon', 33.89, 35.5, 890, 'LBN-SE'),
  c('Mount Lebanon', 'LB', 'Lebanon', 33.98, 35.65, 160, 'LBN-SE'),
  c('Saida', 'LB', 'Lebanon', 33.56, 35.37, 70, 'LBN-SE'),
  c('Amman', 'JO', 'Jordan', 31.95, 35.93, 1340),
  c('Cairo', 'EG', 'Egypt', 30.04, 31.24, 1190),
  c('Sharm El Sheikh', 'EG', 'Egypt', 27.92, 34.33, 290),
  c('Marrakech', 'MA', 'Morocco', 31.63, -8.0, 300),
  c('Casablanca', 'MA', 'Morocco', 33.57, -7.59, 250),
  // Europe
  c('Munich', 'DE', 'Germany', 48.14, 11.58, 780),
  c('Frankfurt', 'DE', 'Germany', 50.11, 8.68, 250),
  c('Berlin', 'DE', 'Germany', 52.52, 13.4, 230),
  c('Paris', 'FR', 'France', 48.86, 2.35, 990),
  c('Nice', 'FR', 'France', 43.7, 7.27, 230),
  c('Geneva', 'CH', 'Switzerland', 46.2, 6.14, 390),
  c('Zurich', 'CH', 'Switzerland', 47.37, 8.54, 250),
  c('Vienna', 'AT', 'Austria', 48.21, 16.37, 260),
  c('Zell am See', 'AT', 'Austria', 47.32, 12.8, 150),
  c('Marbella', 'ES', 'Spain', 36.51, -4.88, 300),
  c('Barcelona', 'ES', 'Spain', 41.39, 2.17, 260),
  c('Milan', 'IT', 'Italy', 45.46, 9.19, 290),
  c('Rome', 'IT', 'Italy', 41.9, 12.5, 210),
  c('Sarajevo', 'BA', 'Bosnia & Herzegovina', 43.86, 18.41, 360),
  c('Tbilisi', 'GE', 'Georgia', 41.72, 44.79, 380),
  c('Batumi', 'GE', 'Georgia', 41.65, 41.64, 140),
  c('Baku', 'AZ', 'Azerbaijan', 40.41, 49.87, 470),
  // Asia–Pacific
  c('Bangkok', 'TH', 'Thailand', 13.76, 100.5, 1310),
  c('Phuket', 'TH', 'Thailand', 7.88, 98.39, 640),
  c('Kuala Lumpur', 'MY', 'Malaysia', 3.14, 101.69, 1100),
  c('Singapore', 'SG', 'Singapore', 1.35, 103.82, 260),
  c('Bali', 'ID', 'Indonesia', -8.65, 115.22, 186, 'IDN-VO'),
  c('Jakarta', 'ID', 'Indonesia', -6.2, 106.85, 172),
  c('Lombok', 'ID', 'Indonesia', -8.58, 116.1, 62),
  c('Manila', 'PH', 'Philippines', 14.6, 120.98, 118),
  c('Cebu', 'PH', 'Philippines', 10.32, 123.89, 13),
  c('Tuguegarao', 'PH', 'Philippines', 17.61, 121.73, 12, 'PHL-TY'),
  c('Malé', 'MV', 'Maldives', 4.18, 73.51, 310),
  c('Mumbai', 'IN', 'India', 19.08, 72.88, 210),
  c('New Delhi', 'IN', 'India', 28.61, 77.21, 180),
  c('Kochi', 'IN', 'India', 9.93, 76.27, 130),
  c('Tokyo', 'JP', 'Japan', 35.68, 139.69, 240),
  c('Seoul', 'KR', 'South Korea', 37.57, 126.98, 180),
  c('Sydney', 'AU', 'Australia', -33.87, 151.21, 310),
  c('Melbourne', 'AU', 'Australia', -37.81, 144.96, 240),
  // South & Central Asia
  c('Karachi', 'PK', 'Pakistan', 24.86, 67.01, 120),
  c('Islamabad', 'PK', 'Pakistan', 33.69, 73.05, 110),
  c('Sukkur', 'PK', 'Pakistan', 27.71, 68.86, 41, 'PAK-FL'),
  c('Lahore', 'PK', 'Pakistan', 31.55, 74.34, 39),
  c('Dhaka', 'BD', 'Bangladesh', 23.81, 90.41, 52),
  c('Chattogram', 'BD', 'Bangladesh', 22.36, 91.78, 6, 'BGD-TC'),
  c('Kabul', 'AF', 'Afghanistan', 34.53, 69.17, 38),
  c('Herat', 'AF', 'Afghanistan', 34.35, 62.2, 8, 'AFG-DP'),
  // Africa
  c('Port Sudan', 'SD', 'Sudan', 19.62, 37.22, 9, 'SDN-CF'),
  c('Atbara', 'SD', 'Sudan', 17.7, 33.99, 5),
  c('Mogadishu', 'SO', 'Somalia', 2.05, 45.32, 22),
  c('Addis Ababa', 'ET', 'Ethiopia', 9.03, 38.74, 26),
  c('Bahir Dar', 'ET', 'Ethiopia', 11.59, 37.39, 5, 'ETH-CF'),
  c('Kinshasa', 'CD', 'DR Congo', -4.44, 15.27, 2),
  c('Goma', 'CD', 'DR Congo', -1.67, 29.22, 2, 'COD-EP'),
  c('Zanzibar', 'TZ', 'Tanzania', -6.16, 39.2, 140),
  c('Cape Town', 'ZA', 'South Africa', -33.92, 18.42, 160),
  // Americas
  c('Port-au-Prince', 'HT', 'Haiti', 18.54, -72.34, 3, 'HTI-UN'),
];

export const TOTAL_ABROAD = CITIZEN_CITIES.reduce((s, x) => s + x.count, 0);

export const citizensInCountry = (iso2: string) =>
  CITIZEN_CITIES.filter((x) => x.iso2 === iso2).reduce((s, x) => s + x.count, 0);

export const citizensInCrisis = (crisisId: string) =>
  CITIZEN_CITIES.filter((x) => x.crisisId === crisisId).reduce((s, x) => s + x.count, 0);

export interface CountryCount {
  iso2: string;
  country: string;
  count: number;
}
export const CITIZENS_BY_COUNTRY: CountryCount[] = Object.values(
  CITIZEN_CITIES.reduce<Record<string, CountryCount>>((acc, x) => {
    (acc[x.iso2] ??= { iso2: x.iso2, country: x.country, count: 0 }).count += x.count;
    return acc;
  }, {}),
).sort((a, b) => b.count - a.count);

/** Why citizens are abroad — shares of the registered population. */
export const CITIZEN_PURPOSE = [
  { key: 'Leisure & family travel', share: 0.44 },
  { key: 'Study', share: 0.21 },
  { key: 'Business', share: 0.13 },
  { key: 'Medical treatment', share: 0.11 },
  { key: 'Official & diplomatic', share: 0.06 },
  { key: 'Long-term residence', share: 0.05 },
];

export const CITIZEN_AGE = [
  { key: '0–17', share: 0.17 },
  { key: '18–29', share: 0.29 },
  { key: '30–44', share: 0.26 },
  { key: '45–59', share: 0.18 },
  { key: '60+', share: 0.1 },
];

/** Registered citizens abroad by month, 2026 (thousands) — summer travel peak. */
export const CITIZENS_MONTHLY = [39.2, 38.6, 41.9, 44.3, 43.1, 58.7, 81.4, 86.2, 52.8, 46.5, TOTAL_ABROAD / 1000];
