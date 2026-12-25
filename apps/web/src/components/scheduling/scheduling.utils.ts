import type { CreateQueueTicketValues } from './scheduling.schemas';

export function mapCategoryToQueueServiceType(
  category: string,
): CreateQueueTicketValues['service_type'] {
  const upper = category.toUpperCase();
  if (upper === 'GROOMING') return 'GROOMING';
  if (
    upper === 'CONSULTATION' ||
    upper === 'VACCINATION' ||
    upper === 'SURGERY' ||
    upper === 'DIAGNOSTIC'
  ) {
    return 'CLINICAL';
  }
  return 'WALK_IN';
}
