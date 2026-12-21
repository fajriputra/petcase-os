/**
 * Topologi 3 jalur prioritas antrean BullMQ sesuai ADR-0010 & docs/api/API-EVENTS.md.
 */
export const BULLMQ_QUEUES = {
  CRITICAL: 'petcare.critical',
  DEFAULT: 'petcare.default',
  BULK: 'petcare.bulk',
} as const;

export type BullmqQueueName = (typeof BULLMQ_QUEUES)[keyof typeof BULLMQ_QUEUES];

export const BULLMQ_DEFAULT_JOB_OPTIONS = {
  [BULLMQ_QUEUES.CRITICAL]: {
    attempts: 8,
    backoff: { type: 'exponential' as const, delay: 5_000 },
    removeOnComplete: { age: 24 * 3600, count: 1000 },
    removeOnFail: false,
  },
  [BULLMQ_QUEUES.DEFAULT]: {
    attempts: 5,
    backoff: { type: 'exponential' as const, delay: 10_000 },
    removeOnComplete: { age: 24 * 3600, count: 1000 },
    removeOnFail: false,
  },
  [BULLMQ_QUEUES.BULK]: {
    attempts: 3,
    backoff: { type: 'exponential' as const, delay: 60_000 },
    removeOnComplete: { age: 24 * 3600, count: 500 },
    removeOnFail: false,
  },
};
