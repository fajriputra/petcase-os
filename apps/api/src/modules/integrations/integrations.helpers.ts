import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import { DISALLOWED_EXTERNAL_SOAP_TOKENS } from './integrations.constants';

export function assertPrivacySafeTemplate(channel: string, bodyTemplate: string): void {
  if (channel === 'IN_APP') return;
  const lowered = bodyTemplate.toLowerCase();
  for (const token of DISALLOWED_EXTERNAL_SOAP_TOKENS) {
    if (lowered.includes(token)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'CLINICAL_CONTENT_REDACTED',
        message: `Template eksternal tidak boleh menyertakan token klinis '${token}' (ADR-0013).`,
      });
    }
  }
}
