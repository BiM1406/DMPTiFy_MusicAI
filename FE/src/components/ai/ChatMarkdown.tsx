'use client';

import React, { Fragment, type ReactNode } from 'react';

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const INLINE_TOKEN =
  /(`[^`\n]+`|\[[^\]]+\]\((https?:\/\/[^\s)]+)\)|\*\*[^*\n]+\*\*|\*(?!\s)[^*\n]+?(?<!\s)\*|_(?!\s)[^_\n]+?(?<!\s)_)/g;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(INLINE_TOKEN.source, 'g');

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${match.index}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className="chat-md-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[') && match[2]) {
      const labelEnd = token.indexOf('](');
      const label = token.slice(1, labelEnd);
      const href = match[2];
      if (isSafeHttpUrl(href)) {
        nodes.push(
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="chat-md-link"
          >
            {label}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

type Block =
  | { type: 'code'; code: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'p'; lines: string[] };

const UNORDERED_ITEM = /^\s*(?:[*•-]\s+)(.+)$/;
const ORDERED_ITEM = /^\s*\d+\.\s+(.+)$/;

function parseBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  const segments = markdown.split('```');

  segments.forEach((segment, segIndex) => {
    if (segIndex % 2 === 1) {
      const code = segment.replace(/^[\w+-]*\r?\n/, '').replace(/\r?\n$/, '');
      blocks.push({ type: 'code', code });
      return;
    }

    const lines = segment.split(/\r?\n/);
    let currentParagraph: string[] = [];
    let currentList: { type: 'ul' | 'ol'; items: string[] } | null = null;

    const flushParagraph = () => {
      if (currentParagraph.length > 0) {
        blocks.push({ type: 'p', lines: currentParagraph });
        currentParagraph = [];
      }
    };
    const flushList = () => {
      if (currentList) {
        blocks.push(currentList);
        currentList = null;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (!line.trim()) {
        flushParagraph();
        flushList();
        continue;
      }

      const ulMatch = UNORDERED_ITEM.exec(line);
      if (ulMatch) {
        flushParagraph();
        if (currentList?.type === 'ul') {
          currentList.items.push(ulMatch[1].trim());
        } else {
          flushList();
          currentList = { type: 'ul', items: [ulMatch[1].trim()] };
        }
        continue;
      }

      const olMatch = ORDERED_ITEM.exec(line);
      if (olMatch) {
        flushParagraph();
        if (currentList?.type === 'ol') {
          currentList.items.push(olMatch[1].trim());
        } else {
          flushList();
          currentList = { type: 'ol', items: [olMatch[1].trim()] };
        }
        continue;
      }

      flushList();
      currentParagraph.push(line);
    }

    flushParagraph();
    flushList();
  });

  return blocks;
}

export function ChatMarkdown({ text }: { text: string }) {
  if (!text) return null;
  const blocks = parseBlocks(text);

  return (
    <div className="chat-md">
      {blocks.map((block, index) => {
        if (block.type === 'code') {
          return (
            <pre key={index} className="chat-md-pre">
              <code>{block.code}</code>
            </pre>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={index} className="chat-md-list">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item, `ul-${index}-${itemIndex}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={index} className="chat-md-olist">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item, `ol-${index}-${itemIndex}`)}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={index} className="chat-md-p">
            {block.lines.map((line, lineIndex) => (
              <Fragment key={lineIndex}>
                {lineIndex > 0 && <br />}
                {renderInline(line, `p-${index}-${lineIndex}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
