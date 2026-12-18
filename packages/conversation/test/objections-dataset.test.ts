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
const dataset = JSON.parse(readFileSync(file, 'utf8')) as {
  version: number;
  objections: { id: string; family: string; text: string }[];
};

it('uses the version 3 dataset format', () => {
  expect(dataset).toStrictEqual({ version: 3, objections: expect.any(Array) });
});

it('contains 120 objections, six per approved family', () => {
  expect(dataset.objections).toHaveLength(120);
  expect(dataset.objections.map(({ family }) => family).sort()).toEqual(
    approvedFamilies.flatMap((family) => Array.from({ length: 6 }, () => family)).sort(),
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
