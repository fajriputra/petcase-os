import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { ALERT_BOX_STYLES, type AlertTone } from './alert.constants';
import { cn } from '@/lib/cn';

function renderAlertIcon(tone: AlertTone) {
  if (tone === 'danger') return <AlertCircle className="h-4 w-4" aria-hidden="true" />;
  if (tone === 'ok') return <CheckCircle2 className="h-4 w-4" aria-hidden="true" />;
  return <Info className="h-4 w-4" aria-hidden="true" />;
}

export function Alert({ tone = 'danger', children }: { tone?: AlertTone; children: ReactNode }) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm leading-snug',
        ALERT_BOX_STYLES[tone],
      )}
    >
      <span className="mt-px shrink-0">{renderAlertIcon(tone)}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
