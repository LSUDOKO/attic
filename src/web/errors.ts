import { BrowserClient, defaultStackParser, getCurrentScope, globalHandlersIntegration, makeFetchTransport } from "@sentry/browser";
import { onlyWhereItBroke } from "../privacy";

/** Loaded only when error reports are set up. Sends which error it was and where in our code, and nothing else. */
export function startReports(dsn: string, transport: typeof makeFetchTransport = makeFetchTransport): BrowserClient {
  const client = new BrowserClient({
    dsn, environment: "page", transport, stackParser: defaultStackParser,
    integrations: [globalHandlersIntegration()], maxBreadcrumbs: 0, sendClientReports: false,
    dataCollection: { userInfo: false },
    beforeSend: onlyWhereItBroke,
  });
  getCurrentScope().setClient(client);
  client.init();
  return client;
}
