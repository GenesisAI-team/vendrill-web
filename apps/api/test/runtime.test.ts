import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runApi } from '../src/runtime.js';

function pendingClose() {
  let resolve!: () => void;
  const promise = new Promise<void>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}

function harness(env: NodeJS.ProcessEnv = {}) {
  const signals = new EventEmitter();
  const stdout = vi.fn();
  const stderr = vi.fn();
  const exit = vi.fn<(code?: string | number | null) => never>();
  const runtime = {
    env,
    on: signals.on.bind(signals),
    off: signals.off.bind(signals),
    stdout: { write: stdout },
    stderr: { write: stderr },
    exit,
    exitCode: undefined,
  };
  const server = {
    listen: vi.fn().mockResolvedValue('http://127.0.0.1:43210'),
    close: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  };
  const create = vi.fn(() => server);
  const start = () => runApi(create, runtime);
  return { start, create, server, runtime, signals, stdout, stderr, exit };
}

describe('API process lifecycle', () => {
  afterEach(() => vi.useRealTimers());

  it('opens only loopback, announces the assigned address, and closes once', async () => {
    const { start, server, signals, stdout, stderr, runtime } = harness();
    const closing = pendingClose();
    server.close.mockReturnValue(closing.promise);

    await start();
    expect(server.listen).toHaveBeenCalledWith({ host: '127.0.0.1', port: 3000 });
    expect(stdout).toHaveBeenCalledExactlyOnceWith(
      '{"event":"listening","address":"http://127.0.0.1:43210"}\n',
    );

    signals.emit('SIGINT');
    signals.emit('SIGTERM');
    expect(server.close).toHaveBeenCalledTimes(1);
    expect(signals.listenerCount('SIGTERM')).toBe(1);
    closing.resolve();
    await vi.waitFor(() => expect(signals.listenerCount('SIGTERM')).toBe(0));
    expect(signals.listenerCount('SIGINT')).toBe(0);
    expect(stderr).not.toHaveBeenCalled();
    expect(runtime.exitCode).toBeUndefined();
  });

  it.each(['', '-1', '1.2', '65536'])(
    'rejects invalid PORT %j before creating the server',
    async (PORT) => {
      const { start, create, runtime, stdout, stderr } = harness({ PORT });
      await start();
      expect(create).not.toHaveBeenCalled();
      expect(runtime.exitCode).toBe(1);
      expect(stdout).not.toHaveBeenCalled();
      expect(stderr).toHaveBeenCalledExactlyOnceWith('API startup failed\n');
    },
  );

  it.each(['0', '30001'])(
    'rejects out-of-range shutdown deadline %s',
    async (SHUTDOWN_TIMEOUT_MS) => {
      const { start, create, runtime } = harness({ SHUTDOWN_TIMEOUT_MS });
      await start();
      expect(create).not.toHaveBeenCalled();
      expect(runtime.exitCode).toBe(1);
    },
  );

  it('closes after a failed listen without announcing or leaking the error detail', async () => {
    const { start, server, runtime, signals, stdout, stderr } = harness({ PORT: '0' });
    server.listen.mockRejectedValue(new Error('synthetic listen failure'));
    await start();
    expect(server.close).toHaveBeenCalledTimes(1);
    expect(stdout).not.toHaveBeenCalled();
    expect(stderr).toHaveBeenCalledExactlyOnceWith('API startup failed\n');
    expect(runtime.exitCode).toBe(1);
    expect(signals.listenerCount('SIGINT')).toBe(0);
  });

  it('fails once the deadline elapses with the close still pending', async () => {
    vi.useFakeTimers();
    const { start, server, signals, stderr, exit } = harness({ SHUTDOWN_TIMEOUT_MS: '15' });
    const closing = pendingClose();
    server.close.mockReturnValue(closing.promise);

    await start();
    signals.emit('SIGTERM');
    await vi.advanceTimersByTimeAsync(14);
    expect(exit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(stderr).toHaveBeenCalledExactlyOnceWith('API shutdown deadline exceeded\n');
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
    closing.resolve();
    await closing.promise;
  });

  it('exits in failure if close rejects and removes signal listeners', async () => {
    const { start, server, runtime, signals, stderr } = harness();
    server.close.mockRejectedValue(new Error('synthetic close failure'));
    await start();
    signals.emit('SIGTERM');
    await vi.waitFor(() => expect(runtime.exitCode).toBe(1));
    expect(stderr).toHaveBeenCalledExactlyOnceWith('API shutdown failed\n');
    expect(signals.listenerCount('SIGTERM')).toBe(0);
  });
});
