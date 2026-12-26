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
      version: 'v2',
      scenarioSeed: 0,
      difficulty: 'dificil',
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
        const scenario = createCustomerScenario({ scenarioSeed, sector, version: 'v1' });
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
      const scenario = createCustomerScenario({ scenarioSeed, version: 'v1' });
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

  it.each([
    [86_607_419, 'facil'],
    [98_970_820, 'facil'],
    [81_607_419, 'normal'],
    [83_970_820, 'normal'],
    [66_607_419, 'dificil'],
    [48_970_820, 'dificil'],
    [31_607_419, 'experto'],
    [18_970_820, 'experto'],
    [1_607_419, 'extremo'],
    [3_970_820, 'extremo'],
    [0, 'dificil'],
    [99_999_999, 'experto'],
  ] as const)('uses the approved difficulty for seed %i', (scenarioSeed, difficulty) => {
    expect(createCustomerScenario({ scenarioSeed }).difficulty).toBe(difficulty);
    expect(createCustomerScenario({ scenarioSeed, version: 'v1' }).difficulty).toBe(difficulty);
  });

  it('retains the approved distribution in 10,000 consecutive deterministic seeds', () => {
    const counts = { facil: 0, normal: 0, dificil: 0, experto: 0, extremo: 0 };
    for (let scenarioSeed = 0; scenarioSeed < 10_000; scenarioSeed++) {
      counts[createCustomerScenario({ scenarioSeed }).difficulty]++;
    }
    expect(counts).toEqual({
      facil: 500,
      normal: 1_500,
      dificil: 3_500,
      experto: 2_999,
      extremo: 1_501,
    });
  });

  it.each([
    [4_967, 'facil', 5, 10, ['proactive', 'receptive', 'patient']],
    [215, 'normal', 4, 7, ['curious', 'pragmatic', 'deliberate']],
    [5_183, 'dificil', 3, 4, ['considering', 'analytical', 'focused']],
    [431, 'experto', 2, 2, ['reserved', 'skeptical', 'direct']],
    [7_559, 'extremo', 1, 1, ['uninterested', 'guarded', 'rushed']],
  ] as const)(
    'gives seed %i the extra profile slot for %s',
    (scenarioSeed, difficulty, level, availabilityMinutes, [interest, trust, pace]) => {
      const scenario = createCustomerScenario({ scenarioSeed, version: 'v2' });
      expect(scenario).toMatchObject({
        difficulty,
        interest: level,
        trust: level,
        patienceTurns: level,
        availabilityMinutes,
        personalities: { interest, trust, pace },
      });
    },
  );

  it('keeps all 125 personality combinations and preserves name and context from v1', () => {
    const profiles = new Set<string>();
    const context = ({
      name,
      role,
      authority,
      budget,
      digitalization,
      previousExperience,
    }: ReturnType<typeof createCustomerScenario>) => [
      name,
      role,
      authority,
      budget,
      digitalization,
      previousExperience,
    ];
    for (let scenarioSeed = 0; scenarioSeed < 2_000; scenarioSeed++) {
      const legacy = createCustomerScenario({ scenarioSeed, version: 'v1' });
      const scenario = createCustomerScenario({ scenarioSeed });
      expect(context(scenario)).toEqual(context(legacy));
      expect(scenario.availabilityMinutes).toBeGreaterThanOrEqual(scenario.patienceTurns);
      profiles.add(JSON.stringify(scenario.personalities));
    }
    expect(profiles.size).toBe(125);
    expect(createCustomerScenario({ scenarioSeed: 215, version: 'v1' })).toMatchObject({
      version: 'v1',
      personalities: { interest: 'uninterested', trust: 'pragmatic', pace: 'deliberate' },
    });
  });

  it('keeps the same identity and behavior after resolving a written greeting', () => {
    const scenarioSeed = 4_967;
    const provisional = createCustomerScenario({ scenarioSeed });
    for (const greeting of ['Hola, clínica veterinaria.', 'Hola, bar y cafetería.', 'Hola.']) {
      const sector = resolveBusinessSector(greeting);
      const scenario = createCustomerScenario({ scenarioSeed, sector });
      expect(scenario).toEqual({
        ...provisional,
        sector,
        businessPriority:
          sector === 'veterinarias'
            ? 'Recordar revisiones preventivas'
            : 'Organizar el seguimiento de solicitudes',
      });
    }
  });

  it.each([
    [124, 'owner', 'available', 'basic', 'none'],
    [125, 'owner', 'frozen', 'basic', 'none'],
    [250, 'operations-lead', 'approval-required', 'basic', 'none'],
    [375, 'reception', 'no-access', 'basic', 'none'],
    [500, 'owner', 'available', 'operational', 'negative'],
    [1_000, 'owner', 'available', 'operational', 'positive'],
    [1_500, 'owner', 'available', 'advanced', 'positive'],
  ] as const)(
    'preserves the original context for seed %i',
    (scenarioSeed, role, budget, digitalization, previousExperience) => {
      expect(createCustomerScenario({ scenarioSeed })).toMatchObject({
        role,
        budget,
        digitalization,
        previousExperience,
      });
    },
  );

  it.each(['v3', '', null])('rejects an unsupported scenario version (%s)', (version) => {
    expect(() => createCustomerScenario({ scenarioSeed: 1, version: version as 'v2' })).toThrow(
      new RangeError('Unsupported customer scenario version'),
    );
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
