import data from './ringRoute.json';
import { buildNet, type RouteData } from './ringMatch';

// Loop geometry + stops, built once. Route: © OpenStreetMap contributors (ODbL), simplified to 2 m.
export const ringNet = buildNet(data as RouteData);
export const ringLine = (data as RouteData).hat;
