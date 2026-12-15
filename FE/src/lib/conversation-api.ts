import { getApiBaseUrl, type YouTubeTrackDto } from './api-client';

export type ConversationTurn = { role: 'user' | 'assistant'; content: string };

export type AiErrorCode =
  | 'AI_DISABLED'
  | 'API_KEY_MISSING'
  | 'API_KEY_INVALID'
  | 'MODEL_NOT_FOUND'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'STREAM_INTERRUPTED'
  | 'INTERNAL_SERVER_ERROR';

export interface ClassifiedAiError {
  code: AiErrorCode;
  userMessage: string;
  headerStatus: string;
  retryable: boolean;
  isDisabledState: boolean;
}

export class ChatStreamError extends Error {
  readonly code: AiErrorCode;
  readonly headerStatus: string;
  readonly retryable: boolean;
  readonly isDisabledState: boolean;

  constructor(classified: ClassifiedAiError) {
    super(classified.userMessage);
    this.name = 'ChatStreamError';
    this.code = classified.code;
    this.headerStatus = classified.headerStatus;
    this.retryable = classified.retryable;
    this.isDisabledState = classified.isDisabledState;
  }
}

export function classifyAiError(rawCode?: string, httpStatus?: number): ClassifiedAiError {
  const normalized = (rawCode ?? '').trim().toUpperCase();

  if (normalized === 'AI_CHAT_DISABLED' || normalized === 'AI_DISABLED') {
    return {
      code: 'AI_DISABLED',
      userMessage: 'Trợ lý AI hiện đang tạm tắt trên hệ thống.',
      headerStatus: 'Trợ lý AI đang tắt',
      retryable: false,
      isDisabledState: true,
    };
  }

  if (normalized === 'GEMINI_API_KEY_MISSING' || normalized === 'API_KEY_MISSING') {
    return {
      code: 'API_KEY_MISSING',
      userMessage: 'Trợ lý AI chưa được cấu hình khóa kết nối trên máy chủ.',
      headerStatus: 'AI chưa được cấu hình',
      retryable: false,
      isDisabledState: true,
    };
  }

  if (
    normalized === 'GEMINI_API_KEY_INVALID' ||
    normalized === 'GEMINI_PERMISSION_DENIED' ||
    normalized === 'API_KEY_INVALID'
  ) {
    return {
      code: 'API_KEY_INVALID',
      userMessage: 'Thông tin xác thực trợ lý AI không hợp lệ hoặc chưa được cấp quyền.',
      headerStatus: 'Dịch vụ tạm thời không khả dụng',
      retryable: false,
      isDisabledState: true,
    };
  }

  if (normalized === 'GEMINI_MODEL_NOT_FOUND' || normalized === 'MODEL_NOT_FOUND') {
    return {
      code: 'MODEL_NOT_FOUND',
      userMessage: 'Mô hình trợ lý AI đã cấu hình hiện không khả dụng.',
      headerStatus: 'Dịch vụ tạm thời không khả dụng',
      retryable: false,
      isDisabledState: true,
    };
  }

  if (normalized === 'GEMINI_QUOTA_EXCEEDED' || normalized === 'QUOTA_EXCEEDED') {
    return {
      code: 'QUOTA_EXCEEDED',
      userMessage: 'Đã hết hạn mức sử dụng trợ lý AI trong thời điểm hiện tại. Vui lòng thử lại sau.',
      headerStatus: 'Đã hết hạn mức AI',
      retryable: false,
      isDisabledState: false,
    };
  }

  if (
    normalized === 'GEMINI_RATE_LIMITED' ||
    normalized === 'AI_CHAT_RATE_LIMITED' ||
    normalized === 'AI_CHAT_BUSY' ||
    normalized === 'RATE_LIMITED' ||
    normalized === 'TOO_MANY_REQUESTS' ||
    httpStatus === 429
  ) {
    return {
      code: 'RATE_LIMITED',
      userMessage: 'Bạn đang gửi tin nhắn khá nhanh hoặc trợ lý đang bận. Vui lòng đợi vài giây rồi thử lại.',
      headerStatus: 'Tạm giới hạn tốc độ gửi',
      retryable: true,
      isDisabledState: false,
    };
  }

  if (normalized === 'GEMINI_TIMEOUT' || normalized === 'TIMEOUT' || httpStatus === 504) {
    return {
      code: 'TIMEOUT',
      userMessage: 'Trợ lý AI phản hồi quá thời gian chờ. Vui lòng thử lại.',
      headerStatus: 'Phản hồi quá thời gian',
      retryable: true,
      isDisabledState: false,
    };
  }

  if (normalized === 'NETWORK_ERROR') {
    return {
      code: 'NETWORK_ERROR',
      userMessage: 'Không thể kết nối đến máy chủ trợ lý AI. Vui lòng kiểm tra kết nối mạng.',
      headerStatus: 'Mất kết nối mạng',
      retryable: true,
      isDisabledState: false,
    };
  }

  if (normalized === 'STREAM_INTERRUPTED') {
    return {
      code: 'STREAM_INTERRUPTED',
      userMessage: 'Luồng phản hồi bị ngắt giữa chừng. Bạn có thể bấm Thử lại.',
      headerStatus: 'Phản hồi bị gián đoạn',
      retryable: true,
      isDisabledState: false,
    };
  }

  if (normalized === 'RESPONSE_BLOCKED' || normalized === 'INVALID_REQUEST' || httpStatus === 400 || httpStatus === 422) {
    return {
      code: 'INTERNAL_SERVER_ERROR',
      userMessage:
        normalized === 'RESPONSE_BLOCKED'
          ? 'Trợ lý AI không thể trả lời nội dung này. Hãy thử diễn đạt theo cách khác.'
          : 'Nội dung tin nhắn không hợp lệ. Vui lòng kiểm tra lại.',
      headerStatus: 'Không thể xử lý yêu cầu',
      retryable: false,
      isDisabledState: false,
    };
  }

  return {
    code: 'INTERNAL_SERVER_ERROR',
    userMessage: 'Dịch vụ trợ lý AI đang tạm thời không khả dụng. Vui lòng thử lại sau giây lát.',
    headerStatus: 'Dịch vụ tạm thời không khả dụng',
    retryable: true,
    isDisabledState: false,
  };
}

