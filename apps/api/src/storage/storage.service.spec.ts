import { AppConfigService } from '../config/app-config.service';
import { StorageService } from './storage.service';

describe('StorageService (unit)', () => {
  it('membangun object key ber-prefix isolasi tenant untuk Cloudflare R2', () => {
    const mockConfig = {
      get: (key: string) => {
        const values: Record<string, unknown> = {
          STORAGE_PROVIDER: 'CLOUDFLARE_R2',
          STORAGE_BUCKET: 'petcare-os-private',
          STORAGE_REGION: 'auto',
          STORAGE_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
          STORAGE_ACCESS_KEY_ID: 'key-id',
          STORAGE_SECRET_ACCESS_KEY: 'secret-key',
          STORAGE_FORCE_PATH_STYLE: false,
        };
        return values[key];
      },
    } as unknown as AppConfigService;

    const service = new StorageService(mockConfig);
    expect(service.provider).toBe('CLOUDFLARE_R2');
    expect(
      service.buildTenantObjectKey(
        '11111111-2222-4333-8444-555555555555',
        'ENCOUNTER',
        'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
        '.PNG',
      ),
    ).toBe(
      'org/11111111-2222-4333-8444-555555555555/encounter/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.png',
    );

    service.onModuleDestroy();
  });
});
