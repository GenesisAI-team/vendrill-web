import { describe, expect, it } from 'vitest';
import { createCustomerScenario } from '@vendrill/conversation';
import { BUSINESS_SECTORS, resolveBusinessSector } from '../src/domain/business-sector.js';

describe('createCustomerScenario', () => {
  it('creates a versioned, immutable fictional scenario from the public package entry point', () => {
    const scenario = createCustomerScenario({
      scenarioSeed: 0,
      sector: resolveBusinessSector('Hola, clínica veterinaria.'),
    });

    expect(scenario).toEqual({
      version: 'v1',
      scenarioSeed: 0,
      name: 'Ari Brumavela',
      sector: 'veterinarias',
      businessPriority: 'Recordar revisiones preventivas',
      personalities: { interest: 'uninterested', trust: 'guarded', pace: 'rushed' },
      interest: 1,
      trust: 1,
      availabilityMinutes: 1,
      patienceTurns: 1,
      role: 'owner',
      authority: 'decide',
      budget: 'available',
      digitalization: 'basic',
      previousExperience: 'none',
    });
    expect(Object.isFrozen(scenario)).toBe(true);
    expect(Object.isFrozen(scenario.personalities)).toBe(true);
  });

  it('covers each canonical sector with its own priority and a generic fallback', () => {
    const sectors = [...BUSINESS_SECTORS, 'generico'];
    const priorities = sectors.map((sector) => {
      const scenario = createCustomerScenario({ scenarioSeed: 0, sector });
      expect(scenario.sector).toBe(sector);
      expect(scenario.businessPriority).not.toBe('');
      return scenario.businessPriority;
    });
    expect(sectors).toHaveLength(41);
    expect(new Set(priorities).size).toBe(41);
  });

  it.each([undefined, '', 'sin-sector', 'VETERINARIAS', '__proto__'])(
    'uses the generic scenario for an absent or noncanonical sector (%s)',
    (sector) => {
      expect(createCustomerScenario({ scenarioSeed: 1, sector })).toEqual(
        createCustomerScenario({ scenarioSeed: 1, sector: 'generico' }),
      );
      expect(createCustomerScenario({ scenarioSeed: 1, sector }).sector).toBe('generico');
    },
  );

  it('combines 15 personalities into 125 distinct behavior profiles for each sector', () => {
    for (const sector of [...BUSINESS_SECTORS, 'generico']) {
      const interestStyles = new Set();
      const trustStyles = new Set();
      const paceStyles = new Set();
      const behaviors = new Set();

      for (let scenarioSeed = 0; scenarioSeed < 125; scenarioSeed++) {
        const scenario = createCustomerScenario({ scenarioSeed, sector });
        interestStyles.add(scenario.personalities.interest);
        trustStyles.add(scenario.personalities.trust);
        paceStyles.add(scenario.personalities.pace);
        behaviors.add(
          JSON.stringify([
            scenario.interest,
            scenario.trust,
            scenario.availabilityMinutes,
            scenario.patienceTurns,
          ]),
        );
      }

      expect(interestStyles).toEqual(
        new Set(['uninterested', 'reserved', 'considering', 'curious', 'proactive']),
      );
      expect(trustStyles).toEqual(
        new Set(['guarded', 'skeptical', 'analytical', 'pragmatic', 'receptive']),
      );
      expect(paceStyles).toEqual(new Set(['rushed', 'direct', 'focused', 'deliberate', 'patient']));
      expect(behaviors.size).toBe(125);
    }
  });

  it('preserves authority, budget, time and experience invariants across the full preset cycle', () => {
    const employment = new Set<string>();
    const technology = new Set<string>();
    const names = new Set<string>();
    const configurations = new Set<string>();

    for (let scenarioSeed = 0; scenarioSeed < 2_000; scenarioSeed++) {
      const scenario = createCustomerScenario({ scenarioSeed });
      const commercialContext = [scenario.role, scenario.authority, scenario.budget].join('/');
      const technologyContext = [scenario.digitalization, scenario.previousExperience].join('/');
      employment.add(commercialContext);
      technology.add(technologyContext);
      names.add(scenario.name);
      expect(scenario.name).toMatch(/^\S+ \S+$/u);
      configurations.add(
        JSON.stringify([
          scenario.interest,
          scenario.trust,
          scenario.availabilityMinutes,
          scenario.patienceTurns,
          commercialContext,
          technologyContext,
        ]),
      );
      expect(scenario.interest).toBeGreaterThanOrEqual(1);
      expect(scenario.interest).toBeLessThanOrEqual(5);
      expect(scenario.trust).toBeGreaterThanOrEqual(1);
      expect(scenario.trust).toBeLessThanOrEqual(5);
      expect(scenario.patienceTurns).toBeGreaterThan(0);
      expect(scenario.availabilityMinutes).toBeGreaterThanOrEqual(scenario.patienceTurns);
    }

    expect(employment).toEqual(
      new Set([
        'owner/decide/available',
        'owner/decide/frozen',
        'operations-lead/recommend/approval-required',
        'reception/refer/no-access',
      ]),
    );
    expect(technology).toEqual(
      new Set(['basic/none', 'operational/negative', 'operational/positive', 'advanced/positive']),
    );
    expect(names.size).toBeGreaterThan(1);
    expect(configurations.size).toBe(2_000);
  });

  it('reproduces scenarios for a deterministic sample, including both seed bounds', () => {
    const seeds = [0, 99_999_999, ...Array.from({ length: 128 }, (_, index) => index * 663_159)];
    const expected = seeds.map((scenarioSeed) => createCustomerScenario({ scenarioSeed }));
    for (const [index, scenarioSeed] of seeds.entries()) {
      const scenario = createCustomerScenario({ scenarioSeed });
      expect(scenario.scenarioSeed).toBe(scenarioSeed);
      expect(scenario).toEqual(expected[index]);
    }
    expect(createCustomerScenario({ scenarioSeed: -0 }).scenarioSeed).toBe(0);
  });

  it.each([-1, 100_000_000, 0.5, NaN, Infinity, -Infinity, '1', null, undefined])(
    'rejects an invalid seed (%s)',
    (scenarioSeed) => {
      expect(() => createCustomerScenario({ scenarioSeed: scenarioSeed as number })).toThrow(
        new RangeError('Scenario seed must be an integer from 0 to 99,999,999'),
      );
    },
  );
});
