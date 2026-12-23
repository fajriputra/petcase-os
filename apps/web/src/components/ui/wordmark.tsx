import { LogoMark } from './logo-mark';

export function Wordmark({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const text = tone === 'light' ? 'text-paper' : 'text-ink';
  const mark = tone === 'light' ? 'text-forest-500' : 'text-forest-700';
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={`h-7 w-7 ${mark}`} />
      <span className={`font-display text-[19px] font-semibold tracking-tight ${text}`}>
        Pawsnora
      </span>
    </span>
  );
}
