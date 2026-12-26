import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { get } from 'node:http';
import { createServer } from 'node:net';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { URL } from 'node:url';

const host = '127.0.0.1';
const limit = 5_000;
const main = new URL('../dist/main.js', import.meta.url);
const fixture = new URL('./fixtures/drain.mjs', import.meta.url);

function launch(context, entry = main, env = {}) {
  const child = fork(entry, {
    env: { PORT: '0', ...env },
    execArgv: ['--no-strip-types'],
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });

  const state = { stdout: '', stderr: '', messages: [], finished: false, error: undefined };
  child.stdout.setEncoding('utf8').on('data', (chunk) => (state.stdout += chunk));
  child.stderr.setEncoding('utf8').on('data', (chunk) => (state.stderr += chunk));
  child.on('message', (message) => state.messages.push(message));
  child.on('error', (error) => (state.error = error));
  const completion = new Promise((resolve) => {
    child.once('close', (code, signal) => {
      state.finished = true;
      resolve({ code, signal });
    });
  });

  async function waitFor(check, description) {
    const deadline = performance.now() + limit;
    while (!check() && !state.finished && performance.now() < deadline) {
      await delay(10);
    }
    if (state.error) throw state.error;
    assert.ok(check(), `${description} missing. stderr: ${state.stderr}`);
  }

  async function finished() {
    await waitFor(() => state.finished, 'process exit');
    return completion;
  }

  context.after(async () => {
    if (!state.finished) child.kill('SIGKILL');
    await finished();
  });

  return {
    child,
    state,
    finished,
    waitForStartup: () => waitFor(() => state.stdout !== '' || state.finished, 'startup result'),
    waitForMessage: (message) => waitFor(() => state.messages.includes(message), message),
    async port() {
      await waitFor(() => state.stdout.includes('\n'), 'listening announcement');
      const announcement = JSON.parse(state.stdout.trim());
      assert.equal(announcement.event, 'listening');
      const address = new URL(announcement.address);
      assert.equal(address.protocol, 'http:');
      assert.equal(address.hostname, host);
      assert.ok(Number(address.port) > 0);
      return Number(address.port);
    },
  };
}

function request(port, path = '/health/live') {
  return new Promise((resolve, reject) => {
    const req = get({ host, port, path, agent: false }, (res) => {
      res.setEncoding('utf8');
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () =>
        resolve({ status: res.statusCode, type: res.headers['content-type'], body }),
      );
      res.on('error', reject);
    });
    req.on('error', reject);
    req.setTimeout(limit, () => req.destroy(new Error('HTTP request deadline exceeded')));
  });
}

async function waitForRefusal(port) {
  const deadline = performance.now() + 1_500;
  while (performance.now() < deadline) {
    try {
      await request(port);
    } catch (error) {
      if (error.code === 'ECONNREFUSED') return;
      if (error.code !== 'ECONNRESET') throw error;
    }
    await delay(15);
  }
  assert.fail('listener still accepts new connections');
}

test('the compiled entry serves the exact contract on an ephemeral loopback port', async (context) => {
  const runtime = launch(context, main, { SENTRY_DEBUG: 'true' });
  const port = await runtime.port();
  const response = await request(port);
  assert.equal(response.status, 200);
  assert.equal(response.type.split(';')[0], 'application/json');
  assert.equal(response.body, '{"status":"ok"}');
  assert.equal((await request(port, '/missing')).status, 404);
  assert.ok(runtime.child.kill('SIGTERM'));
  assert.deepEqual(await runtime.finished(), { code: 0, signal: null });
  assert.equal(runtime.state.stderr, '');
  await waitForRefusal(port);
});

test('the compiled entry exchanges a simulated PCM turn over WebSocket', async (context) => {
  const runtime = launch(context);
  const port = await runtime.port();
  const socket = new globalThis.WebSocket(`ws://${host}:${port}/voice/offline/v1`);
  socket.binaryType = 'arraybuffer';
  context.after(() => socket.close());

  const received = [];
  const pcm = Uint8Array.of(0x10, 0x00, 0xf0, 0xff);
  const closed = new Promise((resolve) =>
    socket.addEventListener('close', resolve, { once: true }),
  );
  socket.addEventListener('message', ({ data }) => {
    received.push(typeof data === 'string' ? JSON.parse(data) : new Uint8Array(data));
  });
  const result = await Promise.race([
    closed,
    delay(limit, undefined, { ref: false }),
    new Promise((_, reject) => {
      socket.addEventListener('error', () => reject(new Error('WebSocket error')), { once: true });
      socket.addEventListener(
        'open',
        () => {
          socket.send('start');
          socket.send(pcm);
          socket.send('end-turn');
        },
        { once: true },
      );
    }),
  ]);

  assert.equal(result?.code, 1000);
  assert.equal(result.reason, 'completed');
  assert.deepEqual(received, [{ type: 'ready' }, pcm, { type: 'turn-complete' }]);
  assert.ok(runtime.child.kill('SIGTERM'));
  assert.deepEqual(await runtime.finished(), { code: 0, signal: null });
});

