import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, URL } from 'node:url';
import { ESLint } from 'eslint';

const eslint = new ESLint();
const ruleId = 'conversation/domain-imports';
const domain = 'packages/conversation/src/domain';
const source = `${domain}/example.ts`;
const nested = `${domain}/one/two/three/four/five/example.ts`;

async function diagnose(code, filePath = source, engine = eslint) {
  const [{ messages }] = await engine.lintText(code, { filePath });
  return messages.filter((message) => message.ruleId === ruleId);
}

async function assertRejected(code, specifier, filePath, engine) {
  const diagnostics = await diagnose(code, filePath, engine);
  assert.equal(diagnostics.length, 1);
  assert.equal(diagnostics[0].severity, 2);
  assert.ok(diagnostics[0].message.includes(specifier));
}

for (const specifier of [
  '../application/clock.js',
  '../infrastructure/clock.js',
  '../adapters/clock.js',
  '../presentation/clock.js',
  '../utils/clock.js',
  '../config/clock.js',
  '../providers/clock.js',
  '../future-folder/clock.js',
  '../standalone.js',
  '../domain-other/clock.js',
  './nested/../../future-folder/clock.js',
  '../../other-module.js',
  '../../../other-package/src/domain/clock.js',
  '../../../../apps/api/src/server.js',
  './test/clock.js',
  './fixtures/clock.js',
  './clock.spec.js',
  './node_modules/example/index.js',
  './dist/index.js',
  '@vendrill/conversation',
  '#clock',
  'external-clock',
  'path',
  '/clock.js',
]) {
  test(`rechaza ruta ${specifier}`, () =>
    assertRejected(`import ${JSON.stringify(specifier)};`, specifier));
}

test('rechaza ruta externa desde cinco niveles de profundidad', () => {
  const specifier = '../../../../../../future-folder/clock.js';
  return assertRejected(`import '${specifier}';`, specifier, nested);
});

for (const [name, code, filePath = source] of [
  ['reexport nombrado', "export { join } from 'node:path';"],
  ['reexport global', "export * from 'node:path';"],
  ['import dinámico', "export const path = import('node:path');"],
  ['import dinámico con plantilla', 'export const path = import(`node:path`);'],
  ['import type', "import type { Stats } from 'node:path'; export type Item = Stats;"],
  ['import en posición de tipo', "export type Item = import('node:path').Stats;"],
  ['import igual a require', "import path = require('node:path'); export { path };"],
  ['require directo', "require('node:path');", `${domain}/example.cjs`],
  ['module.require directo', "module.require('node:path');", `${domain}/example.cjs`],
]) {
  test(`rechaza ${name} externo`, () => assertRejected(code, 'node:path', filePath));
}

for (const [code, filePath] of [
  ['export const load = (name) => import(name);', source],
  ['module.require(name);', `${domain}/example.cjs`],
]) {
  test(`exige destino literal para ${code}`, async () => {
    const [diagnostic] = await diagnose(code, filePath);
    assert.equal(diagnostic?.messageId, 'literalRequired');
  });
}

for (const filePath of [
  'packages/conversation/smoke.mjs',
  'packages/conversation/test/example.test.ts',
  `${domain}/example.test.ts`,
  `${domain}/fixtures/example.ts`,
  'packages/conversation/src/future-folder/example.ts',
  'apps/api/src/example.ts',
]) {
  test(`excluye ${filePath} del gate de dominio`, async () => {
    const [{ messages }] = await eslint.lintText("import 'node:path';", { filePath });
    assert.deepEqual(messages, []);
  });
}

const sandbox = mkdtempSync(join(tmpdir(), 'vendrill-domain-lint-'));
after(() => rmSync(sandbox, { recursive: true, force: true }));

function fixture(path, contents) {
  const target = join(sandbox, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, contents);
  return target;
}

fixture('packages/conversation/package.json', '{"type":"module"}');
fixture(`${domain}/value.ts`, 'export const value = 1;');
fixture(`${domain}/one/value.ts`, 'export const value = 2;');
fixture(`${domain}/two/value.ts`, 'export const value = 3;');
fixture(`${domain}/utils/value.ts`, 'export const value = 4;');
fixture(`${domain}/types.d.ts`, 'export type Value = number;');
fixture(`${domain}/types-dir/index.d.ts`, 'export type Value = number;');
fixture(`${domain}/indexed/index.cjs`, 'module.exports = 1;');
fixture(`${domain}/indexed/package.json`, '{"main":"index.cjs"}');
fixture(`${domain}/redirect/package.json`, '{"main":"../../outside.cjs"}');
const outside = fixture('packages/conversation/src/outside.cjs', 'module.exports = 2;');
fixture(`${domain}/local.ts`, 'export const value = 4;');
symlinkSync(outside, join(sandbox, domain, 'linked.ts'));
symlinkSync('local.ts', join(sandbox, domain, 'linked-local.ts'));
symlinkSync(dirname(outside), join(sandbox, domain, 'linked-folder'), 'dir');

const fixtureESLint = new ESLint({
  cwd: sandbox,
  overrideConfigFile: fileURLToPath(new URL('../eslint.config.mjs', import.meta.url)),
});

for (const [name, code, filePath = source] of [
  ['misma carpeta con sustitución JS a TS', "import './value.js';"],
  ['descendiente', "import './one/value.js';"],
  ['carpeta utils dentro de la frontera', "import './utils/value.js';"],
  ['hermana', "import '../two/value.js';", `${domain}/one/example.ts`],
  ['ascendente desde cinco niveles', "import '../../../../../value.js';", nested],
  ['destino interno normalizado', "import './one/../two/../value.js';"],
  ['declaración TypeScript', "export type Value = import('./types.js').Value;"],
  [
    'declaración TypeScript con modo require',
    "export type Value = import('./types-dir', { with: { 'resolution-mode': 'require' } }).Value;",
  ],
  ['enlace a archivo interno', "import './linked-local.js';"],
  ['índice CommonJS de paquete local', "require('./indexed');", `${domain}/example.cjs`],
]) {
  test(`acepta ${name}`, async () => {
    const [{ messages }] = await fixtureESLint.lintText(code, { filePath });
    assert.deepEqual(messages, []);
  });
}

for (const [specifier, filePath, code] of [
  ['./linked.js', source, "import './linked.js';"],
  ['./linked-folder/outside.cjs', source, "import './linked-folder/outside.cjs';"],
  ['./redirect', `${domain}/example.cjs`, "require('./redirect');"],
  ['./missing.js', source, "import './missing.js';"],
  ['./types.js', source, "import './types.js';"],
]) {
  test(`rechaza dependencia efectiva ${specifier}`, () =>
    assertRejected(code, specifier, filePath, fixtureESLint));
}

test('el gate se aplica al archivo productivo que compila el paquete', async () => {
  const filePath = resolve(domain, 'elapsed-duration.ts');
  const [result] = await eslint.lintFiles([filePath]);
  assert.deepEqual(result.messages, []);
  await assertRejected("import 'node:path';", 'node:path', filePath);
});
