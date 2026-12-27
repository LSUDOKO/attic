import type { Settings } from "./settings";

/** Says whether a request comes from the owner. With nothing set up, nobody is. */
export type OwnerCheck = (request: Request, address: string | undefined) => Promise<boolean>;

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/** For work on one's own computer only. It never opens in production, or behind a proxy. */
export const localOwner = (settings: Settings): OwnerCheck => async (request, address) =>
  settings.ATTIC_LOCAL_OWNER === "1" && !settings.production && LOOPBACK.has(address ?? "") && !request.headers.has("x-forwarded-for");
