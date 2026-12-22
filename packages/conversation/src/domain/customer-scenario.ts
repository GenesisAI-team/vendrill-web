import { BUSINESS_SECTORS, type BusinessSectorResolution } from './business-sector.js';
import { selectScenarioDifficulty, type ScenarioDifficulty } from './scenario-difficulty.js';

const businessPriorities = {
  farmacias: 'Avisar de la recogida de encargos',
  opticas: 'Organizar las revisiones visuales',
  dentistas: 'Reducir los huecos entre citas',
  fisioterapia: 'Dar continuidad a los planes de sesiones',
  clinicas: 'Distribuir consultas entre especialidades',
  peluquerias: 'Coordinar servicios con duraciones distintas',
  barberias: 'Ordenar los turnos sin reserva',
  estetica: 'Gestionar las consultas previas a un tratamiento',
  manicura: 'Ajustar las reservas a la duración de cada diseño',
  spas: 'Coordinar cabinas para reservas en pareja',
  abogados: 'Filtrar consultas por área jurídica',
  arquitectos: 'Recoger requisitos antes de preparar una propuesta',
  asesorias: 'Organizar las entregas periódicas de documentación',
  ingenierias: 'Unificar los requisitos técnicos de un encargo',
  consultorias: 'Dar seguimiento a propuestas en evaluación',
  talleres: 'Comunicar el estado de las reparaciones',
  concesionarios: 'Coordinar las pruebas de conducción',
  neumaticos: 'Preparar stock para cambios estacionales',
  lavaderos: 'Planificar plazas en las horas de mayor demanda',
  'alquiler-de-vehiculos': 'Coordinar devoluciones y nuevas entregas',
  restaurantes: 'Confirmar las reservas de grupos',
  cafeterias: 'Prever los pedidos para llevar en hora punta',
  bares: 'Organizar turnos de personal según las reservas',
  hoteles: 'Resolver consultas sobre llegadas fuera de horario',
  catering: 'Consolidar los cambios de asistentes antes del evento',
  'comercios-de-ropa': 'Gestionar reservas por talla',
  alimentacion: 'Prever la reposición de productos frescos',
  joyerias: 'Dar seguimiento a encargos de piezas personalizadas',
  floristerias: 'Agrupar entregas de arreglos por franja horaria',
  electronica: 'Documentar las consultas sobre compatibilidad',
  reformas: 'Coordinar visitas de presupuesto y replanteo',
  electricistas: 'Clasificar avisos por tipo de instalación',
  fontaneros: 'Separar avisos urgentes de trabajos programados',
  carpinteros: 'Confirmar medidas antes de fabricar',
  pintura: 'Organizar presupuestos por superficie y acabado',
  mudanzas: 'Confirmar inventario y condiciones de acceso',
  inmobiliarias: 'Coordinar visitas con varias partes',
  gimnasios: 'Gestionar aforo y lista de espera en clases',
  academias: 'Ubicar solicitudes por nivel y horario',
  veterinarias: 'Recordar revisiones preventivas',
  generico: 'Organizar el seguimiento de solicitudes',
} as const satisfies Record<BusinessSectorResolution, string>;

const interestProfiles = [
  ['uninterested', 1],
  ['reserved', 2],
  ['considering', 3],
  ['curious', 4],
  ['proactive', 5],
] as const;

const trustProfiles = [
  ['guarded', 1],
  ['skeptical', 2],
  ['analytical', 3],
  ['pragmatic', 4],
  ['receptive', 5],
] as const;

const paceProfiles = [
  { style: 'rushed', availabilityMinutes: 1, patienceTurns: 1 },
  { style: 'direct', availabilityMinutes: 2, patienceTurns: 2 },
  { style: 'focused', availabilityMinutes: 4, patienceTurns: 3 },
  { style: 'deliberate', availabilityMinutes: 7, patienceTurns: 4 },
  { style: 'patient', availabilityMinutes: 10, patienceTurns: 5 },
] as const;

// v2 gives every preset one slot and duplicates the favored preset on each axis.
const favoredProfileIndex = {
  facil: 4,
  normal: 3,
  dificil: 2,
  experto: 1,
  extremo: 0,
} as const satisfies Record<ScenarioDifficulty, number>;

type CustomerScenarioVersion = 'v1' | 'v2';

