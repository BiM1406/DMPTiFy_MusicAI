'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useAudioStore } from '../../store/useAudioStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useDockedPanel } from '../../hooks/useDockedPanel';
import { usePanelFocus } from '../../hooks/usePanelFocus';
import { mapYouTubeTrackToSong, type YouTubeTrackDto } from '../../lib/api-client';
import { streamConversation, type ConversationTurn } from '../../lib/conversation-api';
import { canPlaySong } from '../../lib/playback-source';
import { CoverImage } from '../common/CoverImage';
import { ChatMarkdown } from './ChatMarkdown';
import { ChatSoundWave, ChatWelcomeScreen } from './ChatWelcomeScreen';

type Message = ConversationTurn & {
  id: string;
  timestamp: number;
  intent?: string;
  recommendations?: YouTubeTrackDto[];
  status: 'complete' | 'streaming' | 'stopped' | 'error';
};
type Chat = { id: string; messages: Message[] };

const quickPrompts = [
  'Nhạc thư giãn nhẹ nhàng.',
  'Gợi ý nhạc để tập trung.',
  'Mình muốn tâm sự.',
  'Khám phá âm nhạc Việt.',
];

function newChat(): Chat {
  return { id: crypto.randomUUID(), messages: [] };
}

function createMessage(role: Message['role'], content: string, status: Message['status']): Message {
  return { id: crypto.randomUUID(), role, content, timestamp: Date.now(), status };
}

function readChat(key: string): Chat {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Chat | null;
    if (saved && typeof saved.id === 'string' && Array.isArray(saved.messages)) {
      return {
        ...saved,
        messages: saved.messages
          .filter((message) => !(message.role === 'assistant' && message.status === 'error' && !message.content.trim()))
          .map((message) => (message.status === 'streaming' ? { ...message, status: 'stopped' } : message)),
      };
    }
  } catch {
    /* Browser storage can be unavailable. */
  }
  return newChat();
}

function historyFor(messages: Message[], input: string): ConversationTurn[] {
  const history: ConversationTurn[] = [];
  let size = input.length;
  for (let i = messages.length - 2; i >= 0 && history.length < 20; i -= 2) {
    const user = messages[i];
    const assistant = messages[i + 1];
    if (
      user.role !== 'user' ||
      assistant.role !== 'assistant' ||
      assistant.status !== 'complete' ||
      !assistant.content.trim()
    ) {
      continue;
    }
    const content = assistant.content.slice(0, 12000);
    size += user.content.length + content.length;
    if (size > 24000) break;
    history.unshift({ role: 'user', content: user.content }, { role: 'assistant', content });
  }
  return history;
}

