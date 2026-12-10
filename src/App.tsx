import React, { useState, useEffect, useMemo } from 'react';
import { RegexRule, RegexPreset, CleanResult } from './types';
import { DEFAULT_PRESETS } from './presets';
import logo from './Logo.png';
import { cleanText } from './utils/cleaner';
import PatternManager from './components/PatternManager';
import AIRegexGenerator from './components/AIRegexGenerator';
import HighlightedTextarea from './components/HighlightedTextarea';
import UserAuth from './components/UserAuth';
import CookieBanner, { openCookiePreferencesModal } from './components/CookieBanner';
import { useFirebaseTemplates, UserTemplate } from './lib/useFirebaseTemplates';
import { User } from 'firebase/auth';
import { 
  FileText, 
  Check, 
  Trash2, 
  Sparkles, 
  Clock, 
  SlidersHorizontal, 
  RefreshCw, 
  Scissors, 
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  Info,
  AlertCircle,
  Loader2,
  X,
  Bookmark,
  LogIn,
  UserPlus
} from 'lucide-react';

/** Lucide Broom icon from @lucide/lab */
const Broom = ({ className = 'w-5 h-5', ...props }: React.SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...props}
  >
    <path d="M13.5 10.5 22 2" />
    <path d="M14.734 13.841a2 2 0 0 0-.314-2.42L12.58 9.58a2 2 0 0 0-2.421-.314l-7.657 4.461A1 1 0 0 0 2.3 15.3l6.403 6.403a1 1 0 0 0 1.571-.204z" />
    <path d="m5 18 2-2" />
    <path d="m7.699 10.7 5.602 5.601" />
  </svg>
);

const CopyIcon = ({ className = 'w-3.5 h-3.5', ...props }: React.SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...props}
  >
    <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
  </svg>
);

const DownloadIcon = ({ className = 'w-3.5 h-3.5', ...props }: React.SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    {...props}
  >
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" x2="12" y1="15" y2="3" />
  </svg>
);

