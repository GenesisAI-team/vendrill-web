type Signal = 'SIGINT' | 'SIGTERM';

type Runtime = {
  env: NodeJS.ProcessEnv;
  on(signal: Signal, listener: () => void): unknown;
  off(signal: Signal, listener: () => void): unknown;
  stdout: { write(message: string): unknown };
  stderr: { write(message: string): unknown };
  exit(code: number): void;
  exitCode: NodeJS.Process['exitCode'];
};

type Server = {
  listen(options: { host: string; port: number }): Promise<string>;
  close(): Promise<void>;
};

const signals: Signal[] = ['SIGINT', 'SIGTERM'];

function readInteger(value: string | undefined, fallback: number, min: number, max: number) {
  if (value === undefined) return fallback;
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < min || number > max) {
    throw new RangeError('API configuration outside the supported range');
  }
  return number;
}

async function closeWithin(server: Server, runtime: Runtime, timeoutMs: number) {
  const deadline = setTimeout(() => {
    runtime.stderr.write('API shutdown deadline exceeded\n');
    // Exiting releases even sockets held by handlers that never finish.
    runtime.exit(1);
  }, timeoutMs);

  try {
    await server.close();
  } catch {
    runtime.stderr.write('API shutdown failed\n');
    runtime.exitCode = 1;
  } finally {
    clearTimeout(deadline);
  }
}

export async function runApi(
  createServer: (shutdownTimeoutMs: number) => Server | Promise<Server>,
  runtime: Runtime,
): Promise<void> {
  let server: Server | undefined;
  let timeoutMs = 5_000;
  let address: string;
  try {
    const port = readInteger(runtime.env.PORT, 3000, 0, 65_535);
    timeoutMs = readInteger(runtime.env.SHUTDOWN_TIMEOUT_MS, timeoutMs, 1, 30_000);
    server = await createServer(timeoutMs);
    address = await server.listen({ host: '127.0.0.1', port });
  } catch {
    runtime.stderr.write('API startup failed\n');
    runtime.exitCode = 1;
    if (server) await closeWithin(server, runtime, timeoutMs);
    return;
  }

  const listeningServer = server;
  let closing = false;
  const onSignal = async () => {
    if (closing) return;
    closing = true;
    await closeWithin(listeningServer, runtime, timeoutMs);
    for (const signal of signals) runtime.off(signal, onSignal);
  };

  for (const signal of signals) runtime.on(signal, onSignal);
  runtime.stdout.write(JSON.stringify({ event: 'listening', address }) + '\n');
}
