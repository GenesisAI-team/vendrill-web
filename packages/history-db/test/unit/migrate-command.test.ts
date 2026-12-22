import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import postgres from 'postgres';
import { migrateHistoryDatabase } from '../../src/infrastructure/postgres/migrations.ts';
import { runHistoryMigration } from '../../src/infrastructure/postgres/migrate-command.ts';

vi.mock('postgres', () => ({ default: vi.fn() }));
vi.mock('../../src/infrastructure/postgres/migrations.ts', () => ({
  migrateHistoryDatabase: vi.fn(),
}));

const password = 'dato-de-prueba';
const credentials = `tester:${password}`;
const localUrl = `postgresql://${credentials}@127.0.0.1:6543/history`;
const client = { end: vi.fn() };
const invalidMessage =
  'Configura HISTORY_DATABASE_URL con usuario, contraseña, base y dirección loopback explícitos.';
const failureMessage =
  'Falló la migración del historial. Comprueba el servidor local y su registro.';

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(postgres).mockReturnValue(client as unknown as ReturnType<typeof postgres>);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

describe('comando de migración del historial', () => {
  it.each([
    ['ausente', undefined],
    ['vacía', ''],
    ['malformada', 'postgresql://[malformed'],
    ['protocolo incorrecto', `http://${credentials}@127.0.0.1/history`],
    ['host externo', `postgresql://${credentials}@example.invalid/history`],
    ['alias de loopback', `postgresql://${credentials}@localhost/history`],
    ['sin usuario', `postgresql://:${password}@127.0.0.1/history`],
    ['sin contraseña', 'postgresql://tester@127.0.0.1/history'],
    ['sin base', `postgresql://${credentials}@127.0.0.1`],
    ['ruta sin base', `postgresql://${credentials}@127.0.0.1/`],
    ['query', `${localUrl}?option=value`],
    ['query vacía', `${localUrl}?`],
    ['fragmento', `${localUrl}#fragment`],
    ['fragmento vacío', `${localUrl}#`],
    ['código de porcentaje inválido', 'postgresql://tester:%ZZ@127.0.0.1/history'],
  ])('rechaza %s antes de construir un cliente', async (_label, input) => {
    await expect(runHistoryMigration(input)).resolves.toBe(1);
    expect(postgres).not.toHaveBeenCalled();
    expect(migrateHistoryDatabase).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledExactlyOnceWith(invalidMessage);
    expect(console.log).not.toHaveBeenCalled();
  });

  it.each([
    ['127.0.0.1', localUrl, 6543, 'history'],
    ['::1', `postgres://${credentials}@[::1]/history%20local`, 5432, 'history local'],
  ])(
    'aplica la migración con un host de loopback explícito (%s)',
    async (host, input, port, database) => {
      await expect(runHistoryMigration(input)).resolves.toBe(0);
      expect(postgres).toHaveBeenCalledExactlyOnceWith({
        host: [host],
        port: [port],
        username: 'tester',
        password,
        database,
        max: 1,
        connect_timeout: 5,
        onnotice: expect.any(Function),
      });
      const options = vi.mocked(postgres).mock.calls[0][0] as unknown as { onnotice: () => void };
      options.onnotice();
      expect(migrateHistoryDatabase).toHaveBeenCalledExactlyOnceWith(client);
      expect(client.end).toHaveBeenCalledExactlyOnceWith({ timeout: 5 });
      expect(console.log).toHaveBeenCalledExactlyOnceWith('Migraciones del historial aplicadas.');
      expect(console.error).not.toHaveBeenCalled();
    },
  );

  it('devuelve un error genérico y cierra el cliente si falla la conexión local', async () => {
    vi.mocked(migrateHistoryDatabase).mockRejectedValue(new Error(`ECONNREFUSED ${localUrl}`));
    await expect(runHistoryMigration(localUrl)).resolves.toBe(1);
    expect(client.end).toHaveBeenCalledExactlyOnceWith({ timeout: 5 });
    expect(console.error).toHaveBeenCalledExactlyOnceWith(failureMessage);
    expect(console.log).not.toHaveBeenCalled();
  });

  it('omite el detalle si falla la creación del cliente', async () => {
    vi.mocked(postgres).mockImplementation(() => {
      throw new Error(localUrl);
    });
    await expect(runHistoryMigration(localUrl)).resolves.toBe(1);
    expect(migrateHistoryDatabase).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledExactlyOnceWith(failureMessage);
  });

  it('devuelve un error genérico si falla el cierre local', async () => {
    client.end.mockRejectedValue(new Error(localUrl));
    await expect(runHistoryMigration(localUrl)).resolves.toBe(1);
    expect(console.error).toHaveBeenCalledExactlyOnceWith(failureMessage);
    expect(console.log).not.toHaveBeenCalled();
  });
});
