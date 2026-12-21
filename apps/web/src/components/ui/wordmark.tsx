import { LogoMark } from './logo-mark';

export function Wordmark({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const text = tone === 'light' ? 'text-paper' : 'text-ink';
  const mark = tone === 'light' ? 'text-forest-500' : 'text-forest-700';
  const sub = tone === 'light' ? 'text-paper/60' : 'text-ink-mute';
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={`h-7 w-7 ${mark}`} />
      <span className={`text-[17px] font-semibold tracking-tight ${text}`}>
        PetCare<span className={`ml-1 font-mono text-[13px] font-normal ${sub}`}>OS</span>
      </span>
    </span>
  );
}
