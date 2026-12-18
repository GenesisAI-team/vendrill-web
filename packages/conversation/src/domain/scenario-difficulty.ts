export type ScenarioDifficulty = 'facil' | 'normal' | 'dificil' | 'experto' | 'extremo';

const seedCount = 100_000_000;

/**
 * Política inicial de escenarios v1. Recibe un `number` entero entre 0 y 99 999 999,
 * ambos incluidos. Trata -0 como 0 y lanza RangeError para entradas inválidas.
 *
 * La posición es `(61_803_399 × semilla + 27_182_819) mod 100_000_000`.
 * El multiplicador es coprimo con el módulo, así que cada semilla ocupa una posición
 * distinta. Todos los cálculos intermedios son enteros seguros de JavaScript.
 * Los intervalos, con límite superior excluido, son [0, 5 000 000) fácil (5 %),
 * [5 000 000, 20 000 000) normal (15 %), [20 000 000, 55 000 000) difícil (35 %),
 * [55 000 000, 85 000 000) experto (30 %) y [85 000 000, 100 000 000) extremo (15 %).
 * Vectores v1: 0 → dificil, 1 → extremo, 3 → normal, 99 999 999 → experto.
 * La permutación es predecible y de uso exclusivo para simulación.
 */
export function selectScenarioDifficulty(seed: number): ScenarioDifficulty {
  if (!Number.isInteger(seed) || seed < 0 || seed >= seedCount) {
    throw new RangeError('Scenario seed must be an integer from 0 to 99,999,999');
  }

  const position = (seed * 61_803_399 + 27_182_819) % seedCount;
  if (position < 5_000_000) return 'facil';
  if (position < 20_000_000) return 'normal';
  if (position < 55_000_000) return 'dificil';
  if (position < 85_000_000) return 'experto';
  return 'extremo';
}
