import React, { useState } from 'react';
import { RegexRule } from '../types';
import { Sparkles, Plus, Loader2, ArrowRight, CornerDownRight, Check, HelpCircle, RefreshCw } from 'lucide-react';
import { getDefaultRuleName } from '../utils/cleaner';

interface AIRegexGeneratorProps {
  onAddRule: (rule: RegexRule) => void;
  sampleText?: string;
  existingRules?: RegexRule[];
}

interface GeneratedRegex {
  name: string;
  pattern: string;
  replacement: string;
  global: boolean;
  caseInsensitive: boolean;
  multiline: boolean;
  dotAll: boolean;
  explanation: string;
}

export default function AIRegexGenerator({ onAddRule, sampleText, existingRules = [] }: AIRegexGeneratorProps) {
  const [description, setDescription] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<GeneratedRegex | null>(null);
  const [isApplied, setIsApplied] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;

    setIsLoading(true);
    setError(null);
    setGenerated(null);
    setIsApplied(false);

    try {
      const response = await fetch('/api/ai/generate-regex', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt: description,
          sampleText: sampleText,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      setGenerated(data);
    } catch (err: any) {
      console.error('Error generating regex:', err);
      setError(err.message || 'An unexpected error occurred. Please verify your connection and API key configuration.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleApply = () => {
    if (!generated) return;

    const newRuleId = typeof crypto !== 'undefined' && crypto.randomUUID 
      ? crypto.randomUUID() 
      : 'rule_' + Math.random().toString(36).substring(2) + Date.now().toString(36);

    let assignedName = (generated.name || '').trim();
    if (!assignedName || (/^rule\s*1$/i.test(assignedName) && existingRules.length > 0)) {
      assignedName = getDefaultRuleName(existingRules);
    }

    const newRule: RegexRule = {
      id: newRuleId,
      name: assignedName,
      pattern: generated.pattern,
      replacement: generated.replacement,
      flags: {
        global: generated.global,
        caseInsensitive: generated.caseInsensitive,
        multiline: generated.multiline,
        dotAll: generated.dotAll,
      },
      isActive: true,
    };

    onAddRule(newRule);
    setIsApplied(true);
    setTimeout(() => {
      setIsApplied(false);
      setGenerated(null);
      setDescription('');
    }, 2000);
  };

  return (
    <div className="bg-slate-800/45 border border-slate-700/80 rounded-md overflow-hidden flex flex-col p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-700/80 pb-2.5">
        <div className="flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-blue-400" />
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-100">AI Rule Generator</h3>
            <p className="text-[10px] text-slate-400 font-mono mt-0.5">Describe what pattern to match & replace</p>
          </div>
        </div>
      </div>

      {/* Input Form */}
      <form onSubmit={handleGenerate} className="space-y-3">
        <div className="relative">
          <textarea
            disabled
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={"This feature will be available once it's ready.\n - Mr. T-Wrecks, Scrubadub Creator"}
            rows={2}
            className="w-full px-3 py-2 text-xs text-slate-200 bg-slate-950 border border-slate-800 cursor-not-allowed rounded outline-none placeholder:text-slate-500 focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/50 resize-none font-sans"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 border border-blue-500/40 text-white rounded text-xs font-bold hover:bg-blue-500 cursor-not-allowed transition-all shadow-xs disabled:opacity-40 disabled:pointer-events-none uppercase tracking-wider"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-100" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-blue-100" />
                <span>Generate Rule</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Error Message */}
      {error && (
        <div className="text-xs text-red-400 font-mono bg-red-950/20 border border-red-900/40 rounded p-3 flex items-start gap-2.5">
          <HelpCircle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
          <div className="space-y-1.5 flex-1">
            <span className="font-bold text-red-300 block">Generation Failed</span>
            <p className="leading-relaxed text-slate-300 font-sans text-xs">{error}</p>
            {error.includes('GEMINI_API_KEY') && (
              <div className="mt-2 pt-2 border-t border-red-900/40 font-sans text-[11px] text-slate-400 space-y-1">
                <span className="font-semibold text-amber-300 block">How to configure on your live deployment:</span>
                <ol className="list-decimal list-inside space-y-0.5 text-slate-300">
                  <li>Open your <strong>Netlify Site Dashboard</strong> (or hosting dashboard).</li>
                  <li>Go to <strong>Site configuration</strong> → <strong>Environment variables</strong>.</li>
                  <li>Add <strong>GEMINI_API_KEY</strong> with your Google Gemini API key.</li>
                  <li>Trigger a <strong>Deploy</strong> for the serverless functions to pick up the key.</li>
                </ol>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Results Box */}
      {generated && (
        <div className="bg-slate-950 border border-slate-800 rounded-md p-3.5 space-y-3 animate-fadeIn">
          {/* Headline */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Proposed Rule</span>
              <span className="text-slate-500 text-xs">/</span>
              <span className="text-xs font-bold text-slate-100 truncate max-w-[180px]">{generated.name}</span>
            </div>
            
            <button
              type="button"
              onClick={handleApply}
              disabled={isApplied}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-bold tracking-wider uppercase transition-all cursor-pointer ${
                isApplied
                  ? 'bg-emerald-600/20 border border-emerald-500/30 text-emerald-300'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              {isApplied ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>Applied</span>
                </>
              ) : (
                <>
                  <Plus className="w-3 h-3" />
                  <span>Apply Rule</span>
                </>
              )}
            </button>
          </div>

          {/* Regex Display */}
          <div className="space-y-2">
            <div className="flex flex-col gap-1.5 bg-slate-900/60 border border-slate-800 rounded p-2 font-mono text-xs">
              <div className="flex items-center gap-1 text-blue-400">
                <span className="text-slate-500 font-bold select-none">/</span>
                <span className="text-slate-100 font-semibold break-all">{generated.pattern}</span>
                <span className="text-slate-500 font-bold select-none">/</span>
                <span className="text-blue-300 font-bold">
                  {[
                    generated.global ? 'g' : '',
                    generated.caseInsensitive ? 'i' : '',
                    generated.multiline ? 'm' : '',
                    generated.dotAll ? 's' : ''
                  ].join('')}
                </span>
              </div>
              
              <div className="flex items-baseline gap-1.5 text-[11px] text-slate-400 pt-1.5 border-t border-slate-800">
                <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider">Subst:</span>
                {generated.replacement ? (
                  <span className="text-emerald-400 font-bold">"{generated.replacement}"</span>
                ) : (
                  <span className="text-slate-500 italic">Strip/delete match</span>
                )}
              </div>
            </div>

            {/* Explanation */}
            <div className="flex items-start gap-2 text-[11px] text-slate-300 leading-relaxed bg-slate-900/70 p-2 rounded">
              <CornerDownRight className="w-3 h-3 text-blue-400 shrink-0 mt-0.5" />
              <p>{generated.explanation}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
