import React from 'react';
import katex from 'katex';

// Generates a random session ID
export function generateUUID(): string {
  return Math.random().toString(36).substring(2, 11);
}

// Formats a date elegantly
export function formatTime(dateStr?: string): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// Parses raw mathematical expressions and symbols into beautiful, clean typographical LaTeX/unicode layout.
export function renderMath(expr: string, displayMode: boolean = false): React.ReactNode {
  if (!expr) return null;

  try {
    const html = katex.renderToString(expr, {
      displayMode,
      throwOnError: false,
      output: 'html',
    });
    return <span dangerouslySetInnerHTML={{ __html: html }} />;
  } catch (err) {
    console.error("KaTeX rendering error for expression:", expr, err);
    return <span className="font-sans font-medium tracking-wide text-[#000000]">{expr}</span>;
  }
}

// Clean up common LaTeX commands in plain prose if they occur outside of math blocks
function cleanRawLatexInPlain(plain: string): string {
  if (!plain) return "";
  return plain
    .replace(/\\approx\s?/g, ' ≈ ')
    .replace(/\\circ\s?/g, '°')
    .replace(/\\rho\s?/g, 'ρ')
    .replace(/\\mu\s?/g, 'µ')
    .replace(/\\sigma\s?/g, 'σ')
    .replace(/\\theta\s?/g, 'θ')
    .replace(/\\Delta\s?/g, 'Δ')
    .replace(/\\pi\s?/g, 'π')
    .replace(/\\cdot\s?/g, ' · ')
    .replace(/\\mathbf\{F\}\s?/g, 'F')
    .replace(/\\mathbf\{B\}\s?/g, 'B')
    .replace(/\\mathbf\{v\}\s?/g, 'v')
    .replace(/\\mathbf\s?/g, '')
    .replace(/\\bar\s?/g, '')
    .replace(/\\text\s?\{([^{}]+)\}/g, '$1')
    .replace(/\\,/g, ' ');
}

