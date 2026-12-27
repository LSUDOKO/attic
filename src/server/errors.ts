import { captureException, flush, init } from "@sentry/bun";
import { onlyWhereItBroke } from "../privacy";

/** Error reports for the owner of the site. Without an address nothing is sent. */
export function startErrorReports(dsn: string | undefined, role: string, more: Partial<Parameters<typeof init>[0]> = {}): (error: unknown) => void {
  if (!dsn) return () => {};
  init({
    dsn, environment: role,
    // Their extras would collect requests, console lines and the computer's name.
    defaultIntegrations: false, maxBreadcrumbs: 0, includeServerName: false, sendClientReports: false,
    dataCollection: { userInfo: false },
    beforeSend: onlyWhereItBroke,
    ...more,
  });
  return (error) => void captureException(error instanceof Error ? error : new Error("not an error"));
}
export const lastReports = () => flush(2_000);
