import { verifyToken } from "@clerk/backend";
import type { OwnerCheck } from "./owner";
import type { Settings } from "./settings";

/** Everything here is public. The public key can check a sign-in, but can't make one. */
export type ClerkKeys = { publishableKey: string; jwtKey: string; ownerId: string; url: string };

/** All four values, or null with the names of the missing ones. Half a setup never opens anything. */
export function clerkFrom(settings: Settings): { keys: ClerkKeys | null; missing: string[] } {
  const found = { CLERK_PUBLISHABLE_KEY: settings.CLERK_PUBLISHABLE_KEY, CLERK_JWT_PUBLIC_KEY: settings.CLERK_JWT_PUBLIC_KEY, ATTIC_OWNER_ID: settings.ATTIC_OWNER_ID, ATTIC_URL: settings.ATTIC_URL };
  const missing = Object.entries(found).filter(([, value]) => !value).map(([name]) => name);
  if (missing.length > 0) return { keys: null, missing };
  // A settings file keeps the key on one line, with \n for each line break.
  const jwtKey = found.CLERK_JWT_PUBLIC_KEY!.replaceAll("\\n", "\n");
  return { keys: { publishableKey: found.CLERK_PUBLISHABLE_KEY!, jwtKey, ownerId: found.ATTIC_OWNER_ID!, url: new URL(found.ATTIC_URL!).origin }, missing };
}

/** The one person whose id we know, signed in on our own page. Anyone else who signs in is a stranger. */
export const clerkOwner = ({ jwtKey, ownerId, url }: ClerkKeys): OwnerCheck => async (request) => {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return false;
  const claims = await verifyToken(token, { jwtKey, authorizedParties: [url] }).catch(() => null);
  // A token without the page it was made for is refused too: Clerk lets that one pass.
  return claims !== null && claims.azp === url && claims.sub === ownerId;
};

/** Clerk's own address for this app is written inside the publishable key. */
export function clerkHost(publishableKey: string): string {
  const host = atob(publishableKey.split("_")[2] ?? "").replace(/\$$/, "");
  if (!/^[a-z0-9.-]+\.[a-z]+$/i.test(host)) throw new Error("CLERK_PUBLISHABLE_KEY can't be read.");
  return host;
}
