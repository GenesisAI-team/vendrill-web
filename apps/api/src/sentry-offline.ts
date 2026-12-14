import { randomUUID } from 'node:crypto';
import { createTransport, NodeClient } from '@sentry/node';
import type { ReportFailure } from './server.js';

type ReceiveEnvelope = (body: string | Uint8Array) => void | Promise<void>;

export function createOfflineSentry(receive: ReceiveEnvelope) {
  const client = new NodeClient({
    dsn: 'https://offline@example.invalid/1',
    integrations: [],
    enableOpenTelemetrySetup: false,
    enableRuntimeChannelInjection: false,
    includeServerName: false,
    attachStacktrace: false,
    stackParser: () => [],
    sendClientReports: false,
    debug: false,
    transport: (options) =>
      createTransport(options, async ({ body }) => {
        await receive(body);
        return {};
      }),
  });

  const report: ReportFailure = () => {
    // Send a fully prepared event so Sentry never merges ambient scope or request data.
    client.sendEvent({
      event_id: randomUUID().replaceAll('-', ''),
      message: 'http_handler_failure',
    });
  };

  return { report, close: (timeoutMs: number) => client.close(timeoutMs) };
}
