import React, { useMemo, useRef, useEffect } from 'react';
import { RegexRule, CleanResult, HIGHLIGHT_COLORS, getStableRuleColor, RuleColor } from '../types';

interface HighlightedTextareaProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  rules: RegexRule[];
  ruleStats?: CleanResult['ruleStats'];
}

interface MatchRange {
  start: number;
  end: number;
  ruleIds: string[];
}

export default function HighlightedTextarea({ value, onChange, placeholder, rules, ruleStats }: HighlightedTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);

  // Synchronize scroll of backdrop with the textarea
  const handleScroll = () => {
    if (textareaRef.current && backdropRef.current) {
      backdropRef.current.scrollTop = textareaRef.current.scrollTop;
      backdropRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  };

  // Support up to 200,000 characters for rich visual highlight previewing
  const isTooLarge = value.length > 200000;

  // Segment calculation for highlights
  const highlightedSegments = useMemo(() => {
    if (isTooLarge || !value) {
      return [{ isMatch: false, text: value || '', ruleIds: [] }];
    }

    const ranges: MatchRange[] = [];

    // Gather matches from all active rules
    for (const rule of rules) {
      if (!rule.isActive || !rule.pattern) continue;

      let flags = '';
      if (rule.flags?.global !== false) flags += 'g';
      if (rule.flags?.caseInsensitive) flags += 'i';
      if (rule.flags?.multiline) flags += 'm';
      if (rule.flags?.dotAll) flags += 's';

      try {
        const rx = new RegExp(rule.pattern, flags);
        
        if (rx.global) {
          let match: RegExpExecArray | null;
          let iterations = 0;
          const maxIterations = 10000; // Safety guard against catastrophic infinite loops

          while ((match = rx.exec(value)) !== null && iterations < maxIterations) {
            iterations++;
            const start = match.index;
            const matchLen = match[0].length;
            const end = start + matchLen;

            if (matchLen > 0) {
              ranges.push({
                start,
                end,
                ruleIds: [rule.id],
              });
            }

            // If zero-width match, advance lastIndex manually to avoid infinite loop
            if (matchLen === 0) {
              rx.lastIndex = Math.max(match.index + 1, rx.lastIndex + 1);
            }

            if (rx.lastIndex > value.length) break;
          }
        } else {
          const match = rx.exec(value);
          if (match && match[0].length > 0) {
            ranges.push({
              start: match.index,
              end: match.index + match[0].length,
              ruleIds: [rule.id],
            });
          }
        }
      } catch {
        // Ignore invalid regexes during typing
      }
    }

    if (ranges.length === 0) {
      return [{ isMatch: false, text: value, ruleIds: [] }];
    }

    // Sort ranges by start position, then by length descending
    ranges.sort((a, b) => {
      if (a.start !== b.start) return a.start - b.start;
      return (b.end - b.start) - (a.end - a.start);
    });

    // Merge overlapping ranges
    const mergedRanges: MatchRange[] = [];
    let current = { ...ranges[0], ruleIds: [...ranges[0].ruleIds] };

    for (let i = 1; i < ranges.length; i++) {
      const next = ranges[i];
      if (next.start < current.end) {
        if (next.end > current.end) {
          current.end = next.end;
        }
        for (const id of next.ruleIds) {
          if (!current.ruleIds.includes(id)) {
            current.ruleIds.push(id);
          }
        }
      } else {
        mergedRanges.push(current);
        current = { ...next, ruleIds: [...next.ruleIds] };
      }
    }
    mergedRanges.push(current);

    // Build slice segments for seamless backdrop rendering
    const segments: { isMatch: boolean; text: string; ruleIds: string[]; start?: number; end?: number }[] = [];
    let lastPos = 0;

    for (const range of mergedRanges) {
      const segStart = Math.max(lastPos, range.start);
      const segEnd = Math.max(segStart, range.end);

      if (segStart > lastPos) {
        segments.push({
          isMatch: false,
          text: value.slice(lastPos, segStart),
          ruleIds: [],
        });
      }

      if (segEnd > segStart) {
        segments.push({
          isMatch: true,
          text: value.slice(segStart, segEnd),
          ruleIds: range.ruleIds,
          start: segStart,
          end: segEnd,
        });
      }

      lastPos = segEnd;
    }

    if (lastPos < value.length) {
      segments.push({
        isMatch: false,
        text: value.slice(lastPos),
        ruleIds: [],
      });
    }

    return segments;
  }, [value, rules, isTooLarge]);

  // Keep scroll in sync if value updates externally
  useEffect(() => {
    handleScroll();
  }, [value]);

  const activeMatchesCount = useMemo(() => {
    return highlightedSegments.filter(s => s.isMatch).length;
  }, [highlightedSegments]);

  // Track last visited match index per rule for cycling through matches
  const lastMatchIndices = useRef<Record<string, number>>({});

  const handleJumpToRuleMatch = (rule: RegexRule) => {
    if (!rule.isActive || !rule.pattern || !textareaRef.current) return;

    let flags = 'g';
    if (rule.flags?.caseInsensitive) flags += 'i';
    if (rule.flags?.multiline) flags += 'm';
    if (rule.flags?.dotAll) flags += 's';

    try {
      const rx = new RegExp(rule.pattern, flags);
      const matches = Array.from(value.matchAll(rx)).filter(m => m.index !== undefined && m[0].length > 0);
      if (matches.length === 0) return;

      const currentIndex = lastMatchIndices.current[rule.id] || 0;
      const targetMatch = matches[currentIndex % matches.length];
      lastMatchIndices.current[rule.id] = (currentIndex + 1) % matches.length;

      const start = targetMatch.index!;
      const end = start + targetMatch[0].length;

      // 1. Smoothly scroll the browser page if the Source Input box is out of view
      textareaRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });

      // 2. Determine exact vertical pixel offset inside backdrop taking wrapped lines into account
      let targetScrollTop = 0;
      let markEl = backdropRef.current?.querySelector(`[data-match-start="${start}"]`) as HTMLElement | null;
      if (!markEl && backdropRef.current) {
        const allMarks = Array.from(backdropRef.current.querySelectorAll('mark[data-match-start]')) as HTMLElement[];
        for (const m of allMarks) {
          const mStart = parseInt(m.getAttribute('data-match-start') || '-1', 10);
          const mEnd = parseInt(m.getAttribute('data-match-end') || '-1', 10);
          if (mStart <= start && mEnd >= start) {
            markEl = m;
            break;
          }
        }
      }

      const containerHeight = textareaRef.current.clientHeight || 250;

      if (markEl) {
        targetScrollTop = Math.max(0, markEl.offsetTop - containerHeight / 2 + 10);
      } else {
        const textBefore = value.slice(0, start);
        const lineNumber = textBefore.split('\n').length - 1;
        const lineHeight = 20;
        const padding = 12;
        targetScrollTop = Math.max(0, padding + lineNumber * lineHeight - containerHeight / 2 + lineHeight);
      }

      // 3. Focus and set selection range without browser auto-scrolling unpredictably
      textareaRef.current.focus({ preventScroll: true });
      textareaRef.current.setSelectionRange(start, end);

      // 4. Smoothly scroll both textarea and backdrop to target vertical offset
      textareaRef.current.scrollTo({
        top: targetScrollTop,
        behavior: 'smooth',
      });
      if (backdropRef.current) {
        backdropRef.current.scrollTo({
          top: targetScrollTop,
          behavior: 'smooth',
        });
      }
    } catch {
      // Ignore invalid regex
    }
  };

  const getRuleMatchCount = (rule: RegexRule) => {
    // Prefer stats from execution pipeline if available
    const stat = ruleStats?.find(s => s.ruleId === rule.id);
    if (stat && stat.matchesRemoved !== undefined) {
      return stat.matchesRemoved;
    }

    if (!rule.isActive || !rule.pattern) return 0;
    let flags = 'g';
    if (rule.flags?.caseInsensitive) flags += 'i';
    if (rule.flags?.multiline) flags += 'm';
    if (rule.flags?.dotAll) flags += 's';
    try {
      const rx = new RegExp(rule.pattern, flags);
      const matches = Array.from(value.matchAll(rx)).filter(m => m.index !== undefined && m[0].length > 0);
      return matches.length;
    } catch {
      return 0;
    }
  };

  // Find all active rules that have matches (either in raw text or via pipeline stats)
  const rulesWithMatches = useMemo(() => {
    return rules.filter(r => {
      if (!r.isActive || !r.pattern) return false;
      const count = getRuleMatchCount(r);
      if (count > 0) return true;
      return highlightedSegments.some(seg => seg.isMatch && seg.ruleIds?.includes(r.id));
    });
  }, [rules, highlightedSegments, ruleStats, value]);

  return (
    <div className="flex flex-col space-y-1.5">
      {/* Self-contained styling to guarantee pixel-perfect text layout alignment across all browsers */}
      <style>{`
        .sync-text-styles {
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace !important;
          font-size: 12px !important;
          line-height: 20px !important; /* Explicit line height */
          padding: 12px !important;
          margin: 0 !important;
          border: 0 !important;
          outline: none !important;
          box-shadow: none !important;
          box-sizing: border-box !important;
          white-space: pre-wrap !important;
          word-break: break-all !important;
          overflow-wrap: break-word !important;
          overflow-y: scroll !important;
          overflow-x: hidden !important;
        }

        /* Custom scrollbar for textarea */
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px !important;
          height: 8px !important;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(2, 6, 23, 0.8) !important;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(59, 130, 246, 0.4) !important;
          border-radius: 4px !important;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(96, 165, 250, 0.7) !important;
        }
        .custom-scrollbar {
          scrollbar-color: rgba(59, 130, 246, 0.4) rgba(2, 6, 23, 0.8) !important;
          scrollbar-width: thin !important;
        }

        /* Fully transparent scrollbar for backdrop div, preserving exact same spacing */
        .hide-backdrop-scrollbar::-webkit-scrollbar {
          width: 8px !important;
          height: 8px !important;
        }
        .hide-backdrop-scrollbar::-webkit-scrollbar-track {
          background: transparent !important;
        }
        .hide-backdrop-scrollbar::-webkit-scrollbar-thumb {
          background: transparent !important;
        }
        .hide-backdrop-scrollbar {
          scrollbar-color: transparent transparent !important;
          scrollbar-width: thin !important;
        }

        .sync-text-styles mark {
          color: transparent !important;
          border-radius: 2px !important;
          padding: 0 !important;
          margin: 0 !important;
        }

        .sync-text-styles textarea {
          background: transparent !important;
        }

        .sync-text-styles span {
          background: transparent !important;
          color: transparent !important;
          padding: 0 !important;
          margin: 0 !important;
        }
      `}</style>
 
      {/* Overlay Editor Container */}
      <div className="relative w-full h-64 sm:h-80 bg-slate-950 rounded border border-slate-800 overflow-hidden">
        {/* Backdrop Div (highlights are rendered here) */}
        <div
          ref={backdropRef}
          className="sync-text-styles hide-backdrop-scrollbar absolute inset-0 overflow-auto text-transparent pointer-events-none select-none"
        >
          {highlightedSegments.map((seg, idx) => {
            if (seg.isMatch) {
              const firstRuleId = seg.ruleIds?.[0];
              const ruleColor = firstRuleId ? getStableRuleColor(firstRuleId, rules) : null;
              const bgStyle = ruleColor ? ruleColor.bg : 'rgba(245, 158, 11, 0.28)';
              const borderStyle = ruleColor ? ruleColor.border : 'rgba(245, 158, 11, 0.65)';
              return (
                <mark 
                  key={idx} 
                  data-match-start={seg.start} 
                  data-match-end={seg.end}
                  style={{
                    backgroundColor: bgStyle,
                    borderBottom: `2px solid ${borderStyle}`,
                    boxShadow: `0 0 6px ${bgStyle}`,
                  }}
                >
                  {seg.text}
                </mark>
              );
            }
            return <span key={idx}>{seg.text}</span>;
          })}
          {/* Ensure last line scroll handles trailing newline correctly */}
          {value.endsWith('\n') && <span> </span>}
        </div>
 
        {/* Textarea (handles typing, editing, standard cursors) */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          placeholder={placeholder}
          style={{ background: 'transparent' }}
          className="sync-text-styles custom-scrollbar absolute inset-0 overflow-auto text-slate-200 placeholder:text-slate-600 caret-blue-400 focus:ring-0 focus:outline-hidden resize-none"
          spellCheck={false}
        />
      </div>

      {isTooLarge && (
        <div className="text-[10px] font-mono text-amber-400/90 bg-amber-950/20 border border-amber-900/40 rounded px-2.5 py-1">
          Text exceeds 200,000 characters. Live highlight rendering is paused for performance, but all scrubbing rules are active and running.
        </div>
      )}
 
      {/* Mini status helper */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[9px] font-mono font-bold text-slate-400 uppercase tracking-wider px-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-slate-300">
            Matched Regions ({activeMatchesCount > 0 ? activeMatchesCount : rulesWithMatches.reduce((acc, r) => acc + getRuleMatchCount(r), 0)}):
          </span>
          {rulesWithMatches.length > 0 ? (
            <div className="flex items-center gap-2 flex-wrap">
              {rulesWithMatches.map((r) => {
                const color = getStableRuleColor(r.id, rules);
                const count = getRuleMatchCount(r);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleJumpToRuleMatch(r)}
                    className={`flex items-center gap-1.5 active:scale-95 px-2 py-0.5 rounded border transition-all cursor-pointer group/badge shadow-xs ${
                      color.neonButtonClass || 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 border-rose-500/60 hover:border-rose-400/80'
                    }`}
                    title={`Click to jump to match in Source Text (${count} match${count !== 1 ? 'es' : ''})`}
                  >
                    <span className="text-[9px] font-mono font-bold truncate max-w-[110px]">{r.name || 'Rule'}</span>
                    <span className="text-[8px] font-mono opacity-80 group-hover/badge:opacity-100">({count})</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-slate-500 font-medium">None</span>
          )}
        </div>
        <div className="text-slate-500">
        </div>
      </div>
    </div>
  );
}

