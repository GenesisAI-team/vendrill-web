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

it('uses the version 2 dataset format', () => {
  expect(dataset).toStrictEqual({ version: 2, objections: expect.any(Array) });
});

it('contains 80 objections, four per approved family', () => {
  expect(dataset.objections).toHaveLength(80);
  expect(dataset.objections.map(({ family }) => family).sort()).toEqual(
    approvedFamilies.flatMap((family) => [family, family, family, family]).sort(),
  );
});

it('contains valid, unique IDs and non-empty, unique normalized texts', () => {
  const ids = new Set<string>();
  const texts = new Set<string>();
  for (const objection of dataset.objections) {
    expect(objection).toStrictEqual({
      id: expect.stringMatching(/^obj-[0-9]{4}$/),
      family: expect.any(String),
      text: expect.any(String),
    });
    const { id, text } = objection;
    expect(ids.has(id), id).toBe(false);
    ids.add(id);

    const normalized = text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-ES');
    expect(normalized, id).not.toBe('');
    expect(texts.has(normalized), id).toBe(false);
    texts.add(normalized);
  }
});