type CommercialContext =
  | { role: 'owner'; authority: 'decide'; budget: 'available' | 'frozen' }
  | { role: 'operations-lead'; authority: 'recommend'; budget: 'approval-required' }
  | { role: 'reception'; authority: 'refer'; budget: 'no-access' };

const commercialContexts = [
  { role: 'owner', authority: 'decide', budget: 'available' },
  { role: 'owner', authority: 'decide', budget: 'frozen' },
  { role: 'operations-lead', authority: 'recommend', budget: 'approval-required' },
  { role: 'reception', authority: 'refer', budget: 'no-access' },
] as const satisfies readonly CommercialContext[];

const technologyContexts = [
  { digitalization: 'basic', previousExperience: 'none' },
  { digitalization: 'operational', previousExperience: 'negative' },
  { digitalization: 'operational', previousExperience: 'positive' },
  { digitalization: 'advanced', previousExperience: 'positive' },
] as const;

const fictionalNames = [
  'Ari Brumavela',
  'Iria Lumbreal',
  'Leo Riscovento',
  'Mara Lunargenta',
  'Nico Clarosenda',
  'Ona Valdeniebla',
  'Teo Solumbría',
] as const;

export interface CustomerScenarioInput {
  readonly scenarioSeed: number;
  readonly sector?: string;
  readonly version?: CustomerScenarioVersion;
}

export type CustomerScenario = Readonly<
  CommercialContext &
    (typeof technologyContexts)[number] & {
      version: CustomerScenarioVersion;
      scenarioSeed: number;
      difficulty: ScenarioDifficulty;
      sector: BusinessSectorResolution;
      name: string;
      businessPriority: string;
      personalities: Readonly<{
        interest: (typeof interestProfiles)[number][0];
        trust: (typeof trustProfiles)[number][0];
        pace: (typeof paceProfiles)[number]['style'];
      }>;
      interest: (typeof interestProfiles)[number][1];
      trust: (typeof trustProfiles)[number][1];
      availabilityMinutes: (typeof paceProfiles)[number]['availabilityMinutes'];
      patienceTurns: (typeof paceProfiles)[number]['patienceTurns'];
    }
>;

export function createCustomerScenario(input: CustomerScenarioInput): CustomerScenario {
  const { scenarioSeed: seed, sector: requestedSector, version = 'v2' } = input;
  const difficulty = selectScenarioDifficulty(seed);
  if (version !== 'v1' && version !== 'v2') {
    throw new RangeError('Unsupported customer scenario version');
  }

  const scenarioSeed = seed + 0; // Canonicalize negative zero.
  const sector = BUSINESS_SECTORS.find((known) => known === requestedSector) ?? 'generico';

  // Read one mixed-radix digit per catalog so each combination has a seed.
  let remainingSeed = scenarioSeed;
  function takeSlot(slotCount: number): number {
    const slot = remainingSeed % slotCount;
    remainingSeed = Math.floor(remainingSeed / slotCount);
    return slot;
  }

  const extraSlots = version === 'v2' ? 1 : 0;
  function takeProfile<T>(catalog: readonly T[]): T {
    const slot = takeSlot(catalog.length + extraSlots);
    const index = slot === catalog.length ? favoredProfileIndex[difficulty] : slot;
    return catalog[index];
  }

  const [interestStyle, interest] = takeProfile(interestProfiles);
  const [trustStyle, trust] = takeProfile(trustProfiles);
  const { style: paceStyle, availabilityMinutes, patienceTurns } = takeProfile(paceProfiles);
  // Commercial and technology context keep their original seed mapping.
  remainingSeed = Math.floor(
    scenarioSeed / (interestProfiles.length * trustProfiles.length * paceProfiles.length),
  );
  const commercial = commercialContexts[takeSlot(commercialContexts.length)];
  const technology = technologyContexts[takeSlot(technologyContexts.length)];

  return Object.freeze({
    version,
    scenarioSeed,
    difficulty,
    name: fictionalNames[scenarioSeed % fictionalNames.length],
    sector,
    businessPriority: businessPriorities[sector],
    personalities: Object.freeze({ interest: interestStyle, trust: trustStyle, pace: paceStyle }),
    interest,
    trust,
    availabilityMinutes,
    patienceTurns,
    ...commercial,
    ...technology,
  });
}
