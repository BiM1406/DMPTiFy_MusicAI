'use client';

import { ArrowUpRight, Compass, Headphones, MessageCircle, Sparkles } from 'lucide-react';

export interface SuggestedPromptItem {
  id: string;
  label: string;
  prompt: string;
  Icon: typeof Headphones;
}

const SUGGESTED_PROMPTS: SuggestedPromptItem[] = [
  {
    id: 'focus',
    label: 'Tìm nhạc để tập trung',
    prompt: 'Gợi ý nhạc để tập trung.',
    Icon: Headphones,
  },
  {
    id: 'talk',
    label: 'Mình muốn tâm sự',
    prompt: 'Mình muốn tâm sự một chút.',
    Icon: MessageCircle,
  },
  {
    id: 'vpop',
    label: 'Khám phá nhạc Việt',
    prompt: 'Khám phá nhạc Việt hay và dễ nghe.',
    Icon: Compass,
  },
  {
    id: 'mood',
    label: 'Gợi ý nhạc theo tâm trạng',
    prompt: 'Gợi ý nhạc theo tâm trạng hôm nay.',
    Icon: Sparkles,
  },
];

export function ChatSoundWave({ className = 'chat-wave' }: { className?: string }) {
  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 28 24" fill="currentColor">
      <rect x="1" y="9" width="3" height="6" rx="1.5" />
      <rect x="7" y="5" width="3" height="14" rx="1.5" />
      <rect x="13" y="1" width="3" height="22" rx="1.5" />
      <rect x="19" y="4" width="3" height="16" rx="1.5" />
      <rect x="25" y="8" width="3" height="8" rx="1.5" />
    </svg>
  );
}

interface ChatWelcomeScreenProps {
  onSelectPrompt: (prompt: string) => void;
  draftNotice?: string;
}

export function ChatWelcomeScreen({ onSelectPrompt, draftNotice }: ChatWelcomeScreenProps) {
  return (
    <div className="chat-welcome">
      <div className="chat-vinyl" aria-hidden="true">
        <div className="chat-vinyl-glow" />
        <div className="chat-vinyl-disc" />
        <div className="chat-vinyl-center">
          <ChatSoundWave />
        </div>
      </div>

      <div className="chat-welcome-copy">
        <h3>Hôm nay bạn thấy thế nào?</h3>
        <p>Mình có thể lắng nghe bạn hoặc gợi ý âm nhạc theo tâm trạng.</p>
      </div>

      <div className="chat-suggested-list" role="group" aria-label="Gợi ý bắt đầu trò chuyện">
        {SUGGESTED_PROMPTS.map(({ id, label, prompt, Icon }) => (
          <button
            key={id}
            type="button"
            className="chat-suggested-card"
            onClick={() => onSelectPrompt(prompt)}
          >
            <span className="chat-suggested-icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <span className="chat-suggested-label">{label}</span>
            <ArrowUpRight size={16} className="chat-suggested-arrow" aria-hidden="true" />
          </button>
        ))}
      </div>

      {draftNotice && (
        <p role="status" className="chat-draft-notice">
          {draftNotice}
        </p>
      )}
    </div>
  );
}
