import { cn } from '@/lib/cn';
import { LogoMark } from './logo-mark';

export function Wordmark({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const isLight = tone === 'light';
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <LogoMark
        className={cn('h-8 w-8 shrink-0', isLight ? 'text-forest-500' : 'text-forest-800')}
      />
      <span
        className={cn(
          'font-display text-[20px] font-semibold tracking-tight leading-none',
          isLight ? 'text-paper' : 'text-ink',
        )}
      >
        Paws
        <span className={isLight ? 'text-forest-200' : 'text-forest-700'}>nora</span>
      </span>
    </span>
  );
}
