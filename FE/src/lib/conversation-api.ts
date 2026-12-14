import { getApiBaseUrl, type YouTubeTrackDto } from './api-client';

export type ConversationTurn = { role: 'user' | 'assistant'; content: string };

export async function streamConversation(
  conversationId: string,
  message: string,
  history: ConversationTurn[],
  signal: AbortSignal,
  receive: (text: string) => void,
  onRecommendations?: (tracks: YouTubeTrackDto[]) => void,
) {
  let response: Response;
  try {
    response = await fetch(getApiBaseUrl() + '/v1/ai/conversation', {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId, message, history }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error('Không thể kết nối đến máy chủ.');
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error?.message ?? 'Trợ lý AI đang tạm thời không khả dụng.');
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Không nhận được phản hồi từ trợ lý.');
  const decoder = new TextDecoder();
  let buffer = '';
  let complete = false;
  let intent = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      if (done && buffer.trim()) lines.push(buffer);
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.type === 'delta' && typeof event.text === 'string') receive(event.text);
        if (event.type === 'recommendations' && Array.isArray(event.tracks)) {
          onRecommendations?.(event.tracks as YouTubeTrackDto[]);
        }
        if (event.type === 'error') throw new Error(event.error?.message ?? 'Phản hồi bị gián đoạn.');
        if (event.type === 'done' && event.provider === 'gemini') {
          complete = true;
          intent = typeof event.intent === 'string' ? event.intent : '';
        }
      }
      if (done) break;
    }
    if (!complete) throw new Error('Phản hồi bị gián đoạn. Vui lòng thử lại.');
    return intent;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
