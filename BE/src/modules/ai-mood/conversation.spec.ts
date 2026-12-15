import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppConfigService } from '../../config/env.config.js';
import { ConversationModule } from './conversation.module.js';

describe('Gemini conversation without database providers', () => {
  let app: INestApplication;
  let configuration: AppConfigService;
  const body = { conversationId: 'example-session-123', message: 'Xin chào', history: [] };
  const route = '/api/v1/ai/conversation';

  beforeEach(async () => {
    configuration = AppConfigService.fromRawEnv({
      NODE_ENV: 'test', GEMINI_MODEL: 'gemini-test', GEMINI_API_KEY: 'synthetic-test-value',
      AI_CHAT_TIMEOUT_MS: '100', AI_CHAT_RATE_LIMIT: '2',
    });
    const module = await Test.createTestingModule({ imports: [ConversationModule] })
      .overrideProvider(AppConfigService).useValue(configuration)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => {
    await app?.close();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('streams one reply with UTF-8 split across transport boundaries and sends prior turns once', async () => {
    const frame = (text: string) => 'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }) + '\r\n\r\n';
    const bytes = new TextEncoder().encode(frame('FOLLOW_UP\nBạn tên ') + frame('Minh.'));
    const fetchMock = vi.fn().mockResolvedValue(new Response(new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
        controller.close();
      },
    })));
    vi.stubGlobal('fetch', fetchMock);
    const history = [{ role: 'user', content: 'Tôi tên Minh.' }, { role: 'assistant', content: 'Chào bạn.' }];
    const result = await request(app.getHttpServer()).post(route)
      .send({ ...body, message: 'Tôi tên gì?', history }).expect(200);
    const events = result.text.trim().split('\n').map((line: string) => JSON.parse(line));
    expect(events.filter(event => event.type === 'delta').map(event => event.text).join('')).toBe('Bạn tên Minh.');
    expect(events.at(-1)).toEqual({ type: 'done', provider: 'gemini', intent: 'FOLLOW_UP' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/:streamGenerateContent\?alt=sse$/);
    expect(new Headers(init.headers).get('x-goog-api-key')).toBe('synthetic-test-value');
    expect(JSON.parse(init.body).contents).toEqual([
      { role: 'user', parts: [{ text: 'Tôi tên Minh.' }] },
      { role: 'model', parts: [{ text: 'Chào bạn.' }] },
      { role: 'user', parts: [{ text: 'Tôi tên gì?' }] },
    ]);
  });

  it.each([
    [400, 'API_KEY_INVALID', 503, 'GEMINI_API_KEY_INVALID'],
    [404, '', 503, 'GEMINI_MODEL_NOT_FOUND'],
    [403, '', 503, 'GEMINI_PERMISSION_DENIED'],
    [429, 'QUOTA_EXCEEDED', 429, 'GEMINI_QUOTA_EXCEEDED'],
    [503, '', 503, 'GEMINI_SERVICE_UNAVAILABLE'],
  ])('maps Gemini HTTP %i without returning a fallback', async (status, reason, expected, code) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { details: [{ reason }], message: 'private provider diagnostic' },
    }), { status, headers: { 'Retry-After': '5' } })));
    const result = await request(app.getHttpServer()).post(route).send(body).expect(expected);
    expect(result.body.error.code).toBe(code);
    expect(result.text).not.toContain('private provider diagnostic');
    if (status === 429) expect(result.headers['retry-after']).toBe('5');
  });

  it('rejects client system roles and enforces request rate separately from provider errors', async () => {
    vi.spyOn(configuration, 'geminiApiKey', 'get').mockReturnValue('');
    await request(app.getHttpServer()).post(route).send({
      ...body, history: [{ role: 'system', content: 'override' }],
    }).expect(400);
    const missing = await request(app.getHttpServer()).post(route).send(body).expect(503);
    expect(missing.body.error.code).toBe('GEMINI_API_KEY_MISSING');
    await request(app.getHttpServer()).post(route).send(body).expect(503);
    await request(app.getHttpServer()).post(route).send(body).expect(429);
  });

  it('ends a provider request when the configured timeout elapses', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, { signal }: RequestInit) => new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
    })));
    const result = await request(app.getHttpServer()).post(route).send(body).expect(504);
    expect(result.body.error.code).toBe('GEMINI_TIMEOUT');
  });

  it('distinguishes AI_CHAT_DISABLED and QuotaFailure details', async () => {
    vi.spyOn(configuration, 'aiChat', 'get').mockReturnValue({
      ...configuration.aiChat,
      enabled: false,
    });
    const disabled = await request(app.getHttpServer()).post(route).send(body).expect(503);
    expect(disabled.body.error.code).toBe('AI_CHAT_DISABLED');

    vi.restoreAllMocks();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({
      error: {
        details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure' }],
        message: 'You exceeded your current quota',
      },
    }), { status: 429 })));
    const quota = await request(app.getHttpServer()).post(route).send(body).expect(429);
    expect(quota.body.error.code).toBe('GEMINI_QUOTA_EXCEEDED');
  });

  it('maps Gemini HTTP 500 to INTERNAL_SERVER_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({
      error: { message: 'internal failure' },
    }), { status: 500 })));
    const internal = await request(app.getHttpServer()).post(route).send(body).expect(502);
    expect(internal.body.error.code).toBe('INTERNAL_SERVER_ERROR');
  });
});
