import 'reflect-metadata';
import { CallHandler, ExecutionContext, Sse } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { ResponseEnvelopeInterceptor } from './response-envelope.interceptor';

class TestController {
  normalHandler() {
    return { ok: true };
  }

  @Sse('stream')
  sseHandler() {
    return of({ type: 'payment_status', data: { order_status: 'PAID' } });
  }
}

function makeContext(handler: (...args: unknown[]) => unknown): ExecutionContext {
  const req = { correlationId: 'corr-test-123' };
  const res = {
    getHeader: () => undefined,
  };
  return {
    getType: () => 'http',
    getHandler: () => handler,
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext;
}

describe('ResponseEnvelopeInterceptor', () => {
  const interceptor = new ResponseEnvelopeInterceptor();

  it('wraps regular JSON handlers in { data, meta } envelope', async () => {
    const controller = new TestController();
    const ctx = makeContext(controller.normalHandler);
    const next: CallHandler = { handle: () => of({ hello: 'world' }) };

    const result = await lastValueFrom(interceptor.intercept(ctx, next));
    expect(result).toMatchObject({
      data: { hello: 'world' },
      meta: {
        request_id: 'corr-test-123',
      },
    });
  });

  it('bypasses @Sse() handlers so NestJS emits raw event/data frames unwrapped', async () => {
    const controller = new TestController();
    const ctx = makeContext(controller.sseHandler);
    const sseFrame = {
      type: 'payment_status',
      id: 'evt-1',
      data: { order_number: 'ORD-123', order_status: 'PAID' },
    };
    const next: CallHandler = { handle: () => of(sseFrame) };

    const result = await lastValueFrom(interceptor.intercept(ctx, next));
    expect(result).toBe(sseFrame);
    expect(result).not.toHaveProperty('meta');
  });
});
