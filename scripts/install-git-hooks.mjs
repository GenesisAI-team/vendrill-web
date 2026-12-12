import { lstatSync } from 'node:fs';
import process from 'node:process';

if (
  (process.env.CI && process.env.CI !== 'false') ||
  process.env.NODE_ENV === 'production' ||
  process.env.npm_config_production === 'true' ||
  process.env.HUSKY === '0' ||
  !lstatSync('.git', { throwIfNoEntry: false })
) {
  process.exit(0);
}

const { default: installHusky } = await import('husky');
const error = installHusky();

if (error) {
  throw new Error(`Husky installation failed: ${error.trim()}`);
}
