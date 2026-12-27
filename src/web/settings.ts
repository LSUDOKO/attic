import { createContext, use } from "react";

/** What the server tells every page before anyone signs in. */
export type PublicSettings = { role: string; clerkKey?: string | null; sentryDsn?: string | null; voice?: boolean; model?: boolean };
export const SettingsContext = createContext<PublicSettings>({ role: "all" });
export const useSettings = () => use(SettingsContext);
