import { describe, expect, it } from 'vitest';

import { selectScenarioDifficulty } from '../src/domain/scenario-difficulty.js';

// Vectores v1 obtenidos con el inverso modular, usando aritmética entera en Python.
const boundaries = [
  [0, 86_607_419, 'facil'],
  [4_999_999, 98_970_820, 'facil'],
  [5_000_000, 81_607_419, 'normal'],
  [19_999_999, 83_970_820, 'normal'],
  [20_000_000, 66_607_419, 'dificil'],
  [54_999_999, 48_970_820, 'dificil'],
  [55_000_000, 31_607_419, 'experto'],
  [84_999_999, 18_970_820, 'experto'],
  [85_000_000, 1_607_419, 'extremo'],
  [99_999_999, 3_970_820, 'extremo'],
] as const;

describe('selectScenarioDifficulty', () => {
  it.each(boundaries)('asigna la posición v1 %i para la semilla %i a %s', (_, seed, difficulty) => {
    expect(selectScenarioDifficulty(seed)).toBe(difficulty);
  });

  it.each([
    [0, 'dificil'],
    [-0, 'dificil'],
    [99_999_999, 'experto'],
  ] as const)('acepta la semilla límite %i', (seed, difficulty) => {
    expect(selectScenarioDifficulty(seed)).toBe(difficulty);
  });

  it('reproduce el resultado v1 al intercalar semillas diferentes', () => {
    const seeds = [42, 1, 3, 42];

    expect(seeds.map(selectScenarioDifficulty)).toEqual([
      'dificil',
      'extremo',
      'normal',
      'dificil',
    ]);
    expect(seeds.toReversed().map(selectScenarioDifficulty)).toEqual([
      'dificil',
      'normal',
      'extremo',
      'dificil',
    ]);
  });

  it.each(
    [
      -1,
      100_000_000,
      0.5,
      Number.MAX_SAFE_INTEGER + 1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      '42',
      42n,
      true,
      null,
      undefined,
      [42],
    ].map((seed) => ({ seed })),
  )('rechaza la semilla inválida $seed', ({ seed }) => {
    expect(() => selectScenarioDifficulty(seed as number)).toThrow(RangeError);
  });
});
