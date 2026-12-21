import { HttpStatus, NotFoundException, type ArgumentsHost } from '@nestjs/common';
import { ERROR_CODES, ERROR_SUB_CODES } from '@petcare/types';
import { DomainException } from '../exceptions/domain.exception';
import { AllExceptionsFilter } from './all-exceptions.filter';

describe('AllExceptionsFilter (unit)', () => {
  const filter = new AllExceptionsFilter();

  function createMockHost(correlationId = '11111111-2222-4333-8444-555555555555') {
    const statusMock = jest.fn();
    const jsonMock = jest.fn();
    statusMock.mockReturnValue({ json: jsonMock });

    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ correlationId, method: 'GET', url: '/api/v1/test' }),
        getResponse: () => ({ status: statusMock }),
      }),
    } as unknown as ArgumentsHost;

    return { host, statusMock, jsonMock };
  }

  it('memformat DomainException menjadi envelope snake_case kanonis lengkap dengan sub_code', () => {
    const { host, statusMock, jsonMock } = createMockHost();
    const err = new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: ERROR_CODES.BUSINESS_RULE_VIOLATION,
      subCode: ERROR_SUB_CODES.ENCOUNTER_FINALIZED,
      message: 'Rekam medis telah difinalisasi',
    });

    filter.catch(err, host);

    expect(statusMock).toHaveBeenCalledWith(422);
    expect(jsonMock).toHaveBeenCalledWith({
      error: {
        code: 'BUSINESS_RULE_VIOLATION',
        sub_code: 'ENCOUNTER_FINALIZED',
        message: 'Rekam medis telah difinalisasi',
        details: [],
        request_id: '11111111-2222-4333-8444-555555555555',
      },
    });
  });

  it('memetakan NotFoundException ke 404 RESOURCE_NOT_FOUND anti-enumerasi', () => {
    const { host, statusMock, jsonMock } = createMockHost();
    filter.catch(new NotFoundException('Resource tidak ditemukan'), host);

    expect(statusMock).toHaveBeenCalledWith(404);
    expect(jsonMock).toHaveBeenCalledWith({
      error: {
        code: 'RESOURCE_NOT_FOUND',
        sub_code: null,
        message: 'Resource tidak ditemukan',
        details: [],
        request_id: '11111111-2222-4333-8444-555555555555',
      },
    });
  });

  it('menyensor pesan internal/SQL untuk error tak tertangani (500 INTERNAL_ERROR)', () => {
    const { host, statusMock, jsonMock } = createMockHost();
    filter.catch(new Error('SELECT * FROM users WHERE secret = 123'), host);

    expect(statusMock).toHaveBeenCalledWith(500);
    const payload = jsonMock.mock.calls[0]?.[0] as { error: { code: string; message: string } };
    expect(payload.error.code).toBe('INTERNAL_ERROR');
    expect(payload.error.message).not.toContain('SELECT');
  });
});
