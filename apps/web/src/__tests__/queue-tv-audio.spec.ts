import { describe, expect, it } from 'vitest';
import {
  buildQueueTvSnapshotMap,
  detectQueueTvAnnouncements,
  formatTicketNumberForSpeech,
} from '@/components/scheduling/queue-tv-audio';
import type { QueueTicketItem } from '@/components/scheduling/scheduling.types';

function makeTicket(overrides: Partial<QueueTicketItem>): QueueTicketItem {
  return {
    id: 't-1',
    organization_id: 'org-1',
    branch_id: 'br-1',
    pet_id: 'pet-1',
    pet_name: 'Mochi',
    owner_name: 'Ayu',
    appointment_id: null,
    queue_date: '2027-01-01',
    ticket_number: 'A-001',
    service_type: 'CLINICAL',
    priority: 3,
    status: 'WAITING',
    called_at: null,
    completed_at: null,
    created_at: '2027-01-01T02:00:00.000Z',
    ...overrides,
  };
}

describe('queue-tv-audio', () => {
  it('formats ticket numbers naturally for Indonesian TTS pronunciation', () => {
    expect(formatTicketNumberForSpeech('A-001')).toBe('A, kosong kosong 1');
    expect(formatTicketNumberForSpeech('G-012')).toBe('G, kosong 12');
    expect(formatTicketNumberForSpeech('K-105')).toBe('K, 105');
  });

  it('does not announce anything on initial TV page load (empty previous snapshot)', () => {
    const tickets = [makeTicket({ id: 't-1', status: 'CALLED', called_at: '2027-01-01T02:05:00Z' })];
    const events = detectQueueTvAnnouncements(new Map(), tickets);
    expect(events).toEqual([]);
  });

  it('announces CALL when a waiting ticket transitions to CALLED', () => {
    const prev = buildQueueTvSnapshotMap([makeTicket({ id: 't-1', status: 'WAITING' })]);
    const next = [makeTicket({ id: 't-1', status: 'CALLED', called_at: '2027-01-01T02:05:00Z' })];
    const events = detectQueueTvAnnouncements(prev, next);
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('CALL');
    expect(events[0]?.spokenText).toContain('Mochi');
  });

  it('announces RECALL when an already-CALLED ticket receives a newer called_at timestamp', () => {
    const prev = buildQueueTvSnapshotMap([
      makeTicket({ id: 't-1', status: 'CALLED', called_at: '2027-01-01T02:05:00Z' }),
    ]);
    const next = [
      makeTicket({ id: 't-1', status: 'CALLED', called_at: '2027-01-01T02:07:00Z' }),
    ];
    const events = detectQueueTvAnnouncements(prev, next);
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('RECALL');
    expect(events[0]?.bannerTitle).toContain('Panggilan Ulang');
  });

  it('announces PREPARE_NEXT for highest-priority WAITING ticket when an active ticket finishes', () => {
    const prev = buildQueueTvSnapshotMap([
      makeTicket({ id: 't-1', ticket_number: 'A-001', status: 'IN_SERVICE' }),
      makeTicket({ id: 't-2', ticket_number: 'A-002', pet_name: 'Bruno', status: 'WAITING', priority: 3 }),
      makeTicket({ id: 't-3', ticket_number: 'E-001', pet_name: 'Luna', status: 'WAITING', priority: 10 }),
    ]);
    const next = [
      makeTicket({ id: 't-1', ticket_number: 'A-001', status: 'COMPLETED', completed_at: '2027-01-01T02:20:00Z' }),
      makeTicket({ id: 't-2', ticket_number: 'A-002', pet_name: 'Bruno', status: 'WAITING', priority: 3 }),
      makeTicket({ id: 't-3', ticket_number: 'E-001', pet_name: 'Luna', status: 'WAITING', priority: 10 }),
    ];
    const events = detectQueueTvAnnouncements(prev, next);
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('PREPARE_NEXT');
    expect(events[0]?.ticketNumber).toBe('E-001');
    expect(events[0]?.petName).toBe('Luna');
  });
});
