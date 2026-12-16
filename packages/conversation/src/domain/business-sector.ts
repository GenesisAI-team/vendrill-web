const sectorsWithAliases = [
  ['farmacias', 'farmacia', 'farmacias'],
  ['opticas', 'óptica', 'ópticas'],
  ['dentistas', 'dentista', 'dentistas', 'clínica dental', 'clínicas dentales'],
  [
    'fisioterapia',
    'fisioterapia',
    'fisioterapeuta',
    'fisioterapeutas',
    'clínica de fisioterapia',
    'clínicas de fisioterapia',
  ],
  ['clinicas', 'clínica', 'clínicas'],
  ['peluquerias', 'peluquería', 'peluquerías'],
  ['barberias', 'barbería', 'barberías'],
  ['estetica', 'estética', 'clínica estética', 'clínicas estéticas'],
  ['manicura', 'manicura', 'salón de uñas', 'salones de uñas'],
  ['spas', 'spa', 'spas'],
  ['abogados', 'abogado', 'abogados', 'abogada', 'abogadas'],
  ['arquitectos', 'arquitecto', 'arquitectos', 'arquitecta', 'arquitectas'],
  ['asesorias', 'asesoría', 'asesorías'],
  ['ingenierias', 'ingeniería', 'ingenierías'],
  ['consultorias', 'consultoría', 'consultorías'],
  ['talleres', 'taller', 'talleres', 'taller de chapa y pintura', 'talleres de chapa y pintura'],
  ['concesionarios', 'concesionario', 'concesionarios'],
  ['neumaticos', 'neumático', 'neumáticos', 'taller de neumáticos', 'talleres de neumáticos'],
  ['lavaderos', 'lavadero', 'lavaderos', 'lavado de coches'],
  ['alquiler-de-vehiculos', 'alquiler de vehículos', 'alquiler de coches'],
  ['restaurantes', 'restaurante', 'restaurantes'],
  ['cafeterias', 'cafetería', 'cafeterías'],
  ['bares', 'bar', 'bares'],
  ['hoteles', 'hotel', 'hoteles'],
  ['catering', 'catering'],
  [
    'comercios-de-ropa',
    'comercio de ropa',
    'comercios de ropa',
    'tienda de ropa',
    'tiendas de ropa',
  ],
  ['alimentacion', 'alimentación'],
  ['joyerias', 'joyería', 'joyerías'],
  ['floristerias', 'floristería', 'floristerías'],
  ['electronica', 'electrónica'],
  ['reformas', 'reforma', 'reformas'],
  ['electricistas', 'electricista', 'electricistas'],
  ['fontaneros', 'fontanero', 'fontaneros', 'fontanera', 'fontaneras'],
  ['carpinteros', 'carpintero', 'carpinteros', 'carpintera', 'carpinteras'],
  [
    'pintura',
    'pintura',
    'pintor',
    'pintora',
    'pintores',
    'pintoras',
    'taller de pintura',
    'talleres de pintura',
  ],
  ['mudanzas', 'mudanza', 'mudanzas'],
  ['inmobiliarias', 'inmobiliaria', 'inmobiliarias'],
  ['gimnasios', 'gimnasio', 'gimnasios'],
  ['academias', 'academia', 'academias'],
  [
    'veterinarias',
    'veterinario',
    'veterinarios',
    'veterinaria',
    'veterinarias',
    'clínica veterinaria',
    'clínicas veterinarias',
  ],
] as const;

export type BusinessSector = (typeof sectorsWithAliases)[number][0];
export type BusinessSectorResolution = BusinessSector | 'generico';

export const BUSINESS_SECTORS: readonly BusinessSector[] = Object.freeze(
  sectorsWithAliases.map(([sector]) => sector),
);

function normalizeWords(text: string): string {
  const normalized = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/n\u0303/gu, 'ñ')
    .replace(/\p{M}+/gu, '')
    .replace(/[^\p{L}\p{N}_]+/gu, ' ')
    .trim();

  // Delimit both ends so aliases use whole words even at the edges of the clause.
  return ` ${normalized} `;
}

function isStrictlyInside(match: SectorMatch, other: SectorMatch): boolean {
  return (
    other.start <= match.start &&
    other.end >= match.end &&
    other.end - other.start > match.end - match.start
  );
}

const aliases = sectorsWithAliases.flatMap(([sector, ...phrases]) =>
  phrases.map((phrase) => ({ sector, words: normalizeWords(phrase) })),
);

interface SectorMatch {
  readonly sector: BusinessSector;
  readonly start: number;
  readonly end: number;
}

export function resolveBusinessSector(greeting: string): BusinessSectorResolution {
  const sectors = new Set<BusinessSector>();

  for (const clause of greeting.split(/[.!?¡¿,;:\r\n]+/u)) {
    const words = normalizeWords(clause);
    const matches: SectorMatch[] = [];

    for (const alias of aliases) {
      for (
        let start = words.indexOf(alias.words);
        start !== -1;
        start = words.indexOf(alias.words, start + 1)
      ) {
        matches.push({ sector: alias.sector, start, end: start + alias.words.length });
      }
    }

    for (const match of matches) {
      const contained = matches.some((other) => isStrictlyInside(match, other));
      if (!contained) sectors.add(match.sector);
    }
  }

  const [first = 'generico', second] = sectors;
  return second === undefined ? first : 'generico';
}