export default function App() {
  // --- States ---
  const [inputText, setInputText] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('regex_cleaner_input');
      return saved !== null ? saved : '';
    } catch {
      return '';
    }
  });

  const [rules, setRules] = useState<RegexRule[]>(() => {
    try {
      const saved = localStorage.getItem('regex_cleaner_rules');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (err) {
      console.error('Failed to parse saved rules:', err);
    }
    return [];
  });

  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('regex_cleaner_preset_id');
    } catch {
      return null;
    }
  });

  const [copySuccess, setCopySuccess] = useState<boolean>(false);
  const [inputCopySuccess, setInputCopySuccess] = useState<boolean>(false);

  // --- Firebase States & Templates hook ---
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authTrigger, setAuthTrigger] = useState<{ mode: 'signin' | 'signup'; id: number } | null>(null);
  const { 
    templates, 
    loading: templatesLoading, 
    saveTemplate, 
    deleteTemplate 
  } = useFirebaseTemplates(currentUser);
  
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  // --- Horizontal Carousel Scroll States & Refs ---
  const builtinScrollRef = React.useRef<HTMLDivElement>(null);
  const customScrollRef = React.useRef<HTMLDivElement>(null);
  const [builtinCanScrollLeft, setBuiltinCanScrollLeft] = useState(false);
  const [builtinCanScrollRight, setBuiltinCanScrollRight] = useState(false);
  const [customCanScrollLeft, setCustomCanScrollLeft] = useState(false);
  const [customCanScrollRight, setCustomCanScrollRight] = useState(false);

  const [hoveredItemInfo, setHoveredItemInfo] = useState<{
    name: string;
    description: string;
    rules: RegexRule[];
    rect: DOMRect;
  } | null>(null);

  const checkScrollState = React.useCallback((
    el: HTMLDivElement | null, 
    setLeft: (v: boolean) => void, 
    setRight: (v: boolean) => void
  ) => {
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setLeft(scrollLeft > 3);
    setRight(scrollLeft + clientWidth < scrollWidth - 3);
  }, []);

  const updateAllScrollStates = React.useCallback(() => {
    checkScrollState(builtinScrollRef.current, setBuiltinCanScrollLeft, setBuiltinCanScrollRight);
    checkScrollState(customScrollRef.current, setCustomCanScrollLeft, setCustomCanScrollRight);
  }, [checkScrollState]);

  useEffect(() => {
    // Initial check and on updates
    const timer = setTimeout(updateAllScrollStates, 100);
    window.addEventListener('resize', updateAllScrollStates);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', updateAllScrollStates);
    };
  }, [updateAllScrollStates, templates]);

  const handleScroll = (direction: 'left' | 'right', ref: React.RefObject<HTMLDivElement | null>) => {
    if (ref.current) {
      const scrollAmount = direction === 'left' ? -320 : 320;
      ref.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Save template modal states
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateDesc, setTemplateDesc] = useState('');
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Auth prompt state
  const [isAuthPromptOpen, setIsAuthPromptOpen] = useState(false);

  // Trigger Auth Modal externally from save button
  const [authTriggerKey, setAuthTriggerKey] = useState(0);

  // --- Sync to Local Storage ---
  useEffect(() => {
    try {
      localStorage.setItem('regex_cleaner_input', inputText);
    } catch (err) {
      console.warn('localStorage write failed:', err);
    }
  }, [inputText]);

  useEffect(() => {
    try {
      localStorage.setItem('regex_cleaner_rules', JSON.stringify(rules));
    } catch (err) {
      console.warn('localStorage write failed:', err);
    }
  }, [rules]);

  useEffect(() => {
    try {
      if (selectedPresetId) {
        localStorage.setItem('regex_cleaner_preset_id', selectedPresetId);
      } else {
        localStorage.removeItem('regex_cleaner_preset_id');
      }
    } catch (err) {
      console.warn('localStorage access failed:', err);
    }
  }, [selectedPresetId]);

  // --- Compute Cleaning ---
  const cleanResult = useMemo<CleanResult>(() => {
    return cleanText(inputText, rules);
  }, [inputText, rules]);

  // --- Actions ---
  const loadPreset = (preset: RegexPreset) => {
    if (selectedPresetId === preset.id) {
      setRules([]);
      setInputText('');
      setSelectedPresetId(null);
    } else {
      setRules(preset.rules);
      setInputText(preset.sampleText);
      setSelectedPresetId(preset.id);
      setSelectedTemplateId(null);
    }
  };

  const loadTemplate = (template: UserTemplate) => {
    if (selectedTemplateId === template.id) {
      setRules([]);
      setInputText('');
      setSelectedTemplateId(null);
    } else {
      setRules(template.rules);
      setInputText(template.sampleText);
      setSelectedTemplateId(template.id);
      setSelectedPresetId(null);
    }
  };

  const handleCustomRuleChange = (newRules: RegexRule[]) => {
    setRules(newRules);
    // If rules are customized, deselect current preset highlight
    setSelectedPresetId(null);
    setSelectedTemplateId(null);
  };

  const handleSaveTemplateClick = () => {
    if (!currentUser) {
      setIsAuthPromptOpen(true);
      return;
    }
    setTemplateName('');
    setTemplateDesc('');
    setSaveError(null);
    setIsSaveModalOpen(true);
  };

  const handleSaveTemplateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateName.trim()) {
      setSaveError('Please enter a rule set name.');
      return;
    }

    setSaveLoading(true);
    setSaveError(null);

    try {
      const savedId = await saveTemplate(
        templateName.trim(),
        templateDesc.trim(),
        rules,
        inputText
      );
      if (savedId) {
        setSelectedPresetId(savedId);
      }
      setIsSaveModalOpen(false);
    } catch (err: any) {
      setSaveError(err.message || 'Failed to save rule set.');
    } finally {
      setSaveLoading(false);
    }
  };


  const copyToClipboard = async (text: string, isInput: boolean) => {
    try {
      await navigator.clipboard.writeText(text);
      if (isInput) {
        setInputCopySuccess(true);
        setTimeout(() => setInputCopySuccess(false), 1500);
      } else {
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 1500);
      }
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  const downloadTextFile = () => {
    try {
      const element = document.createElement('a');
      const file = new Blob([cleanResult.cleanedText], { type: 'text/plain;charset=utf-8' });
      element.href = URL.createObjectURL(file);
      element.download = 'cleaned_text.txt';
      document.body.appendChild(element);
      element.click();
      document.body.removeChild(element);
    } catch (err) {
      console.error('Failed to download file:', err);
    }
  };

  const clearInput = () => {
    setInputText('');
  };

  // Calculate percentage reduction
  const reductionPercentage = useMemo(() => {
    if (cleanResult.originalCharCount === 0) return 0;
    const reduced = cleanResult.originalCharCount - cleanResult.cleanedCharCount;
    return Math.max(0, Math.round((reduced / cleanResult.originalCharCount) * 100));
  }, [cleanResult]);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-300 flex flex-col font-sans antialiased selection:bg-blue-600/40 selection:text-white">
      {/* Top Navigation Bar */}
      <header className="min-h-16 h-16 sm:h-20 border-b border-slate-800 flex items-center justify-between py-2 px-3 sm:px-6 bg-slate-950/75 relative z-30 shadow-xs">
        <div className="flex items-center gap-2.5">
          <img 
            src={logo} 
            alt="Scrubadub Logo" 
            className="w-28 sm:w-36 md:w-42 h-10 sm:h-14 md:h-16 object-contain" 
            referrerPolicy="no-referrer"
          />
        </div>
        
        <div className="flex items-center gap-2 sm:gap-3 text-[11px] font-medium text-slate-400 shrink-0">
          <UserAuth 
            onUserChange={setCurrentUser} 
            openAuthTrigger={authTrigger}
            onCloseAuthTrigger={() => setAuthTrigger(null)}
          />
             
          <div className="hidden sm:block h-7 w-px bg-slate-700/70"></div>

          <div className="hidden sm:flex flex-col items-start gap-1">
            <a 
              href="https://github.com/MrTWrecks0208/Scrubadub/blob/73664173c78ab836d42c56b11f87f7071707da44/README.md" 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors shrink-0"
            >
              <span>Documentation</span>
              <ExternalLink className="w-3 h-3 text-slate-500" />
            </a>
            <a 
              href="https://regex101.com/" 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors shrink-0"
            >
              <span>Regex101</span>
              <ExternalLink className="w-3 h-3 text-slate-500" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Body Grid */}
      <main className="flex-1 max-w-[1450px] w-full mx-auto px-2 sm:px-4 pt-3 pb-1 sm:pb-1.5 space-y-3">
        
        {/* Presets Bento Strip */}
        <section className="bg-slate-800/45 border border-slate-700/80 rounded-lg p-2 px-3">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-blue-400" />
              <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-300">Rule Sets</h2>
            </div>
          </div>

          <div className="space-y-2">
            {/* Built-in Rule Sets */}
            <div>
              <div className="flex items-center justify-between mb-1 font-mono">
                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Built-in</div>
                {(builtinCanScrollLeft || builtinCanScrollRight) && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleScroll('left', builtinScrollRef)}
                      disabled={!builtinCanScrollLeft}
                      className={`p-0.5 rounded border transition-colors ${
                        builtinCanScrollLeft
                          ? 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white cursor-pointer'
                          : 'border-slate-800/50 bg-slate-900/60 text-slate-600 cursor-not-allowed opacity-40'
                      }`}
                      title="Scroll left"
                    >
                      <ChevronLeft className="w-2.5 h-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScroll('right', builtinScrollRef)}
                      disabled={!builtinCanScrollRight}
                      className={`p-0.5 rounded border transition-colors ${
                        builtinCanScrollRight
                          ? 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white cursor-pointer'
                          : 'border-slate-800/50 bg-slate-900/60 text-slate-600 cursor-not-allowed opacity-40'
                      }`}
                      title="Scroll right"
                    >
                      <ChevronRight className="w-2.5 h-2.5" />
                    </button>
                  </div>
                )}
              </div>

              <div 
                ref={builtinScrollRef}
                onScroll={() => checkScrollState(builtinScrollRef.current, setBuiltinCanScrollLeft, setBuiltinCanScrollRight)}
                className="flex gap-1.5 overflow-x-auto scrollbar-none scroll-smooth py-0.5"
              >
                {DEFAULT_PRESETS.map((preset) => {
                  const isSelected = selectedPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => loadPreset(preset)}
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setHoveredItemInfo({
                          name: preset.name,
                          description: preset.description,
                          rules: preset.rules,
                          rect
                        });
                      }}
                      onMouseLeave={() => setHoveredItemInfo(null)}
                      className={`flex flex-col justify-between text-left p-1.5 px-2.5 rounded border transition-all duration-150 group relative cursor-pointer min-w-[150px] max-w-[190px] flex-1 flex-shrink-0 ${
                        isSelected
                          ? 'border-blue-400 bg-blue-600/25 text-white shadow-xs'
                          : 'border-slate-700/80 bg-slate-900/60 text-slate-300 hover:border-slate-600 hover:bg-slate-800/85'
                      }`}
                    >
                      <h3 className={`text-[11px] font-semibold truncate w-full ${isSelected ? 'text-white' : 'text-slate-200 group-hover:text-white'}`}>
                        {preset.name}
                      </h3>
                      <div className="mt-1 flex items-center justify-between w-full text-[9px] font-mono">
                        <span className={`px-1 rounded-xs uppercase tracking-wider text-[8.5px] ${
                          isSelected ? 'bg-blue-600/40 text-blue-200' : 'bg-slate-950/75 text-slate-400'
                        }`}>
                          {preset.rules.length} rule{preset.rules.length !== 1 && 's'}
                        </span>
                        <span className={`flex items-center gap-0.5 text-[8.5px] ${
                          isSelected ? 'text-blue-300 font-semibold' : 'text-slate-400 group-hover:text-slate-200 transition-colors'
                        }`}>
                          {isSelected ? 'Active' : 'Load'} <ChevronRight className="w-2.5 h-2.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Rule Sets */}
            <div className="pt-1.5 border-t border-slate-700/80">
              <div className="flex items-center justify-between mb-1 font-mono">
                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <span>Custom</span>
                  {templatesLoading && <Loader2 className="w-2.5 h-2.5 animate-spin text-blue-400" />}
                  {templates.length > 0 && <span className="text-slate-500 font-normal">({templates.length})</span>}
                </div>
                {templates.length > 0 && (customCanScrollLeft || customCanScrollRight) && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleScroll('left', customScrollRef)}
                      disabled={!customCanScrollLeft}
                      className={`p-0.5 rounded border transition-colors ${
                        customCanScrollLeft
                          ? 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white cursor-pointer'
                          : 'border-slate-800/50 bg-slate-900/60 text-slate-600 cursor-not-allowed opacity-40'
                      }`}
                      title="Scroll left"
                    >
                      <ChevronLeft className="w-2.5 h-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScroll('right', customScrollRef)}
                      disabled={!customCanScrollRight}
                      className={`p-0.5 rounded border transition-colors ${
                        customCanScrollRight
                          ? 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white cursor-pointer'
                          : 'border-slate-800/50 bg-slate-900/60 text-slate-600 cursor-not-allowed opacity-40'
                      }`}
                      title="Scroll right"
                    >
                      <ChevronRight className="w-2.5 h-2.5" />
                    </button>
                  </div>
                )}
              </div>
              
              {templates.length === 0 ? (
                templatesLoading ? (
                  <div className="p-2.5 rounded-lg border border-dashed border-slate-700 bg-slate-900/45 flex items-center justify-center gap-2 text-slate-300 text-xs font-mono">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                    <span>Loading saved rule sets...</span>
                  </div>
                ) : currentUser ? (
                  <div className="p-2.5 px-3.5 rounded-lg border border-dashed border-slate-700 bg-slate-900/45">
                    <p className="text-[11px] text-slate-300 leading-relaxed font-normal">
                      No custom rule sets found. To create custom rule sets, create rules below and click <strong className="text-white font-semibold">"Save Rule Set"</strong> when finished.
                    </p>
                  </div>
                ) : (
                  <div className="p-2.5 px-3.5 rounded-lg border border-slate-700/80 bg-gradient-to-r from-slate-950/90 via-slate-900/70 to-slate-950/90 space-y-2">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                      <div className="space-y-1">
                        <p className="text-[11px] text-slate-300 leading-snug font-normal">
                          No custom rule sets found. To create custom rule sets, create rules below and click <strong className="text-white font-semibold">"Save Rule Set"</strong> when finished.
                        </p>
                        <div className="flex items-center gap-1.5 text-[10.5px] text-amber-300/95 bg-amber-950/30 border border-amber-900/40 px-2 py-0.5 rounded-md w-fit">
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 text-amber-400" />
                          <span>
                            <strong className="text-amber-200 uppercase tracking-wider text-[9px] font-bold">Note:</strong> An account is required to save custom rule sets.
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0 self-end md:self-center">
                        <button
                          type="button"
                          onClick={() => setAuthTrigger({ mode: 'signin', id: Date.now() })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-500 border border-blue-500/40 active:scale-95 text-white rounded text-[10px] font-bold uppercase tracking-wider transition-all shadow-xs cursor-pointer"
                        >
                          <LogIn className="w-3 h-3" />
                          <span>Sign In</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuthTrigger({ mode: 'signup', id: Date.now() })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-100 hover:text-white border border-slate-600 rounded text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Create Account</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )
              ) : (
                <div 
                  ref={customScrollRef}
                  onScroll={() => checkScrollState(customScrollRef.current, setCustomCanScrollLeft, setCustomCanScrollRight)}
                  className="flex gap-1.5 overflow-x-auto scrollbar-none scroll-smooth py-0.5"
                >
                  {templates.map((template) => {
                    const isSelected = selectedTemplateId === template.id;
                    return (
                      <div
                        key={template.id}
                        onMouseEnter={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setHoveredItemInfo({
                            name: template.name,
                            description: template.description || 'No description provided.',
                            rules: template.rules,
                            rect
                          });
                        }}
                        onMouseLeave={() => setHoveredItemInfo(null)}
                        className={`flex flex-col justify-between text-left p-1.5 px-2.5 rounded border transition-all duration-150 group relative cursor-pointer min-w-[150px] max-w-[190px] flex-1 flex-shrink-0 ${
                          isSelected
                            ? 'border-blue-400 bg-blue-600/25 text-white shadow-xs'
                            : 'border-slate-700/80 bg-slate-900/60 text-slate-300 hover:border-slate-600 hover:bg-slate-800/85'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => loadTemplate(template)}
                          className="flex-1 w-full flex flex-col items-start text-left cursor-pointer"
                        >
                          <h3 className={`text-[11px] font-semibold truncate pr-5 w-full ${isSelected ? 'text-white' : 'text-slate-200 group-hover:text-white'}`}>
                            {template.name}
                          </h3>
                          <div className="mt-1 flex items-center justify-between w-full text-[9px] font-mono">
                            <span className={`px-1 rounded-xs uppercase tracking-wider text-[8.5px] ${
                              isSelected ? 'bg-blue-600/40 text-blue-200' : 'bg-slate-950/75 text-slate-400'
                            }`}>
                              {template.rules.length} rule{template.rules.length !== 1 && 's'}
                            </span>
                            <span className={`flex items-center gap-0.5 text-[8.5px] ${
                              isSelected ? 'text-blue-300 font-semibold' : 'text-slate-400 group-hover:text-slate-200 transition-colors'
                            }`}>
                              {isSelected ? 'Active' : 'Load'} <ChevronRight className="w-2.5 h-2.5" />
                            </span>
                          </div>
                        </button>
                        
                        {/* Delete Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm(`Are you sure you want to delete rule set "${template.name}"?`)) {
                              deleteTemplate(template.id);
                              if (isSelected) {
                                setSelectedTemplateId(null);
                              }
                            }
                          }}
                          className="absolute top-1.5 right-1.5 p-0.5 rounded hover:bg-rose-950/30 text-slate-400 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          title="Delete Rule Set"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Workspace Panels */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          
          {/* Rules Block (Renders FIRST on mobile, SECOND column on desktop) */}
          <div className="lg:col-span-5 order-1 lg:order-2 space-y-4">
            <AIRegexGenerator 
              onAddRule={(newRule) => {
                setRules([...rules, newRule]);
                setSelectedPresetId(null);
                setSelectedTemplateId(null);
              }} 
              sampleText={inputText}
              existingRules={rules}
            />
            <PatternManager 
              rules={rules} 
              onChange={handleCustomRuleChange} 
              ruleStats={cleanResult.ruleStats} 
              onSaveTemplate={handleSaveTemplateClick}
            />
          </div>

          {/* Editor Panels: Source Input & Scrubbed Output (Renders SECOND on mobile, FIRST column on desktop) */}
          <div className="lg:col-span-7 order-2 lg:order-1 space-y-4">
            
            {/* Input Panel */}
            <div className="bg-slate-800/45 border border-slate-700/80 rounded-lg overflow-hidden flex flex-col">
              <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-700/80 bg-slate-800/75">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-400" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200">Source Input</span>
                </div>
                
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={clearInput}
                    disabled={!inputText}
                    title="Clear input"
                    className="btn-rose-hover group p-1 text-slate-300 hover:text-rose-400 rounded transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                  >
                    <Broom className="w-5 h-5 transition-colors text-slate-300 group-hover:text-rose-400 hover:text-rose-400" />
                  </button>
                </div>
              </div>
              <div className="p-3 bg-slate-950">
                <HighlightedTextarea
                  value={inputText}
                  onChange={setInputText}
                  placeholder="Paste text here..."
                  rules={rules}
                  ruleStats={cleanResult.ruleStats}
                />
                
                {/* Statistics Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 mt-2 pt-2 border-t border-slate-800 text-[10px] font-mono text-slate-400">
                  <div className="flex items-center gap-3">
                    <span>Characters: <strong className="text-slate-200">{inputText.length.toLocaleString()}</strong></span>
                    <span>Words: <strong className="text-slate-200">{cleanResult.originalWordCount.toLocaleString()}</strong></span>
                  </div>
                  <div className="relative group/sample-btn">
                    <button
                      type="button"
                      onClick={() => {
                        const randomPreset = DEFAULT_PRESETS[Math.floor(Math.random() * DEFAULT_PRESETS.length)];
                        setInputText(randomPreset.sampleText);
                        setSelectedPresetId(null);
                      }}
                      className="flex items-center gap-1.5 px-2 py-1 bg-slate-800/90 hover:bg-slate-700 active:scale-95 text-slate-200 hover:text-white border border-slate-600 hover:border-blue-400/70 rounded text-[10px] font-sans font-semibold tracking-wide cursor-pointer transition-all shadow-xs"
                    >
                      <RefreshCw className="w-3 h-3 text-blue-400 group-hover/sample-btn:rotate-180 transition-transform duration-300" />
                      <span>Generate Sample Data</span>
                    </button>

                    <div className="absolute bottom-full right-0 mb-1.5 w-64 p-2.5 bg-slate-950/95 border border-slate-700 text-slate-300 text-[11px] rounded-lg shadow-2xl opacity-0 scale-95 pointer-events-none group-hover/sample-btn:opacity-100 group-hover/sample-btn:scale-100 transition-all duration-150 z-50 normal-case font-sans leading-relaxed backdrop-blur-md">
                      <span className="font-bold text-white block text-[10px] uppercase tracking-wider mb-1">
                        Generate Sample Data
                      </span>
                      Loads realistic data from a random built-in rule set into the source box so you can immediately test your active regex rules without altering your rules.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Output / Resulting Box Card */}
            <div className="bg-slate-800/45 border border-slate-700/80 rounded-lg overflow-hidden">
              
              {/* Header */}
              <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-700/80 bg-slate-800/75">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200">Scrubbed Output</span>
                </div>
                
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => copyToClipboard(cleanResult.cleanedText, false)}
                    disabled={!cleanResult.cleanedText}
                    title="Copy scrubbed output"
                    className="btn-emerald-hover group p-1 text-white hover:text-emerald-400 rounded transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                  >
                    {copySuccess ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-400">
                        <Check className="w-3 h-3" />
                        Copied
                      </span>
                    ) : (
                      <CopyIcon className="w-3.5 h-3.5 transition-colors text-white group-hover:text-emerald-400 hover:text-emerald-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={downloadTextFile}
                    disabled={!cleanResult.cleanedText}
                    title="Download scrubbed output"
                    className="btn-emerald-hover group p-1 text-white hover:text-emerald-400 rounded transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                  >
                    <DownloadIcon className="w-3.5 h-3.5 transition-colors text-white group-hover:text-emerald-400 hover:text-emerald-400" />
                  </button>
                </div>
              </div>

              {/* Output Content */}
              <div className="p-3 bg-slate-950">
                <div className="space-y-3">
                  <textarea
                    value={cleanResult.cleanedText}
                    readOnly
                    placeholder="Scrubbed output will render here..."
                    className="w-full h-64 sm:h-80 font-mono text-xs text-slate-200 bg-transparent border-0 outline-none resize-y placeholder:text-slate-600 select-all"
                    spellCheck={false}
                  />

                  {/* Compact stats bar */}
                  <div className="grid grid-cols-4 gap-2 p-2 bg-slate-900/60 rounded border border-slate-800 text-center">
                    <div>
                      <div className="text-[9px] text-slate-400 uppercase tracking-widest font-bold">
                        Characters
                      </div>
                      <div className="text-sm font-semibold text-rose-500 mt-0.5">
                        {cleanResult.cleanedCharCount.toLocaleString()}
                      </div>
                    </div>
                    
                    <div>
                      <div className="text-[9px] text-slate-400 uppercase tracking-widest font-bold">
                        Words
                      </div>
                      <div className="text-sm font-semibold text-amber-500 mt-0.5">
                        {cleanResult.cleanedWordCount.toLocaleString()}
                      </div>
                    </div>

                    <div>
                      <div className="text-[9px] text-slate-400 uppercase tracking-widest font-bold">
                        Matches Scrubbed
                      </div>
                      <div className="text-sm font-semibold text-cyan-400 mt-0.5">
                        {cleanResult.totalMatchesRemoved.toLocaleString()}
                      </div>
                    </div>

                    <div>
                      <div className="text-[9px] text-slate-400 uppercase tracking-widest font-bold">
                        Reduced By
                      </div>
                      <div className={`text-sm font-semibold mt-0.5 ${reductionPercentage > 0 ? 'text-emerald-500' : 'text-slate-400'}`}>
                        -{reductionPercentage}%
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>

        </div>
      </main>

      {/* Application Footer */}
      <footer className="border-t border-slate-800 bg-slate-950 py-1.5 px-4 sm:px-8 text-sm text-white mt-auto">
        <div className="max-w-[1450px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11.5px]">
          <img 
            src={logo} 
            alt="Scrubadub Logo" 
            className="w-20 sm:w-28 md:w-32 h-7 sm:h-9 md:h-10 object-contain" 
            referrerPolicy="no-referrer"
          />
        
          <div className="flex items-center gap-2 text-white">
            <span>© {new Date().getFullYear()} Scrubadub by Mr. T-Wrecks. All rights reserved.</span>
          </div>

          <div className="flex items-center gap-3.5 text-white flex-wrap justify-center sm:justify-end">
            <a 
              href="https://github.com/MrTWrecks0208/Scrubadub/blob/main/Privacy-Policy.md" 
              target="_blank" 
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-white transition-colors"
            >
              <span>Privacy Policy</span>
              <ExternalLink className="w-3 h-3 text-white" />
            </a>
            <span className="text-white/60">•</span>
            <a 
              href="https://github.com/MrTWrecks0208/Scrubadub/blob/main/ToS.md" 
              target="_blank" 
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-white transition-colors"
            >
              <span>Terms of Service</span>
              <ExternalLink className="w-3 h-3 text-white" />
            </a>
            <span className="text-white/60">•</span>
            <button
              type="button"
              onClick={() => openCookiePreferencesModal('categories')}
              className="hover:underline transition-colors cursor-pointer text-white"
            >
              Cookie Preferences
            </button>
          </div>
        </div>
      </footer>

      {/* Save Rule Set Modal */}
      {isSaveModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-xs">
          <div className="relative w-full max-w-sm bg-slate-900 border border-slate-700/80 rounded-xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/90">
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-blue-400" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-100">
                  Save Custom Rule Set
                </span>
                {currentUser && (
                  <span className="text-[9.5px] font-mono text-emerald-400 bg-emerald-950/50 border border-emerald-900/50 px-1.5 py-0.5 rounded">
                    @{currentUser.displayName || currentUser.email?.split('@')[0] || 'user'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsSaveModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <form onSubmit={handleSaveTemplateSubmit} className="p-5 space-y-4">
              {saveError && (
                <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-900/40 text-[11px] text-rose-400 font-mono flex items-start gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-500 flex-none mt-0.5" />
                  <span className="leading-tight">{saveError}</span>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-[9px] font-bold uppercase tracking-widest text-slate-300 mb-1">
                    Rule Set Name
                  </label>
                  <input
                    type="text"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder="e.g. My PII Scrub rules"
                    required
                    maxLength={40}
                    disabled={saveLoading}
                    className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-md text-xs font-mono text-slate-100 outline-none focus:border-blue-500/70 focus:ring-1 focus:ring-blue-500/40 transition-all placeholder:text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-bold uppercase tracking-widest text-slate-300 mb-1">
                    Description (Optional)
                  </label>
                  <textarea
                    value={templateDesc}
                    onChange={(e) => setTemplateDesc(e.target.value)}
                    placeholder="What does this rule set cleanse?"
                    maxLength={120}
                    rows={2}
                    disabled={saveLoading}
                    className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-md text-xs font-mono text-slate-100 outline-none resize-none focus:border-blue-500/70 focus:ring-1 focus:ring-blue-500/40 transition-all placeholder:text-slate-600"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsSaveModalOpen(false)}
                  disabled={saveLoading}
                  className="flex-1 h-8 flex items-center justify-center bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-md text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveLoading}
                  className="flex-1 h-8 flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 border border-blue-500/40 text-white rounded-md text-xs font-semibold uppercase tracking-wider transition-all shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {saveLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Auth Prompt Modal */}
      {isAuthPromptOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-xs">
          <div className="relative w-full max-w-md bg-slate-900 border border-slate-700/80 rounded-xl shadow-2xl p-6 text-center space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <button
              type="button"
              onClick={() => setIsAuthPromptOpen(false)}
              className="absolute top-3 right-3 p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-md bg-blue-950/80 border border-blue-500/50 flex items-center justify-center mx-auto text-blue-400">
              <Bookmark className="w-6 h-6" />
            </div>
            
            <div className="space-y-1.5 text-center">
              <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">Account Required to Save Rule Sets</h3>
              <p className="text-xs text-slate-300 leading-relaxed max-w-sm mx-auto">
                You must create an account in order to save custom rule sets.
              </p>
            </div>

            <div className="p-3 bg-amber-950/25 border border-amber-900/40 rounded-lg text-left text-[11px] text-amber-300/95 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                <strong className="text-amber-200 uppercase tracking-wider text-[9px] font-bold block mb-0.5"></strong>
                Creating a <strong>free</strong> account allows you to create, store, and organize custom rule sets and access them across all your devices.
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsAuthPromptOpen(false);
                  setAuthTrigger({ mode: 'signin', id: Date.now() });
                }}
                className="flex-1 h-8.5 flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 border border-blue-500/40 text-white rounded-md text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer shadow-xs"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAuthPromptOpen(false);
                  setAuthTrigger({ mode: 'signup', id: Date.now() });
                }}
                className="flex-1 h-8.5 flex items-center justify-center gap-1.5 bg-slate-950 hover:bg-slate-800 text-slate-100 hover:text-white border border-slate-700 rounded-md text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create Account</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Floating Rule Breakdown Tooltip */}
      {hoveredItemInfo && (
        <div 
          className="fixed w-80 bg-slate-950/95 border border-slate-700 rounded-xl p-4 shadow-2xl z-50 backdrop-blur-md pointer-events-none transition-opacity duration-150 ease-out text-left font-sans"
          style={{
            top: `${Math.min(window.innerHeight - 260, hoveredItemInfo.rect.bottom + 8)}px`,
            left: `${Math.max(12, Math.min(window.innerWidth - 332, hoveredItemInfo.rect.left + hoveredItemInfo.rect.width / 2 - 160))}px`
          }}
        >
          <div className="space-y-3 text-left">
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">{hoveredItemInfo.name}</h4>
              <p className="text-[11px] text-slate-300 mt-1 leading-relaxed whitespace-normal font-normal">
                {hoveredItemInfo.description || 'No description provided.'}
              </p>
            </div>
            
            <div className="border-t border-slate-800 pt-2">
              <h5 className="text-[9px] font-mono text-blue-400 uppercase tracking-widest mb-1.5">Rule Breakdown</h5>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {hoveredItemInfo.rules && hoveredItemInfo.rules.map((rule, rIdx) => (
                  <div key={rule.id || rIdx} className="bg-slate-900/85 p-2 rounded border border-slate-800 font-mono text-[10px]">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-md bg-blue-400"></span>
                      {rule.name}
                    </div>
                    <div className="mt-1 text-slate-300 overflow-x-auto whitespace-pre scrollbar-none py-0.5">
                      <span className="text-slate-400">Find:</span> <code className="text-amber-400 bg-amber-950/20 px-1 py-0.5 rounded">{rule.pattern}</code>
                    </div>
                    <div className="mt-0.5 text-slate-300 overflow-x-auto whitespace-pre scrollbar-none py-0.5">
                      <span className="text-slate-400">Replace:</span> <code className="text-emerald-400 bg-emerald-950/20 px-1 py-0.5 rounded">{rule.replacement || '""'}</code>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="text-[9px] text-slate-400 font-mono flex items-center justify-between border-t border-slate-800 pt-1.5">
              <span>Total: {hoveredItemInfo.rules ? hoveredItemInfo.rules.length : 0} patterns</span>
              <span>Click to load ruleset</span>
            </div>
          </div>
        </div>
      )}

      {/* GDPR & CCPA/CPRA Compliant Cookie Consent Banner & Preferences Modal */}
      <CookieBanner />
    </div>
  );
}
