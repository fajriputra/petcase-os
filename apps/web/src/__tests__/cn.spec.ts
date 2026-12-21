import { describe, expect, it } from 'vitest';
import { cn } from '@/lib/cn';

describe('Helper cn (clsx + tailwind-merge)', () => {
  it('menggabungkan kelas kondisional dan mengabaikan nilai falsy', () => {
    const isHidden = false;
    const isSmall = true;
    expect(cn('px-3', isHidden && 'hidden', isSmall && 'text-sm', undefined, null)).toBe(
      'px-3 text-sm',
    );
  });

  it('menyelesaikan konflik utilitas Tailwind dengan mengambil kelas terakhir', () => {
    expect(cn('w-full h-11 px-3', 'w-40 h-9')).toBe('px-3 w-40 h-9');
  });
});
