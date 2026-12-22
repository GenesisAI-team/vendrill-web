import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const approvedFamilies = [
  'falta-de-tiempo',
  'falta-de-interes',
  'presupuesto',
  'autoridad',
  'proveedor-existente',
  'desconfianza',
  'experiencias-negativas',
  'prioridades',
  'aplazamiento',
  'competencia',
  'satisfaccion-actual',
  'desconocimiento-tecnologico',
  'rechazo-de-ia',
  'rentabilidad',
  'credibilidad',
  'saturacion-comercial',
  'evasion',
  'riesgo-contractual',
  'necesidades-sectoriales',
  'rechazo-definitivo',
];

const file = new URL('../../../datasets/objections/objections.es-ES.json', import.meta.url);
const datasetSource = readFileSync(file, 'utf8');
const dataset = JSON.parse(datasetSource) as {
  version: number;
  objections: { id: string; family: string; text: string }[];
};

it('uses the version 4 dataset format', () => {
  expect(dataset).toStrictEqual({ version: 4, objections: expect.any(Array) });
});

it('contains 180 objections, nine per approved family', () => {
  expect(dataset.objections).toHaveLength(180);
  expect(dataset.objections.map(({ family }) => family).sort()).toEqual(
    approvedFamilies.flatMap((family) => Array.from({ length: 9 }, () => family)).sort(),
  );
});

it('preserves the first 120 records byte for byte', () => {
  // Hash the original JSON records, excluding the version and the separator before obj-0121.
  const edition3Records = datasetSource.match(
    /^ {2}"objections": \[\n([\s\S]*?^ {6}"id": "obj-0120",\n[\s\S]*?^ {4}\})/m,
  )?.[1];
  expect(edition3Records && createHash('sha256').update(edition3Records).digest('hex')).toBe(
    '74c46caaea4966325f1c5ccd6e527cba216491367242bae930e6b05c1f53ece4',
  );
});

it('contains consecutive IDs and non-empty, unique normalized texts', () => {
  const texts = new Set<string>();
  for (const [index, objection] of dataset.objections.entries()) {
    expect(objection).toStrictEqual({
      id: `obj-${String(index + 1).padStart(4, '0')}`,
      family: expect.any(String),
      text: expect.any(String),
    });
    const { id, text } = objection;

    const normalized = text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-ES');
    expect(normalized, id).not.toBe('');
    expect(texts.has(normalized), id).toBe(false);
    texts.add(normalized);
  }
});
