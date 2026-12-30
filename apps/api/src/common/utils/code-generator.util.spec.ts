import type { PoolClient } from 'pg';
import {
  abbreviateCodeSegment,
  formatCompoundingBatchCode,
  generateUniqueCodeInTx,
  slugifyCodeSegment,
} from './code-generator.util';

describe('code-generator.util', () => {
  it('menghasilkan segmen kode bersih dan menghapus kata sambung umum', () => {
    expect(slugifyCodeSegment('Bangsal Isolasi Kucing', 8)).toBe('ISOLKUCI');
    expect(slugifyCodeSegment('PT Kalbe Farma Tbk', 10)).toBe('KALBEFARMA');
    expect(slugifyCodeSegment('Chiller Vaksin', 12)).toBe('CHILLEVAKSIN');
    expect(slugifyCodeSegment('   ', 8, 'GEN')).toBe('GEN');
  });

  it('menghilangkan duplikasi awalan CMP- dan tanda hubung ganda pada kode batch racikan', () => {
    expect(formatCompoundingBatchCode('CMP-FLU-CAT', '20261228', '33b9d5')).toBe(
      'CMP-FLUCAT-20261228-33B9D5',
    );
    expect(formatCompoundingBatchCode('CMP-CMP-DOG--', '20261228', 'abc123')).toBe(
      'CMP-DOG-20261228-ABC123',
    );
    expect(formatCompoundingBatchCode('FLU-01', '20261228', 'ff00aa')).toBe(
      'CMP-FLU01-20261228-FF00AA',
    );
  });

  it('menghasilkan singkatan ringkas 3 karakter untuk kode auto-generate', () => {
    expect(abbreviateCodeSegment('Kamar Nanda', 3)).toBe('NAN');
    expect(abbreviateCodeSegment('Cat Condo', 3)).toBe('CCO');
    expect(abbreviateCodeSegment('Jakarta Selatan Pusat', 3)).toBe('JSP');
    expect(abbreviateCodeSegment('Blok A', 3)).toBe('BLA');
    expect(abbreviateCodeSegment('   ', 3, 'STD')).toBe('STD');
  });

  it('menghasilkan kode berurutan unik 3 digit (001, 010, 100) saat kode sebelumnya sudah dipakai', async () => {
    const taken = new Set(['STD-NMA-001', 'STD-NMA-002']);
    const fakeClient = {} as PoolClient;
    const code = await generateUniqueCodeInTx(fakeClient, {
      prefix: 'STD',
      segment: 'NMA',
      padLength: 3,
      alwaysIncludeSequence: true,
      existsCheck: async (candidate) => taken.has(candidate),
    });
    expect(code).toBe('STD-NMA-003');
  });
});
