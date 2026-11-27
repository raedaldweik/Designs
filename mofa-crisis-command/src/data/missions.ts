/** SYNTHETIC — a subset of diplomatic missions shown on the globe (illustrative locations and status). */
export interface Mission {
  city: string;
  kind: 'Embassy' | 'Consulate General' | 'Permanent Mission';
  lat: number;
  lng: number;
  status: 'Operational' | 'Limited' | 'Relocated';
}
const m = (city: string, lat: number, lng: number, kind: Mission['kind'] = 'Embassy', status: Mission['status'] = 'Operational'): Mission => ({
  city, kind, lat, lng, status,
});
export const MISSIONS: Mission[] = [
  m('Ankara', 39.93, 32.86), m('Istanbul', 41.01, 28.98, 'Consulate General'), m('Beirut', 33.89, 35.5, 'Embassy', 'Limited'),
  m('Port Sudan', 19.62, 37.22, 'Embassy', 'Relocated'), m('Islamabad', 33.69, 73.05), m('Karachi', 24.86, 67.01, 'Consulate General'),
  m('Dhaka', 23.81, 90.41), m('Mogadishu', 2.05, 45.32), m('Nairobi', -1.29, 36.82), m('Manila', 14.6, 120.98),
  m('Addis Ababa', 9.03, 38.74), m('Kabul', 34.53, 69.17), m('Jakarta', -6.2, 106.85), m('London', 51.507, -0.128),
  m('Washington DC', 38.9, -77.04), m('New York', 40.75, -73.97, 'Permanent Mission'), m('Paris', 48.86, 2.35), m('Berlin', 52.52, 13.4),
  m('Geneva', 46.2, 6.14, 'Permanent Mission'), m('Cairo', 30.04, 31.24), m('Amman', 31.95, 35.93), m('Riyadh', 24.71, 46.68),
  m('Abu Dhabi', 24.45, 54.38), m('Kuwait City', 29.38, 47.99), m('Muscat', 23.59, 58.41), m('Bangkok', 13.76, 100.5),
  m('Kuala Lumpur', 3.14, 101.69), m('Tokyo', 35.68, 139.69), m('New Delhi', 28.61, 77.21), m('Brussels', 50.85, 4.35),
  m('Rome', 41.9, 12.5), m('Madrid', 40.42, -3.7), m('Pretoria', -25.75, 28.19), m('Brasília', -15.79, -47.88), m('Canberra', -35.28, 149.13),
];
