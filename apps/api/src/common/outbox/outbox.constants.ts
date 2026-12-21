import { BULLMQ_QUEUES, type BullmqQueueName } from '@petcare/shared';

export const OUTBOX_BATCH_SIZE = 25;
export const OUTBOX_MAX_ATTEMPTS = 8;
export const OUTBOX_POLL_INTERVAL_MS = 5000;

/** Pemetaan tipe event ke jalur prioritas BullMQ (ADR-0010). */
export const OUTBOX_EVENT_QUEUE_MAP: Readonly<Record<string, BullmqQueueName>> = {
  'invoice.issued': BULLMQ_QUEUES.CRITICAL,
  'invoice.voided': BULLMQ_QUEUES.CRITICAL,
  'payment.succeeded': BULLMQ_QUEUES.CRITICAL,
  'dispensing.confirmed': BULLMQ_QUEUES.CRITICAL,
  'encounter.finalized': BULLMQ_QUEUES.CRITICAL,
  'file.uploaded': BULLMQ_QUEUES.DEFAULT,
  'subscription.changed': BULLMQ_QUEUES.DEFAULT,
  'appointment.created': BULLMQ_QUEUES.DEFAULT,
  'appointment.rescheduled': BULLMQ_QUEUES.DEFAULT,
  'appointment.cancelled': BULLMQ_QUEUES.DEFAULT,
};

export function resolveOutboxQueue(eventType: string): BullmqQueueName {
  return OUTBOX_EVENT_QUEUE_MAP[eventType] ?? BULLMQ_QUEUES.DEFAULT;
}