// Parses **bold**, bullet items, and LaTeX equations ($...$ and $$...$$) into styled React elements.
export function parseScientificResponse(text: string): React.ReactNode[] {
  if (!text) return [];

  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let inList = false;
  let listItems: string[] = [];

  const parseInlineMarkdown = (lineContent: string, lineIndex: number): React.ReactNode[] => {
    if (!lineContent) return [];
    
    const segments: React.ReactNode[] = [];
    let currentKey = 0;
    let i = 0;

    while (i < lineContent.length) {
      // 1. Double stars for bold (**text**)
      if (lineContent.startsWith('**', i)) {
        const nextBold = lineContent.indexOf('**', i + 2);
        if (nextBold !== -1) {
          const boldText = lineContent.substring(i + 2, nextBold);
          segments.push(
            <strong key={`bold-${lineIndex}-${currentKey++}`} className="font-bold text-[#0F1B2D]">
              {boldText}
            </strong>
          );
          i = nextBold + 2;
          continue;
        }
      }

      // 2. Double dollars for math block ($$math$$) inside a line
      if (lineContent.startsWith('$$', i)) {
        const nextDisp = lineContent.indexOf('$$', i + 2);
        if (nextDisp !== -1) {
          const mathExpr = lineContent.substring(i + 2, nextDisp);
          segments.push(
            <span key={`disp-${lineIndex}-${currentKey++}`} className="my-2 block text-center py-2 px-4 rounded-xl bg-slate-50 border border-slate-200">
              {renderMath(mathExpr, true)}
            </span>
          );
          i = nextDisp + 2;
          continue;
        }
      }

      // 3. Single dollar for inline math ($math$)
      if (lineContent.startsWith('$', i)) {
        const nextMath = lineContent.indexOf('$', i + 1);
        if (nextMath !== -1) {
          const mathExpr = lineContent.substring(i + 1, nextMath);
          segments.push(
            <span key={`math-${lineIndex}-${currentKey++}`} className="mx-1 inline-block select-all font-sans">
              {renderMath(mathExpr, false)}
            </span>
          );
          i = nextMath + 1;
          continue;
        }
      }

      // Read plain text until next ** or $
      let nextSpecial = i;
      while (nextSpecial < lineContent.length) {
        if (lineContent.startsWith('**', nextSpecial) || lineContent.startsWith('$', nextSpecial)) {
          break;
        }
        nextSpecial++;
      }

      if (nextSpecial > i) {
        const plainText = lineContent.substring(i, nextSpecial);
        segments.push(
          <span key={`text-${lineIndex}-${currentKey++}`}>
            {cleanRawLatexInPlain(plainText)}
          </span>
        );
        i = nextSpecial;
      } else {
        segments.push(<span key={`char-err-${lineIndex}-${currentKey++}`}>{lineContent[i]}</span>);
        i++;
      }
    }

    return segments;
  };

  const flushList = (index: number) => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={`list-${index}`} className="list-disc pl-5 my-3 space-y-1.5 text-[#000000] text-sm leading-relaxed">
          {listItems.map((item, idx) => (
            <li key={`li-${index}-${idx}`}>
              {parseInlineMarkdown(item, index + 1000 + idx)}
            </li>
          ))}
        </ul>
      );
      listItems = [];
      inList = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      flushList(i);
      continue;
    }

    // Centered or multiline equation block: $$ equations $$
    if (trimmed.startsWith('$$') || (trimmed.startsWith('$') && trimmed.endsWith('$') && trimmed.length > 4 && trimmed.indexOf('$', 1) === trimmed.length - 1)) {
      flushList(i);
      // Strip dollars
      const cleanEq = trimmed.replace(/\$\$/g, '').replace(/^\$/, '').replace(/\$$/, '').trim();
      elements.push(
        <div key={`eq-block-${i}`} className="my-3.5 p-4 rounded-xl bg-slate-50 border border-slate-200 text-center flex flex-col items-center justify-center relative overflow-hidden">
          <div className="absolute top-1 left-3 text-[7.5px] font-mono text-slate-400 select-none tracking-widest uppercase">EQUAÇÃO FÍSICA NO SI</div>
          <div className="text-sm md:text-base text-[#000000] py-1 font-sans">
            {renderMath(cleanEq, true)}
          </div>
        </div>
      );
      continue;
    }

    // Title representation: ### Title or ## Title
    if (trimmed.startsWith('###')) {
      flushList(i);
      elements.push(
        <h4 key={`h3-${i}`} className="text-sm font-semibold uppercase tracking-wider text-[#0F1B2D] mt-4 mb-2 font-mono flex items-center gap-2 border-b border-slate-200 pb-1">
          <span className="w-1.5 h-3 bg-emerald-500 rounded" />
          {parseInlineMarkdown(trimmed.replace(/^###\s*/, ''), i)}
        </h4>
      );
      continue;
    }

    if (trimmed.startsWith('##') || trimmed.startsWith('#')) {
      flushList(i);
      const cleanTitle = trimmed.replace(/^#+\s*/, '');
      elements.push(
        <h3 key={`h2-${i}`} className="text-base font-bold text-[#0F1B2D] mt-5 mb-3 font-sans tracking-tight border-b border-slate-200 pb-1.5 flex items-center justify-between">
          <span>{parseInlineMarkdown(cleanTitle, i)}</span>
        </h3>
      );
      continue;
    }

    // Check if bullet point list item
    if (trimmed.startsWith('-') || trimmed.startsWith('*') || (trimmed.match(/^\d+\./))) {
      inList = true;
      const cleanItem = trimmed.replace(/^-\s*/, '').replace(/^\*\s*/, '').replace(/^\d+\.\s*/, '');
      listItems.push(cleanItem);
    } else {
      flushList(i);
      // Standard regular paragraph
      elements.push(
        <p key={`p-${i}`} className="text-sm text-[#000000] leading-relaxed my-2 text-justify">
          {parseInlineMarkdown(trimmed, i)}
        </p>
      );
    }
  }

  // Flush any lingering lists
  flushList(lines.length);

  return elements;
}
