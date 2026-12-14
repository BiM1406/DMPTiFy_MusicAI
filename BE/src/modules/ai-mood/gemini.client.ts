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
    const timeout = AbortSignal.timeout(settings.timeoutMs);
    const signal = AbortSignal.any([cancellation, timeout]);
    const method = settings.streaming ? 'streamGenerateContent?alt=sse' : 'generateContent';
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: chatPrompt }] },
          contents: turns.map(turn => ({
            role: turn.role === 'user' ? 'user' : 'model',
            parts: [{ text: turn.content }],
          })),
          generationConfig: { maxOutputTokens: settings.maxOutputTokens, responseModalities: ['TEXT'] },
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        const reason = payload?.error?.details?.find((detail: { reason?: string }) => detail.reason)?.reason;
        const error = providerError(response.status, reason);
        const retryAfter = response.headers.get('Retry-After');
        if (retryAfter && response.status === 429) {
          const seconds = /^\d+$/.test(retryAfter) ? Number(retryAfter) : Math.ceil((Date.parse(retryAfter) - Date.now()) / 1000);
          if (Number.isFinite(seconds) && seconds > 0) {
            throw new HttpException({ ...error.getResponse() as object, retryAfter: seconds }, error.getStatus());
          }
        }
        throw error;
      }
      if (!response.body) throw chatError(502, 'EMPTY_RESPONSE', 'Gemini chưa trả về nội dung.');
      const events = settings.streaming ? geminiEvents(response.body) : [await response.json()];
      let received = false;
      for await (const event of events) {
        const payload = event as GeminiGenerateContentResponse;
        const candidate = payload.candidates?.[0];
        if (payload.promptFeedback?.blockReason ||
            ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'].includes(candidate?.finishReason ?? '')) {
          throw chatError(422, 'RESPONSE_BLOCKED', 'Gemini không thể trả lời nội dung này.');
        }
        for (const part of candidate?.content?.parts ?? []) {
          if (!part.thought && part.text) {
            received = true;
            yield part.text;
          }
        }
      }
      if (!received) throw chatError(502, 'EMPTY_RESPONSE', 'Gemini chưa trả về nội dung.');
    } catch (error) {
      if (cancellation.aborted || error instanceof HttpException) throw error;
      if (timeout.aborted) throw chatError(504, 'GEMINI_TIMEOUT', 'Phản hồi mất quá nhiều thời gian.');
      throw chatError(503, 'NETWORK_ERROR', 'Không thể kết nối đến Gemini.');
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
