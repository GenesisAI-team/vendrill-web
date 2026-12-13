import process from 'node:process';
import { runApi } from './runtime.js';
import { createServer } from './server.js';

await runApi(createServer, process);
