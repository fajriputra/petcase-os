import { describe, expect, it } from 'vitest';
import {
  abbreviateIndonesianLocationText,
  formatCompactLocationLabel,
  shortenLocationLabel,
} from '@/components/maps/map-label.utils';

describe('map-label.utils', () => {
  it('meringkas prefiks administratif & tipe jalan secara dinamis untuk seluruh wilayah', () => {
    expect(abbreviateIndonesianLocationText('Jalan Jenderal Ahmad Yani')).toBe(
      'Jl. Jend. Ahmad Yani',
    );
    expect(abbreviateIndonesianLocationText('Daerah Khusus Ibukota Jakarta')).toBe('Jakarta');
    expect(abbreviateIndonesianLocationText('Daerah Istimewa Yogyakarta')).toBe('Yogyakarta');
    expect(abbreviateIndonesianLocationText('Kota Administrasi Jakarta Selatan')).toBe(
      'Jakarta Selatan',
    );
    expect(abbreviateIndonesianLocationText('Kabupaten Sleman')).toBe('Kab. Sleman');
    expect(abbreviateIndonesianLocationText('Perumahan Taman Asri')).toBe('Perum. Taman Asri');
    expect(abbreviateIndonesianLocationText('Kompleks Ciledug Indah')).toBe('Komp. Ciledug Indah');
  });

  it('memformat hasil pencarian menjadi maksimal 2 bagian ringkas (jalan + kota/kecamatan)', () => {
    expect(
      formatCompactLocationLabel({
        label: 'Jalan Jenderal Ahmad Yani',
        sublabel: 'Ketintang, Surabaya, Jawa Timur',
        district: 'Ketintang',
        city: 'Surabaya',
      }),
    ).toBe('Jl. Jend. Ahmad Yani, Surabaya');

    expect(
      formatCompactLocationLabel({
        label: 'Jalan Ciledug Raya',
        sublabel: 'Kebayoran Lama, Daerah Khusus Ibukota Jakarta',
        district: 'Kebayoran Lama',
        city: 'Daerah Khusus Ibukota Jakarta',
      }),
    ).toBe('Jl. Ciledug Raya, Jakarta');
  });

  it('memadatkan label lokasi panjang menjadi maksimal 2 segmen koma yang ringkas', () => {
    expect(shortenLocationLabel('Jalan Ciledug Raya, Kebayoran Lama, Jakarta, Jawa')).toBe(
      'Jl. Ciledug Raya, Kebayoran Lama',
    );
    expect(shortenLocationLabel('Larangan, Tangerang')).toBe('Larangan, Tangerang');
  });
});