const CLIENT_INACTIVITY_TIMEOUT_MS = 45_000;

export async function streamConversation(
  conversationId: string,
  message: string,
  history: ConversationTurn[],
  signal: AbortSignal,
  receive: (text: string) => void,
  onRecommendations?: (tracks: YouTubeTrackDto[]) => void,
) {
  const timeoutController = new AbortController();
  let inactivityTimer: ReturnType<typeof setTimeout> | undefined;
  const resetInactivityTimer = () => {
    if (inactivityTimer) clearTimeout(inactivityTimer);
    inactivityTimer = setTimeout(() => {
      timeoutController.abort(new DOMException('Client stream inactivity timeout', 'TimeoutError'));
    }, CLIENT_INACTIVITY_TIMEOUT_MS);
  };
  const clearInactivityTimer = () => {
    if (inactivityTimer) {
      clearTimeout(inactivityTimer);
      inactivityTimer = undefined;
    }
  };

  const combinedController = new AbortController();
  const onExternalAbort = () => combinedController.abort(signal.reason);
  const onTimeoutAbort = () => combinedController.abort(timeoutController.signal.reason);
  if (signal.aborted) {
    combinedController.abort(signal.reason);
  } else {
    signal.addEventListener('abort', onExternalAbort, { once: true });
    timeoutController.signal.addEventListener('abort', onTimeoutAbort, { once: true });
  }

  let response: Response;
  let complete = false;
  let intent = '';
  let receivedAnyDelta = false;

  try {
    resetInactivityTimer();
    try {
      response = await fetch(getApiBaseUrl() + '/v1/ai/conversation', {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId, message, history }),
        signal: combinedController.signal,
      });
    } catch (error) {
      if (signal.aborted) throw error;
      if (timeoutController.signal.aborted) {
        throw new ChatStreamError(classifyAiError('TIMEOUT', 504));
      }
      throw new ChatStreamError(classifyAiError('NETWORK_ERROR'));
    }

    resetInactivityTimer();
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        error?: { code?: string; message?: string };
      } | null;
      throw new ChatStreamError(classifyAiError(payload?.error?.code, response.status));
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new ChatStreamError(classifyAiError('INTERNAL_SERVER_ERROR', 502));
    }

    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        let chunkResult: ReadableStreamReadResult<Uint8Array>;
        try {
          chunkResult = await reader.read();
        } catch (readError) {
          // Never report an error after valid completion signal has already arrived.
          if (complete) break;
          if (signal.aborted) throw readError;
          if (timeoutController.signal.aborted) {
            throw new ChatStreamError(classifyAiError('TIMEOUT', 504));
          }
          throw new ChatStreamError(
            classifyAiError(receivedAnyDelta ? 'STREAM_INTERRUPTED' : 'NETWORK_ERROR'),
          );
        }

        const { value, done } = chunkResult;
        resetInactivityTimer();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        if (done && buffer.trim()) lines.push(buffer);

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          let event: {
            type?: string;
            text?: string;
            tracks?: unknown;
            provider?: string;
            intent?: string;
            error?: { code?: string };
          };
          try {
            event = JSON.parse(line);
          } catch {
            if (complete) continue;
            throw new ChatStreamError(classifyAiError('STREAM_INTERRUPTED'));
          }

          if (event.type === 'intent' && typeof event.intent === 'string') {
            intent = event.intent;
          } else if (event.type === 'delta' && typeof event.text === 'string') {
            receivedAnyDelta = true;
            receive(event.text);
          } else if (event.type === 'recommendations' && Array.isArray(event.tracks)) {
            onRecommendations?.(event.tracks as YouTubeTrackDto[]);
          } else if (event.type === 'error') {
            if (complete) continue;
            throw new ChatStreamError(
              classifyAiError(event.error?.code ?? (receivedAnyDelta ? 'STREAM_INTERRUPTED' : 'INTERNAL_SERVER_ERROR')),
            );
          } else if (event.type === 'done' && event.provider === 'gemini') {
            complete = true;
            if (typeof event.intent === 'string' && event.intent) {
              intent = event.intent;
            }
          }
        }
        if (done || complete) break;
      }

      if (!complete) {
        if (signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        throw new ChatStreamError(classifyAiError('STREAM_INTERRUPTED'));
      }
      return intent;
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  } finally {
    clearInactivityTimer();
    signal.removeEventListener('abort', onExternalAbort);
    timeoutController.signal.removeEventListener('abort', onTimeoutAbort);
  }
}
