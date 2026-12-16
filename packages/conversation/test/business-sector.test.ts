import { describe, expect, it } from 'vitest';

import { BUSINESS_SECTORS, resolveBusinessSector } from '../src/domain/business-sector.js';

const examples = [
  ['farmacias', 'farmacia', 'farmacias'],
  ['opticas', 'óptica', 'ópticas'],
  ['dentistas', 'dentista', 'dentistas', 'clínica dental', 'clínicas dentales'],
  [
    'fisioterapia',
    'clínica de fisioterapia',
    'clínicas de fisioterapia',
    'fisioterapia',
    'fisioterapeuta',
    'fisioterapeutas',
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
  ['catering', 'catering', 'servicio de catering'],
  [
    'comercios-de-ropa',
    'comercio de ropa',
    'comercios de ropa',
    'tienda de ropa',
    'tiendas de ropa',
  ],
  ['alimentacion', 'alimentación', 'tienda de alimentación', 'tiendas de alimentación'],
  ['joyerias', 'joyería', 'joyerías'],
  ['floristerias', 'floristería', 'floristerías'],
  ['electronica', 'electrónica', 'tienda de electrónica', 'tiendas de electrónica'],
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

describe('resolveBusinessSector', () => {
  it('expone los 40 identificadores aprobados, en orden y sin duplicados', () => {
    expect(BUSINESS_SECTORS).toEqual(examples.map(([sector]) => sector));
    expect(new Set(BUSINESS_SECTORS).size).toBe(40);
    expect(Object.isFrozen(BUSINESS_SECTORS)).toBe(true);
  });

  it.each(examples)('resuelve saludos explícitos del sector %s', (sector, ...aliases) => {
    for (const alias of aliases) {
      expect(resolveBusinessSector(`Buenos días, le atendemos desde «${alias}».`), alias).toBe(
        sector,
      );
    }
  });

  it.each([
    ['¡FARMACIAS!', 'farmacias'],
    ['OPTI\u0301CA', 'opticas'],
    ['Cafeteria', 'cafeterias'],
    ['SALON DE UN\u0303AS', 'manicura'],
    ['AlQuIlEr   de\tVEHÍCULOS', 'alquiler-de-vehiculos'],
    ['Somos una tienda-de-ropa.', 'comercios-de-ropa'],
    ['¡Hola! ¿Floristería?', 'floristerias'],
    ['Bar, bar y bares.', 'bares'],
    ['Buenos días, clínica de fisioterapia.', 'fisioterapia'],
    ['Clínica de fisioterapia y fisioterapeuta.', 'fisioterapia'],
    ['Clínica veterinaria y clínica veterinaria.', 'veterinarias'],
    ['Taller de chapa y pintura.', 'talleres'],
    ['Taller de neumáticos y neumáticos.', 'neumaticos'],
  ])('normaliza y resuelve «%s»', (greeting, sector) => {
    expect(resolveBusinessSector(greeting)).toBe(sector);
  });

  it.each([
    '',
    '   ',
    'Hola, buenos días.',
    'Tenemos ruedas y coches.',
    'Vendemos ropa y alquilamos vehículos.',
    'Tienda. De ropa.',
    'Buenos días, discobar y barista.',
    'Espacio de ocio y espectacular.',
    'Internacionalfarmacia y óptica2.',
    '预bar y baréxito.',
    'bar_cafeteria',
    'salón de unas',
    'Bar cafetería.',
    'Desde la cafetería y el bar.',
    'Clínica veterinaria y clínica.',
    'Clínica y clínica veterinaria.',
    'Clínica dental y clínica veterinaria.',
    'Clínica, veterinaria.',
    'Taller de chapa y pintura. Hacemos pintura.',
    'Taller de neumáticos y taller.',
  ])('devuelve genérico con texto insuficiente o ambiguo «%s»', (greeting) => {
    expect(resolveBusinessSector(greeting)).toBe('generico');
  });
});
