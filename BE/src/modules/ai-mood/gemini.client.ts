import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import type { MoodType } from '../../common/types/domain.types.js';
import { AppConfigService } from '../../config/env.config.js';
import type { MoodAnalysisResult } from './mood-fallback.engine.js';
import { chatError, chatPrompt, geminiEvents, providerError, type ChatTurn } from './conversation-protocol.js';

const ALLOWED_MOODS: ReadonlySet<MoodType> = new Set([
  'chill',
  'sad',
  'energetic',
  'focus',
  'acoustic',
]);

const DEFAULT_BPM_BY_MOOD: Record<MoodType, number> = {
  sad: 68,
  energetic: 115,
  focus: 72,
  acoustic: 82,
  chill: 78,
};

interface GeminiPart {
  text?: string;
  thought?: boolean;
  functionCall?: {
    name?: string;
    args?: Record<string, unknown>;
  };
}

interface GeminiGenerateContentResponse {
  promptFeedback?: { blockReason?: string };
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: GeminiPart[];
    };
  }>;
}

@Injectable()
export class GeminiClient {
  private readonly logger = new Logger(GeminiClient.name);

  constructor(@Inject(AppConfigService) private readonly config: AppConfigService) {}

  async *conversation(turns: ChatTurn[], cancellation: AbortSignal) {
    const apiKey = this.config.geminiApiKey;
    const model = this.config.geminiModel.replace(/^models\//, '');
    const settings = this.config.aiChat;
    if (!settings.enabled) throw chatError(503, 'AI_CHAT_DISABLED', 'Trợ lý AI đang tắt.');
    if (!apiKey) throw chatError(503, 'GEMINI_API_KEY_MISSING', 'Trợ lý AI chưa được cấu hình.');
    if (!/^gemini-[\w.-]+$/.test(model)) {
      throw chatError(503, 'GEMINI_MODEL_NOT_FOUND', 'Chưa cấu hình model Gemini hợp lệ.');
    }

    const timeoutController = new AbortController();
    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
    const armTimeout = () => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      timeoutTimer = setTimeout(() => {
        timeoutController.abort(new DOMException('Gemini inactivity timeout', 'TimeoutError'));
      }, settings.timeoutMs);
    };
    const clearArmedTimeout = () => {
      if (timeoutTimer) {
        clearTimeout(timeoutTimer);
        timeoutTimer = undefined;
      }
    };

    const signal = AbortSignal.any([cancellation, timeoutController.signal]);
    const method = settings.streaming ? 'streamGenerateContent?alt=sse' : 'generateContent';
    const buildInit = (targetModel: string, attemptSignal: AbortSignal): RequestInit => ({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: attemptSignal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: chatPrompt }] },
        contents: turns.map((turn) => ({
          role: turn.role === 'user' ? 'user' : 'model',
          parts: [{ text: turn.content }],
        })),
        generationConfig: {
          maxOutputTokens: settings.maxOutputTokens,
          responseModalities: ['TEXT'],
          ...(/^gemini-2\.5-flash/i.test(targetModel) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      }),
    });
    const buildUrl = (targetModel: string) =>
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:${method}`;

    let received = false;
    try {
      armTimeout();
      let response: Response;
      if (this.config.nodeEnv !== 'test' && settings.timeoutMs >= 5000) {
        const candidates = Array.from(new Set([model, 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest']));
        let lastResponse: Response | undefined;
        let lastError: unknown;
        for (let idx = 0; idx < candidates.length; idx++) {
          const candidateModel = candidates[idx];
          const isLast = idx === candidates.length - 1;
          const ttfbAbort = !isLast ? AbortSignal.timeout(Math.min(10_000, settings.timeoutMs)) : undefined;
          const attemptSignal = ttfbAbort ? AbortSignal.any([signal, ttfbAbort]) : signal;
          try {
            const candidateRes = await fetch(buildUrl(candidateModel), buildInit(candidateModel, attemptSignal));
            if (candidateRes.status === 503 && !isLast && !signal.aborted) {
              this.logger.warn(`Gemini model ${candidateModel} overloaded (503), trying fallback model...`);
              await candidateRes.body?.cancel().catch(() => undefined);
              continue;
            }
            lastResponse = candidateRes;
            break;
          } catch (attemptErr) {
            if (signal.aborted) throw attemptErr;
            if (!isLast && ttfbAbort?.aborted) {
              this.logger.warn(`Gemini model ${candidateModel} TTFB exceeded 10s, trying fallback model...`);
              continue;
            }
            lastError = attemptErr;
            break;
          }
        }
        if (!lastResponse) {
          throw lastError ?? new Error('Gemini upstream unreachable');
        }
        response = lastResponse;
      } else {
        response = await fetch(buildUrl(model), buildInit(model, signal));
      }

      armTimeout();
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: {
            message?: string;
            details?: Array<{ '@type'?: string; reason?: string }>;
          };
        } | null;
        const details = payload?.error?.details ?? [];
        const hasQuotaDetail = details.some((detail) => detail['@type']?.includes('QuotaFailure'));
        const reason =
          details.find((detail) => detail.reason)?.reason ??
          (hasQuotaDetail ? 'RESOURCE_EXHAUSTED_QUOTA' : undefined);
        const error = providerError(response.status, reason, payload?.error?.message);
        const retryAfter = response.headers.get('Retry-After');
        if (retryAfter && response.status === 429) {
          const seconds = /^\d+$/.test(retryAfter)
            ? Number(retryAfter)
            : Math.ceil((Date.parse(retryAfter) - Date.now()) / 1000);
          if (Number.isFinite(seconds) && seconds > 0) {
            throw new HttpException({ ...(error.getResponse() as object), retryAfter: seconds }, error.getStatus());
          }
        }
        throw error;
      }
      if (!response.body) throw chatError(502, 'EMPTY_RESPONSE', 'Gemini chưa trả về nội dung.');
      const events = settings.streaming ? geminiEvents(response.body) : [await response.json()];
      for await (const event of events) {
        armTimeout();
        const payload = event as GeminiGenerateContentResponse;
        const candidate = payload.candidates?.[0];
        if (
          payload.promptFeedback?.blockReason ||
          ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'].includes(candidate?.finishReason ?? '')
        ) {
          throw chatError(422, 'RESPONSE_BLOCKED', 'Gemini không thể trả lời nội dung này.');
        }
        for (const part of candidate?.content?.parts ?? []) {
          if (!part.thought && part.text) {
            received = true;
            yield part.text;
          }
        }
      }
      clearArmedTimeout();
      if (!received) throw chatError(502, 'EMPTY_RESPONSE', 'Gemini chưa trả về nội dung.');
    } catch (error) {
      clearArmedTimeout();
      if (cancellation.aborted || error instanceof HttpException) throw error;
      if (timeoutController.signal.aborted) {
        throw chatError(504, 'GEMINI_TIMEOUT', 'Phản hồi mất quá nhiều thời gian.');
      }
      if (received) {
        throw chatError(502, 'STREAM_INTERRUPTED', 'Luồng phản hồi từ AI bị ngắt giữa chừng.');
      }
      throw chatError(503, 'NETWORK_ERROR', 'Không thể kết nối đến Gemini.');
    } finally {
      clearArmedTimeout();
    }
  }

  async analyzeMood(message: string): Promise<MoodAnalysisResult | null> {
    const apiKey = this.config.geminiApiKey?.trim() ?? '';
    if (!apiKey) {
      return null;
    }

    const model = this.config.geminiModel?.trim().replace(/^models\//, '');
    if (!model || !this.config.aiChat?.enabled) return null;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const requestBody = {
      systemInstruction: {
        parts: [
          {
            text: 'Bạn là Trợ lý Cảm xúc Âm nhạc AI của DMPTiFy. Hãy phản hồi bằng tiếng Việt đồng cảm, tinh tế và luôn gọi hàm recommend_music_by_mood với đúng 1 mood trong danh sách cho phép.',
          },
        ],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: message }],
        },
      ],
      tools: [
        {
          functionDeclarations: [
            {
              name: 'recommend_music_by_mood',
              description:
                'Recommend music mood, target BPM, mood label, empathetic Vietnamese reply, and playlist title based on user sentiment.',
              parameters: {
                type: 'OBJECT',
                properties: {
                  mood: {
                    type: 'STRING',
                    enum: ['chill', 'sad', 'energetic', 'focus', 'acoustic'],
                  },
                  targetBpm: {
                    type: 'INTEGER',
                  },
                  moodLabel: {
                    type: 'STRING',
                  },
                  empathyReply: {
                    type: 'STRING',
                  },
                  playlistTitle: {
                    type: 'STRING',
                  },
                },
                required: ['mood', 'targetBpm', 'moodLabel', 'empathyReply', 'playlistTitle'],
              },
            },
          ],
        },
      ],
      toolConfig: {
        functionCallingConfig: {
          mode: 'ANY',
          allowedFunctionNames: ['recommend_music_by_mood'],
        },
      },
    };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        this.logger.warn(`Gemini API returned HTTP ${response.status}; falling back to local engine.`);
        return null;
      }

      const payload = (await response.json()) as GeminiGenerateContentResponse;
      const parts = payload.candidates?.[0]?.content?.parts ?? [];
      const callPart = parts.find(
        (part) => part.functionCall?.name === 'recommend_music_by_mood' && part.functionCall.args,
      );

      if (!callPart?.functionCall?.args) {
        this.logger.warn('Gemini response missing recommend_music_by_mood function call; falling back.');
        return null;
      }

      return this.normalizeFunctionArgs(callPart.functionCall.args);
    } catch {
      this.logger.warn('Gemini request failed for offline recommendations.');
      return null;
    }
  }

  private normalizeFunctionArgs(args: Record<string, unknown>): MoodAnalysisResult | null {
    const rawMood = typeof args.mood === 'string' ? args.mood.trim().toLowerCase() : '';
    const mood: MoodType = ALLOWED_MOODS.has(rawMood as MoodType)
      ? (rawMood as MoodType)
      : 'chill';

    const parsedBpm = Number(args.targetBpm);
    const targetBpm =
      Number.isFinite(parsedBpm) && parsedBpm >= 40 && parsedBpm <= 220
        ? Math.round(parsedBpm)
        : DEFAULT_BPM_BY_MOOD[mood];

    const moodLabel =
      typeof args.moodLabel === 'string' && args.moodLabel.trim()
        ? args.moodLabel.trim()
        : `Tâm trạng ${mood}`;
    const empathyReply =
      typeof args.empathyReply === 'string' && args.empathyReply.trim()
        ? args.empathyReply.trim()
        : 'Em đã lắng nghe tâm trạng của anh và chọn những giai điệu phù hợp nhất dưới đây:';
    const playlistTitle =
      typeof args.playlistTitle === 'string' && args.playlistTitle.trim()
        ? args.playlistTitle.trim()
        : `DMPTiFy AI - ${moodLabel}`;

    return {
      mood,
      targetBpm,
      moodLabel,
      empathyReply,
      playlistTitle,
    };
  }
}