function CatalogMatches({ message }: { message: Message }) {
  const catalog = useAudioStore((state) => state.catalog);
  const currentSong = useAudioStore((state) => state.currentSong);
  const isPlaying = useAudioStore((state) => state.isPlaying);
  const playSong = useAudioStore((state) => state.playSong);
  const togglePlay = useAudioStore((state) => state.togglePlay);

  if (
    message.status !== 'complete' ||
    !['MUSIC_RECOMMENDATION', 'MOOD_RECOMMENDATION', 'MUSIC_SEARCH', 'PLAYBACK_REQUEST', 'FOLLOW_UP'].includes(
      message.intent ?? '',
    )
  ) {
    return null;
  }

  const titles = new Set(
    Array.from(message.content.matchAll(/\*\*([^*\n]+)\*\*/g), (match) =>
      match[1].trim().normalize('NFC').toLowerCase(),
    ),
  );
  const matches = catalog
    .filter((song) => canPlaySong(song) && titles.has(song.title.trim().normalize('NFC').toLowerCase()))
    .slice(0, 4);
  const ytTracks = (message.recommendations ?? [])
    .filter((track) => !matches.some((song) => song.youtubeVideoId === track.videoId))
    .slice(0, 3);

  if (!matches.length && !ytTracks.length) {
    return message.intent === 'PLAYBACK_REQUEST' ? (
      <p className="chat-playback-note">Chưa tìm thấy bài có nguồn phát phù hợp trong danh mục hiện có.</p>
    ) : null;
  }

  return (
    <div className="chat-rec-list">
      {matches.map((song) => {
        const active = currentSong?.id === song.id && isPlaying;
        return (
          <button
            key={song.id}
            type="button"
            className="chat-rec-card"
            aria-label={`${active ? 'Tạm dừng' : 'Phát'} ${song.title}`}
            onClick={() => (currentSong?.id === song.id ? togglePlay() : playSong(song))}
          >
            <span className="chat-rec-cover">
              <CoverImage src={song.coverUrl} sizes="40px" iconSize={16} />
            </span>
            <span className="chat-rec-meta">
              <strong className="truncate">{song.title}</strong>
              <small className="truncate">{song.artist}</small>
            </span>
            <span className="chat-rec-play" aria-hidden="true">
              {active ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
            </span>
          </button>
        );
      })}
      {ytTracks.map((track) => {
        const mapped = mapYouTubeTrackToSong(track);
        return (
          <button
            key={track.id}
            type="button"
            className="chat-rec-card"
            aria-label={`Chọn ${track.title} trên YouTube`}
            onClick={() => playSong(mapped)}
          >
            <span className="chat-rec-cover">
              <CoverImage src={track.thumbnailUrl} sizes="40px" iconSize={16} />
            </span>
            <span className="chat-rec-meta">
              <strong className="truncate">{track.title}</strong>
              <small className="truncate">{track.channelTitle} · YouTube</small>
            </span>
            <span className="chat-rec-play" aria-hidden="true">
              <Play size={14} fill="currentColor" />
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function AiChatDrawer() {
  const open = useAudioStore((state) => state.isAiDrawerOpen);
  const toggle = useAudioStore((state) => state.toggleAiDrawer);
  const owner = useAuthStore((state) => state.user?.id ?? 'guest');
  const storageKey = 'dmptify:gemini:' + owner;

  const panel = useRef<HTMLElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const nearEnd = useRef(true);
  const request = useRef<AbortController | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const docked = useDockedPanel();
  usePanelFocus(panel, open && !docked, true, toggle);

  const [chat, setChat] = useState<Chat | null>(null);
  const [restored, setRestored] = useState<Chat | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [failedInput, setFailedInput] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [draftNotice, setDraftNotice] = useState('');
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!chat) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ ...chat, messages: chat.messages.slice(-60) }));
    } catch {
      /* Keep the current tab usable when storage fails. */
    }
  }, [chat, storageKey]);

  useLayoutEffect(() => {
    if (open && feed.current && nearEnd.current) {
      feed.current.scrollTop = feed.current.scrollHeight;
    }
  }, [chat, busy, open]);

  useLayoutEffect(() => {
    if (!textarea.current) return;
    textarea.current.style.height = 'auto';
    textarea.current.style.height = Math.min(140, textarea.current.scrollHeight) + 'px';
  }, [draft, open]);

  function reset() {
    request.current?.abort();
    request.current = null;
    nearEnd.current = true;
    setShowScrollBottom(false);
    setBusy(false);
    const fresh = newChat();
    setChat(fresh);
    setRestored(fresh);
    setError('');
    setFailedInput(null);
    setDraft('');
    setCopiedId(null);
    setDraftNotice('');
  }

  function handleSelectSuggestedPrompt(prompt: string) {
    if (draft.trim() && draft.trim() !== prompt.trim()) {
      setDraftNotice('Bạn đang có nội dung đang nhập. Hãy xóa bản nháp trước khi chọn gợi ý mới.');
      textarea.current?.focus();
      return;
    }
    setDraftNotice('');
    setDraft(prompt);
    requestAnimationFrame(() => {
      const node = textarea.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(prompt.length, prompt.length);
    });
  }

  async function handleCopy(message: Message) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  }

  async function send(value: string, regenerate = false) {
    const text = value.trim();
    if (!text || request.current) return;
    const current = chat ?? restored ?? readChat(storageKey);
    const lastEntry = current.messages.at(-1);
    const retryingUnansweredUser =
      lastEntry?.role === 'user' && lastEntry.content === text;
    const retryingAssistantError =
      lastEntry?.role === 'assistant' &&
      lastEntry.status === 'error' &&
      current.messages.at(-2)?.content === text;

    const previous = regenerate
      ? lastEntry?.role === 'assistant'
        ? current.messages.slice(0, -2)
        : current.messages.slice(0, -1)
      : retryingAssistantError
        ? current.messages.slice(0, -2)
        : retryingUnansweredUser
          ? current.messages.slice(0, -1)
          : current.messages;

    const controller = new AbortController();
    const assistant = createMessage('assistant', '', 'streaming');
    const user = createMessage('user', text, 'complete');
    const base = [...previous, user].slice(-59);

    request.current = controller;
    nearEnd.current = true;
    setShowScrollBottom(false);
    setChat({ id: current.id, messages: [...base, assistant] });
    setDraft('');
    setDraftNotice('');
    setError('');
    setFailedInput(null);
    setCopiedId(null);
    setBusy(true);

    let reply = '';
    let recommendations: YouTubeTrackDto[] | undefined;
    const update = (status: Message['status'], intent?: string) => {
      if (status === 'error' && !reply.trim()) {
        // Avoid leaving an empty AI bubble when a request fails before receiving any text.
        setChat({ id: current.id, messages: base });
        return;
      }
      setChat({
        id: current.id,
        messages: [...base, { ...assistant, content: reply, status, intent, recommendations }],
      });
    };

    try {
      const intent = await streamConversation(
        current.id,
        text,
        historyFor(previous, text),
        controller.signal,
        (chunk) => {
          if (request.current !== controller) return;
          reply += chunk;
          update('streaming');
        },
        (tracks) => {
          if (request.current !== controller) return;
          recommendations = tracks;
        },
      );
      if (request.current !== controller) return;
      update('complete', intent);
    } catch (failure) {
      if (request.current !== controller) return;
      update(controller.signal.aborted ? 'stopped' : 'error');
      if (!controller.signal.aborted) {
        setError(failure instanceof Error ? failure.message : 'Không gửi được tin nhắn.');
        setFailedInput(text);
        setDraft((currentDraft) => (currentDraft.trim() ? currentDraft : text));
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  // The workspace keys this component by account. Each account has its own session storage key.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => setRestored(readChat(storageKey)));
    return () => cancelAnimationFrame(frame);
  }, [open, storageKey]);

  if (!open) return null;

  const activeChat = chat ?? restored;
  const isRestoring = activeChat === null;
  const messages = activeChat?.messages ?? [];
  const lastUser = messages.at(-2);
  const lastAssistant = messages.at(-1);
  const showWelcome = !isRestoring && !busy && messages.length === 0;

  const statusTone = busy ? 'busy' : error ? 'error' : 'ready';
  const statusLabel = busy
    ? 'Đang phản hồi…'
    : error
      ? error.includes('chưa được cấu hình')
        ? 'AI chưa được cấu hình'
        : 'Kết nối bị gián đoạn'
      : 'Sẵn sàng trò chuyện';

  const scrollToBottom = () => {
    if (!feed.current) return;
    nearEnd.current = true;
    setShowScrollBottom(false);
    feed.current.scrollTo({ top: feed.current.scrollHeight, behavior: 'smooth' });
  };

  return (
    <>
      {!docked && (
        <button
          type="button"
          data-panel-backdrop
          tabIndex={-1}
          aria-label="Đóng trò chuyện"
          className="chat-backdrop"
          onClick={toggle}
        />
      )}
      <aside
        data-glass="drawer"
        ref={panel}
        role={docked ? 'complementary' : 'dialog'}
        aria-label="DMPTiFy AI"
        tabIndex={-1}
        data-chat
        className="app-chat flex min-h-0 flex-col transition-colors"
        onKeyDown={(event) => {
          if (docked && !event.defaultPrevented && event.key === 'Escape') toggle();
        }}
      >
        <header className="chat-header flex items-center justify-between gap-2 border-b border-border-hairline px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="chat-symbol" aria-hidden="true">
              {busy ? <ChatSoundWave className="chat-wave chat-wave-sm" /> : <Sparkles size={19} />}
            </span>
            <div className="min-w-0">
              <h2 className="chat-title truncate">DMPTiFy AI</h2>
              <p className="chat-status-line">
                <span className="chat-status-dot" data-state={statusTone} aria-hidden="true" />
                <span className="truncate">{statusLabel}</span>
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label="Cuộc trò chuyện mới"
              title="Cuộc trò chuyện mới"
              className="chat-header-btn"
              onClick={reset}
            >
              <Plus size={19} />
            </button>
            <button
              type="button"
              aria-label="Xóa lịch sử phiên"
              title="Xóa lịch sử phiên"
              className="chat-header-btn"
              onClick={reset}
            >
              <Trash2 size={18} />
            </button>
            <button
              type="button"
              aria-label="Đóng trợ lý"
              title="Đóng trợ lý"
              className="chat-header-btn"
              onClick={toggle}
            >
              <X size={19} />
            </button>
          </div>
        </header>

        <div className="chat-body-wrap">
          <div
            ref={feed}
            role="log"
            aria-live="off"
            className="chat-feed min-h-0 flex-1 overflow-y-auto px-4 py-4"
            onScroll={(event) => {
              const node = event.currentTarget;
              const distance = node.scrollHeight - node.clientHeight - node.scrollTop;
              nearEnd.current = distance < 96;
              setShowScrollBottom(messages.length > 0 && distance > 140);
            }}
          >
            {showWelcome ? (
              <ChatWelcomeScreen onSelectPrompt={handleSelectSuggestedPrompt} draftNotice={draftNotice} />
            ) : (
              <div className="chat-messages">
                {messages.map((message) => {
                  const isUser = message.role === 'user';
                  const isStreamingThis = !isUser && message.status === 'streaming';
                  const isCopied = copiedId === message.id;

                  return (
                    <div
                      key={message.id}
                      className={`chat-row ${isUser ? 'chat-row-user' : 'chat-row-ai'}`}
                    >
                      {!isUser && (
                        <span className="chat-ai-avatar" aria-hidden="true">
                          {isStreamingThis ? (
                            <ChatSoundWave className="chat-wave chat-wave-xs" />
                          ) : (
                            <Sparkles size={14} />
                          )}
                        </span>
                      )}
                      <div className={`chat-bubble-col ${isUser ? 'items-end' : 'items-start'}`}>
                        <div className={`chat-bubble ${isUser ? 'chat-bubble-user' : 'chat-bubble-ai'}`}>
                          {isUser ? (
                            <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                              {message.content}
                            </span>
                          ) : message.content ? (
                            <ChatMarkdown text={message.content} />
                          ) : (
                            <span className="chat-thinking">Gemini đang suy nghĩ…</span>
                          )}
                          {!isUser && <CatalogMatches message={message} />}
                          {message.status === 'stopped' && (
                            <p className="chat-stopped-note">Đã dừng phản hồi</p>
                          )}
                        </div>

                        {!isUser && message.status !== 'streaming' && (
                          <div className="chat-message-actions">
                            {message.content && (
                              <button
                                type="button"
                                aria-label={isCopied ? 'Đã sao chép' : 'Sao chép'}
                                title={isCopied ? 'Đã sao chép' : 'Sao chép'}
                                data-copied={isCopied || undefined}
                                onClick={() => void handleCopy(message)}
                              >
                                {isCopied ? <Check size={14} /> : <Copy size={14} />}
                              </button>
                            )}
                            {!busy && message.id === lastAssistant?.id && lastUser?.role === 'user' && (
                              <button
                                type="button"
                                aria-label={message.status === 'complete' ? 'Tạo lại phản hồi' : 'Thử lại'}
                                title={message.status === 'complete' ? 'Tạo lại phản hồi' : 'Thử lại'}
                                onClick={() => void send(lastUser.content, true)}
                              >
                                <RotateCcw size={14} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {error && (
                  <div role="alert" className="chat-error-banner">
                    <span>{error}</span>
                    {!busy && failedInput && (
                      <button
                        type="button"
                        aria-label="Thử lại"
                        title="Thử lại"
                        className="chat-error-retry"
                        onClick={() => void send(failedInput, true)}
                      >
                        <RotateCcw size={14} />
                        <span>Thử lại</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {showScrollBottom && (
            <button
              type="button"
              className="chat-scroll-bottom"
              aria-label="Cuộn xuống cuối"
              title="Cuộn xuống cuối"
              onClick={scrollToBottom}
            >
              <ArrowDown size={16} />
            </button>
          )}
        </div>

        <footer className="chat-footer border-t border-border-hairline">
          <details
            className="chat-prompts"
            data-empty={showWelcome ? 'true' : undefined}
          >
            <summary className="chat-prompts-summary">
              <span className="flex items-center gap-1.5">
                <Sparkles size={13} aria-hidden="true" />
                Gợi ý nhanh
              </span>
              <ChevronDown size={14} className="chat-prompts-chevron" aria-hidden="true" />
            </summary>
            <div className="chat-prompts-chips">
              {quickPrompts.map((prompt) => (
                <button
                  type="button"
                  key={prompt}
                  disabled={busy}
                  onClick={() => void send(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </details>

          <form
            className="chat-composer"
            onSubmit={(event) => {
              event.preventDefault();
              void send(draft);
            }}
          >
            <div className="chat-composer-shell">
              <textarea
                ref={textarea}
                data-panel-initial-focus
                rows={1}
                aria-label="Tin nhắn trò chuyện"
                maxLength={4000}
                value={draft}
                className="chat-composer-input"
                placeholder="Nhắn tin với DMPTiFy AI..."
                onChange={(event) => {
                  setDraft(event.target.value);
                  if (draftNotice) setDraftNotice('');
                }}
                onKeyDown={(event) => {
                  if (
                    event.key !== 'Enter' ||
                    event.shiftKey ||
                    event.nativeEvent.isComposing ||
                    event.keyCode === 229
                  ) {
                    return;
                  }
                  event.preventDefault();
                  void send(draft);
                }}
              />
              {busy ? (
                <button
                  type="button"
                  aria-label="Dừng phản hồi"
                  title="Dừng phản hồi"
                  className="chat-send-btn chat-stop-btn"
                  onClick={() => request.current?.abort()}
                >
                  <Square size={15} fill="currentColor" />
                </button>
              ) : (
                <button
                  type="submit"
                  aria-label="Gửi tin nhắn"
                  title="Gửi tin nhắn"
                  disabled={!draft.trim()}
                  className="chat-send-btn"
                >
                  <ArrowUp size={18} strokeWidth={2.4} />
                </button>
              )}
            </div>
            <p className="chat-privacy-note">Tin nhắn được gửi đến Gemini của Google.</p>
          </form>
        </footer>
      </aside>
    </>
  );
}
