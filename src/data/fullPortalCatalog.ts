// Game URLs are stored exclusively server-side and never shipped in the client bundle.
export type RawCatalogTuple = [
  string,   // title
  string,   // category
  string,   // engine
  string[], // portals
  string[]  // reserved
];

export const FULL_PORTAL_GAMES: RawCatalogTuple[] = [];
export const RAW_FULL_CATALOG: RawCatalogTuple[] = [];
