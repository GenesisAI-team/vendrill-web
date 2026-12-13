import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';

const eslint = new ESLint();
const ruleId = 'conversation/domain-imports';
const source = 'packages/conversation/src/nested/example.ts';
const nodeModule = 'node:path';
const cases = [
  [
    'import de aplicación',
    "import '../../../../apps/api/src/server.js';",
    '../../../../apps/api/src/server.js',
  ],
  ['import de adaptador', "import '../adapters/clock.js';", '../adapters/clock.js'],
  [
    'import de infraestructura',
    "import '../infrastructure/clock.js';",
    '../infrastructure/clock.js',
  ],
  ['import de capa de aplicación', "import '../application/clock.js';", '../application/clock.js'],
  ['import externo', "import 'external-clock';", 'external-clock'],
  ['import por nombre de workspace', "import '@vendrill/conversation';", '@vendrill/conversation'],
  ['import Node sin prefijo', "import 'path';", 'path'],
  ['reexport nombrado', "export { join } from 'node:path';", nodeModule],
  ['reexport global', "export * from 'node:path';", nodeModule],
  ['import dinámico', "export const path = import('node:path');", nodeModule],
  ['import dinámico con plantilla', 'export const path = import(`node:path`);', nodeModule],
  ['import type', "import type { Stats } from 'node:fs'; export type Item = Stats;", 'node:fs'],
  ['import en posición de tipo', "export type Item = import('node:fs').Stats;", 'node:fs'],
  ['import igual a require', "import path = require('node:path'); export { path };", nodeModule],
  ['require directo', "require('node:path');", nodeModule, 'packages/conversation/src/example.cjs'],
  [
    'module.require directo',
    "module.require('node:path');",
    nodeModule,
    'packages/conversation/src/example.cjs',
  ],
];

for (const [name, code, specifier, filePath = source] of cases) {
  test(`rechaza ${name}`, async () => {
    const [{ messages }] = await eslint.lintText(code, { filePath });
    const diagnostics = messages.filter((message) => message.ruleId === ruleId);
    assert.equal(diagnostics.length, 1);
    assert.ok(diagnostics[0].message.includes(specifier));
    assert.equal(diagnostics[0].severity, 2);
  });
}

test('rechaza un destino dinámico sin especificador literal', async () => {
  const [{ messages }] = await eslint.lintText('export const load = (name) => import(name);', {
    filePath: source,
  });
  const diagnostic = messages.find((message) => message.ruleId === ruleId);
  assert.equal(diagnostic?.messageId, 'literalRequired');
});

test('acepta imports y reexports relativos dentro del dominio', async () => {
  const [{ messages }] = await eslint.lintText(
    "import './neighbor.js'; export * from '../elapsed-duration.js';",
    { filePath: source },
  );
  assert.deepEqual(messages, []);
});

for (const filePath of [
  'packages/conversation/smoke.mjs',
  'packages/conversation/test/example.test.ts',
  'packages/conversation/src/example.test.ts',
  'packages/conversation/src/adapters/example.ts',
  'apps/api/src/example.ts',
]) {
  test(`permite infraestructura en ${filePath}`, async () => {
    const [{ messages }] = await eslint.lintText("import 'node:path';", { filePath });
    assert.deepEqual(messages, []);
  });
}
