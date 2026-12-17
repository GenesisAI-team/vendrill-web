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

it('contains two unique objections per approved family in version 1', () => {
  const file = new URL('../../../datasets/objections/objections.es-ES.json', import.meta.url);
  const dataset = JSON.parse(readFileSync(file, 'utf8')) as {
    version: number;
    objections: { id: string; family: string; text: string }[];
  };

  expect(dataset.version).toBe(1);
  expect(dataset.objections.map(({ family }) => family).sort()).toEqual(
    approvedFamilies.flatMap((family) => [family, family]).sort(),
  );

  const ids = new Set<string>();
  const texts = new Set<string>();
  for (const { id, text } of dataset.objections) {
    expect(id).toMatch(/^obj-[0-9]{4}$/);
    expect(ids.has(id), id).toBe(false);
    ids.add(id);

    const normalized = text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-ES');
    expect(normalized, id).not.toBe('');
    expect(texts.has(normalized), id).toBe(false);
    texts.add(normalized);
  }
});
