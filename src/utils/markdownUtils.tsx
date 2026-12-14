// src/utils/markdownUtils.tsx
import type { ReactNode } from 'react';

export function formatMarkdownText(text: string): ReactNode {
  const regex = /(\*\*.*?\*\*|\[.*?\]\(.*?\))/g;
  const parts = text.split(regex);

  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold text-slate-900">{part.slice(2, -2)}</strong>;
    }
    const linkMatch = part.match(/^\[(.*?)\]\((.*?)\)$/);
    if (linkMatch) {
      let label = linkMatch[1];
      let href = linkMatch[2];
      href = href.replace('mailto:[', 'mailto:').replace(']', '');
      label = label.replace(/^\[/, '').replace(/\]$/, '');
      return (
        <a
          key={i}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-indigo-600 font-medium underline underline-offset-2 hover:text-indigo-800 transition"
        >
          {label}
        </a>
      );
    }
    return part;
  });
}

export function renderMarkdown(md: string, centered: boolean = false): ReactNode[] {
  const lines = md.split('\n');
  const elements: ReactNode[] = [];

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
    if (imgMatch) {
      const alt = imgMatch[1];
      const src = imgMatch[2];
      elements.push(
        <img
          key={index}
          src={src}
          alt={alt}
          className={`w-40 h-40 object-cover rounded-3xl shadow-md border border-slate-200 my-4 ${centered ? 'mx-auto' : ''}`}
        />
      );
      return;
    }

    if (trimmed.startsWith('# ')) {
      elements.push(<h1 key={index} className={`text-2xl font-extrabold text-slate-900 mb-3 tracking-tight ${centered ? 'text-center' : ''}`}>{trimmed.slice(2)}</h1>);
    } else if (trimmed.startsWith('## ')) {
      elements.push(<h2 key={index} className={`text-xl font-bold text-slate-900 mt-4 mb-2 ${centered ? 'text-center' : ''}`}>{trimmed.slice(3)}</h2>);
    } else if (trimmed.startsWith('### ')) {
      elements.push(<h3 key={index} className={`text-xs font-bold text-slate-900 mt-5 mb-1.5 uppercase tracking-wider font-mono ${centered ? 'text-center' : ''}`}>{trimmed.slice(4)}</h3>);
    } else if (trimmed === '---') {
      elements.push(<hr key={index} className="my-4 border-slate-200" />);
    } else if (trimmed.startsWith('- ')) {
      elements.push(<li key={index} className={`ml-4 list-disc text-slate-600 text-sm leading-relaxed my-1 ${centered ? 'text-center list-none ml-0' : ''}`}>{formatMarkdownText(trimmed.slice(2))}</li>);
    } else if (/^\d+\.\s/.test(trimmed)) {
      const text = trimmed.replace(/^\d+\.\s/, '');
      elements.push(<li key={index} className={`ml-4 list-decimal text-slate-600 text-sm leading-relaxed my-1 ${centered ? 'text-center list-none ml-0' : ''}`}>{formatMarkdownText(text)}</li>);
    } else {
      elements.push(<p key={index} className={`text-sm text-slate-600 leading-relaxed my-2 ${centered ? 'text-center' : ''}`}>{formatMarkdownText(trimmed)}</p>);
    }
  });

  return elements;
}
