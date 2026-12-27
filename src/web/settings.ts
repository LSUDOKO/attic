import { createContext, use } from "react";

/** What the server tells every page before anyone signs in. */
export type Limits = { visitMinutes: number; familyHours: number; visitsPerDay: number; machines: number; attempts: number; repairMinutes: number };
export type PublicSettings = { limits: Limits; role: string; clerkKey?: string | null; sentryDsn?: string | null; voice?: boolean; box?: boolean; model?: boolean };
export const SettingsContext = createContext<PublicSettings>({ role: "all" } as PublicSettings);
export const useSettings = () => use(SettingsContext);
