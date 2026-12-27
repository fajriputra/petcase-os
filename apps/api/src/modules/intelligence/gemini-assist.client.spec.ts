import { CONTROLLED_AI_WATERMARK, GeminiAssistClient } from './gemini-assist.client';

describe('GeminiAssistClient', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('falls back cleanly to controlled template when GEMINI_API_KEY is unset', async () => {
    delete process.env['GEMINI_API_KEY'];
    delete process.env['AI_ASSIST_MODEL'];

    const client = new GeminiAssistClient();
    expect(client.isConfigured()).toBe(false);

    const res = await client.generateDraft('SOAP_DRAFT', 'Kucing muntah 2x sejak pagi');
    expect(res.source).toBe('template');
    expect(res.model).toBe('pawsnora-controlled-template-v1');
    expect(res.text).toContain(CONTROLLED_AI_WATERMARK);
    expect(res.text).toContain('Kucing muntah 2x sejak pagi');
  });

  it('calls Gemini REST endpoint with x-goog-api-key header (never in URL) and enforces watermark', async () => {
    process.env['GEMINI_API_KEY'] = 'AIza-secret-test-key';
    process.env['GEMINI_MODEL'] = 'gemini-2.5-flash';

    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: 'S (Subjective):\n- Anjing nafsu makan turun 2 hari.' }],
            },
          },
        ],
      }),
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const client = new GeminiAssistClient();
    expect(client.isConfigured()).toBe(true);

    const res = await client.generateDraft('SOAP_DRAFT', 'Anjing nafsu makan turun 2 hari');
    expect(res.source).toBe('gemini');
    expect(res.model).toBe('gemini-2.5-flash');
    expect(res.text.startsWith(CONTROLLED_AI_WATERMARK)).toBe(true);
    expect(res.text).toContain('Anjing nafsu makan turun 2 hari');

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    );
    expect(calledUrl).not.toContain('AIza-secret-test-key');
    expect((calledInit.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'AIza-secret-test-key',
    );
  });

  it('gracefully falls back to controlled template on Gemini 503 or network error', async () => {
    process.env['GEMINI_API_KEY'] = 'AIza-secret-test-key';
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
    }) as unknown as typeof fetch;

    const client = new GeminiAssistClient();
    const res = await client.generateDraft('ADMIN_REPLY', 'Tanya jam buka grooming besok');
    expect(res.source).toBe('template');
    expect(res.model).toContain('fallback');
    expect(res.text).toContain(CONTROLLED_AI_WATERMARK);
  });
});