test('the compiled entry streams two fragmented turns over one WebSocket', async (context) => {
  const runtime = launch(context);
  const port = await runtime.port();
  const socket = new globalThis.WebSocket(`ws://${host}:${port}/voice/offline/v2`);
  socket.binaryType = 'arraybuffer';
  context.after(() => socket.close());

  const first = Uint8Array.of(0x10, 0x00);
  const second = Uint8Array.of(0x20, 0x00);
  const exchanged = [];
  let completed = 0;
  const closed = new Promise((resolve, reject) => {
    socket.addEventListener('error', () => reject(new Error('WebSocket error')), { once: true });
    socket.addEventListener('close', resolve, { once: true });
    socket.addEventListener('open', () => socket.send('start'), { once: true });
    socket.addEventListener('message', ({ data }) => {
      if (typeof data !== 'string') {
        exchanged.push(new Uint8Array(data));
        return;
      }
      const event = JSON.parse(data);
      exchanged.push(event.type);
      if (event.type === 'turn-complete') completed++;
      if (completed === 2) {
        socket.send('close');
      } else if (event.type === 'ready' || event.type === 'turn-complete') {
        socket.send('start-turn');
        socket.send(completed === 0 ? first : second);
        socket.send(completed === 0 ? second : first);
        socket.send('end-turn');
      }
    });
  });
  const result = await Promise.race([closed, delay(limit, undefined, { ref: false })]);
  assert.equal(result?.code, 1000);
  assert.equal(result.reason, 'cancelled');
  assert.deepEqual(exchanged, [
    'ready',
    first,
    second,
    'turn-complete',
    second,
    first,
    'turn-complete',
  ]);
  assert.ok(runtime.child.kill('SIGTERM'));
  assert.deepEqual(await runtime.finished(), { code: 0, signal: null });
});

test('the compiled entry fails closed without a key for the enabled voice stream', async (context) => {
  const runtime = launch(context, main, { VOICE_STREAM_BACKEND: 'gemini-live' });
  assert.deepEqual(await runtime.finished(), { code: 1, signal: null });
  assert.equal(runtime.state.stdout, '');
  assert.equal(runtime.state.stderr, 'API startup failed\n');
});

test('the compiled entry can start with voice enabled without connecting upstream', async (context) => {
  const runtime = launch(context, main, {
    VOICE_STREAM_BACKEND: 'gemini-live',
    GEMINI_API_KEY: 'synthetic-key-for-no-connection-smoke',
  });
  const port = await runtime.port();
  assert.equal((await request(port)).body, '{"status":"ok"}');
  assert.ok(runtime.child.kill('SIGTERM'));
  assert.deepEqual(await runtime.finished(), { code: 0, signal: null });
  assert.equal(runtime.state.stderr, '');
});

test('the compiled entry rejects an unsafe Sentry destination without printing it', async (context) => {
  const runtime = launch(context, main, {
    SENTRY_DSN: 'https://0123456789abcdef0123456789abcdef@synthetic.invalid/42',
    SENTRY_DEBUG: 'true',
  });
  await runtime.waitForStartup();
  assert.equal(runtime.state.stdout, '');
  assert.deepEqual(await runtime.finished(), { code: 1, signal: null });
  assert.equal(runtime.state.stderr, 'API startup failed\n');
});

test('a valid synthetic DSN does not require a network check to start or serve liveness', async (context) => {
  const runtime = launch(context, main, {
    SENTRY_DSN: 'https://00000000000000000000000000000000@o1.ingest.us.sentry.io/42',
  });
  const port = await runtime.port();
  assert.deepEqual(await request(port), {
    status: 200,
    type: 'application/json; charset=utf-8',
    body: '{"status":"ok"}',
  });
  assert.ok(runtime.child.kill('SIGINT'));
  assert.deepEqual(await runtime.finished(), { code: 0, signal: null });
  assert.equal(runtime.state.stderr, '');
});

test('the compiled entry fails without announcing a port held by another server', async (context) => {
  const occupied = createServer();
  await new Promise((resolve, reject) => {
    occupied.once('error', reject);
    occupied.listen(0, host, resolve);
  });
  context.after(() => new Promise((resolve) => occupied.close(resolve)));

  const runtime = launch(context, main, { PORT: String(occupied.address().port) });
  assert.deepEqual(await runtime.finished(), { code: 1, signal: null });
  assert.equal(runtime.state.stdout, '');
  assert.equal(runtime.state.stderr, 'API startup failed\n');
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  test(`${signal} stops accepting, drains the request and waits for resource closure`, async (context) => {
    const runtime = launch(context, fixture, { SHUTDOWN_TIMEOUT_MS: '3000' });
    const port = await runtime.port();
    const response = request(port, '/test/drain');
    // Register rejection handling before waiting for the child's synchronization.
    void response.catch(() => {});
    await runtime.waitForMessage('request-started');

    const started = performance.now();
    assert.ok(runtime.child.kill(signal));
    await waitForRefusal(port);
    assert.equal(runtime.state.finished, false);
    assert.equal(runtime.state.messages.includes('resource-closing'), false);

    runtime.child.send('release-request');
    assert.equal((await response).body, '{"status":"drained"}');
    await runtime.waitForMessage('resource-closing');
    assert.equal(runtime.state.finished, false);
    runtime.child.send('release-resource');

    assert.deepEqual(await runtime.finished(), { code: 0, signal: null });
    assert.ok(performance.now() - started < 3_000);
    assert.deepEqual(runtime.state.messages, [
      'request-started',
      'resource-closing',
      'resource-closed',
    ]);
  });
}

test('exceeding the deadline terminates the child and releases the held socket', async (context) => {
  const runtime = launch(context, fixture, { SHUTDOWN_TIMEOUT_MS: '200' });
  const port = await runtime.port();
  const response = assert.rejects(request(port, '/test/drain'), { code: 'ECONNRESET' });
  void response.catch(() => {});
  await runtime.waitForMessage('request-started');

  const started = performance.now();
  assert.ok(runtime.child.kill('SIGTERM'));
  assert.deepEqual(await runtime.finished(), { code: 1, signal: null });
  assert.ok(performance.now() - started < 2_000);
  assert.equal(runtime.state.stderr, 'API shutdown deadline exceeded\n');
  await response;
  await waitForRefusal(port);
});
