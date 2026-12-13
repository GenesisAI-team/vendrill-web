import process from 'node:process';
import { runApi } from '../../dist/runtime.js';
import { createServer } from '../../dist/server.js';

const request = Promise.withResolvers();
const resource = Promise.withResolvers();

process.on('message', (message) => {
  if (message === 'release-request') request.resolve();
  if (message === 'release-resource') resource.resolve();
});

await runApi(() => {
  const server = createServer();
  server.get('/test/drain', async () => {
    process.send('request-started');
    await request.promise;
    return { status: 'drained' };
  });
  server.addHook('onClose', async () => {
    process.send('resource-closing');
    await resource.promise;
    await new Promise((resolve, reject) => {
      process.send('resource-closed', (error) => (error ? reject(error) : resolve()));
    });
    process.disconnect();
  });
  return server;
}, process);
