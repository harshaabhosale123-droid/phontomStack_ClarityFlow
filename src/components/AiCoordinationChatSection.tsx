import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import type { ClarityChatPerspective } from '../shared/schemas';
import { Scroll3DChartStage, ScrollReveal } from './ScrollAnimations';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export interface ChatSeedRequest {
  id: number;
  prompt: string;
  perspective: ClarityChatPerspective;
}

const PERSPECTIVE_OPTIONS: {
  id: ClarityChatPerspective;
  label: string;
  helper: string;
}[] = [
  {
    id: 'joint',
    label: 'Joint Alignment',
    helper: 'Balances both Client clarity and Freelancer scope protection.',
  },
  {
    id: 'freelancer',
    label: 'Freelancer Advisor',
    helper: 'Spots ambiguous client language and drafts neutral clarification questions.',
  },
  {
    id: 'client',
    label: 'Client Helper',
    helper: 'Turns rough product ideas into concrete, unambiguous requests.',
  },
];

const QUICK_PROMPTS: {
  label: string;
  perspective: ClarityChatPerspective;
  prompt: string;
}[] = [
  {
    label: 'Audit a vague client brief',
    perspective: 'freelancer',
    prompt:
      'Client wrote: "We need a fast modern website with login, analytics, and maybe Stripe billing asap." What is missing or conditional here?',
  },
  {
    label: 'Handle mid-sprint add-ons',
    perspective: 'joint',
    prompt:
      'Our approved v1 scope covers 5 marketing pages. The client just asked for a customer dashboard and mobile app screens before launch. How should we align?',
  },
  {
    label: 'Rewrite a rough client idea',
    perspective: 'client',
    prompt:
      'I want a booking platform for yoga teachers that feels clean and easy to manage, maybe with calendar sync. Help me clarify what a developer needs to know first.',
  },
];

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const INITIAL_ASSISTANT_MESSAGE: ChatMessage = {
  id: 'welcome-msg',
  role: 'assistant',
  text: 'Paste a raw client note, mid-project scope question, or rough project idea. I will identify missing details, conditional phrasing, and neutral clarification questions—without inventing pricing or timelines.',
  timestamp: 'Ready',
};

export function AiCoordinationChatSection({
  seedRequest,
  onOpenWorkspace,
}: {
  seedRequest?: ChatSeedRequest | null;
  onOpenWorkspace: () => void;
}) {
  const [perspective, setPerspective] = useState<ClarityChatPerspective>('joint');
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_ASSISTANT_MESSAGE]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeModel, setActiveModel] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lastHandledSeedIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, isSending]);

  const sendMessageToGemini = async (
    rawText: string,
    overridePerspective?: ClarityChatPerspective,
  ) => {
    const trimmed = rawText.trim();
    if (trimmed.length < 2 || isSending) return;

    const chosenPerspective = overridePerspective ?? perspective;
    if (overridePerspective) {
      setPerspective(overridePerspective);
    }

    setErrorMessage(null);
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: nowTimeLabel(),
    };

    const conversationHistory = messages
      .filter((m) => m.id !== 'welcome-msg')
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setIsSending(true);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 65_000);

    try {
      const response = await fetch('/api/public/clarity-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          perspective: chosenPerspective,
          history: conversationHistory,
          message: trimmed,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        reply?: string;
        model?: string;
        error?: string;
      };

      if (!response.ok || !payload.reply) {
        throw new Error(
          payload.error || 'Unable to generate an AI coordination response right now.',
        );
      }

      if (payload.model) {
        setActiveModel(payload.model);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: payload.reply!,
          timestamp: nowTimeLabel(),
        },
      ]);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setErrorMessage(
          'AI coordination chat timed out before responding. Please retry with a shorter message.',
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to reach ClarityFlow coordination AI.',
        );
      }
    } finally {
      clearTimeout(timer);
      setIsSending(false);
    }
  };

  useEffect(() => {
    if (
      seedRequest &&
      seedRequest.id !== lastHandledSeedIdRef.current &&
      !isSending
    ) {
      lastHandledSeedIdRef.current = seedRequest.id;
      void sendMessageToGemini(seedRequest.prompt, seedRequest.perspective);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedRequest]);

  const handleReset = () => {
    if (isSending) return;
    setMessages([INITIAL_ASSISTANT_MESSAGE]);
    setErrorMessage(null);
    setInputValue('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessageToGemini(inputValue);
    }
  };

  const activePerspectiveMeta =
    PERSPECTIVE_OPTIONS.find((opt) => opt.id === perspective) || PERSPECTIVE_OPTIONS[0];

  return (
    <section id="ai-chat" className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
      <Scroll3DChartStage>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Column: Controls, Perspective & Quick Prompts */}
          <ScrollReveal direction="left" className="lg:col-span-5 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#A18BFF]">
                  <MessageSquare className="w-4 h-4" />
                  <span>Live AI Coordination Assistant</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white [text-wrap:balance]">
                  Clarify Scope Before Anything Is Signed
                </h2>
                <p className="text-sm sm:text-base text-[#AAB9CC] leading-relaxed">
                  Test ClarityFlow&apos;s server-side Gemini assistant live. Ask how to phrase
                  a tricky scope change, review a vague client message, or tighten a draft
                  brief before bringing it into your project workspace.
                </p>
              </div>

              {/* Coordination Perspective Selector */}
              <div className="cf-card-secondary rounded-2xl p-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#AAB9CC]">
                  Coordination Perspective
                </div>
                <div
                  className="grid grid-cols-3 gap-1.5"
                  role="group"
                  aria-label="Choose coordination perspective"
                >
                  {PERSPECTIVE_OPTIONS.map((opt) => {
                    const selected = perspective === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPerspective(opt.id)}
                        className={`px-2.5 py-2 rounded-xl text-xs font-medium cursor-pointer transition-all whitespace-nowrap truncate ${
                          selected
                            ? 'bg-[#42DDF2]/18 text-[#42DDF2] border border-[#42DDF2]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                            : 'bg-white/[0.04] text-[#AAB9CC] border border-white/10 hover:text-white hover:border-white/25'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[#AAB9CC] leading-relaxed">
                  {activePerspectiveMeta.helper}
                </p>
              </div>

              {/* Quick Scenario Presets */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#AAB9CC]">
                  Try a Real Coordination Prompt
                </div>
                <div className="space-y-2">
                  {QUICK_PROMPTS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={isSending}
                      onClick={() => void sendMessageToGemini(preset.prompt, preset.perspective)}
                      className="w-full text-left cf-card-secondary cf-glass-interactive rounded-xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white">{preset.label}</div>
                        <div className="text-[11px] text-[#AAB9CC] truncate mt-0.5">
                          {preset.prompt}
                        </div>
                      </div>
                      <Sparkles className="w-4 h-4 text-[#42DDF2] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="cf-glass-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                <span>Open Full Project Workspace</span>
                <ArrowRight className="w-4 h-4 text-[#42DDF2]" />
              </button>
            </div>
          </ScrollReveal>

          {/* Right Column: Animated Frosted-Glass Chat Console */}
          <ScrollReveal direction="right" delay={0.08} className="lg:col-span-7">
            <div className="cf-card rounded-2xl overflow-hidden flex flex-col h-full min-h-[540px] border border-[#42DDF2]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_26px_60px_-24px_rgba(66,221,242,0.24)]">
              {/* Chat Console Header */}
              <div className="px-5 py-4 border-b border-white/10 bg-[#101E30]/75 backdrop-blur-md flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#42DDF2]/25 to-[#A18BFF]/25 border border-[#42DDF2]/40 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4 text-[#42DDF2]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      ClarityFlow Coordination Chat
                    </div>
                    <div className="text-[11px] text-[#AAB9CC] truncate">
                      {activePerspectiveMeta.label}
                      {activeModel ? ` · ${activeModel}` : ' · Never assume. Always clarify.'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isSending}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#AAB9CC] hover:text-white bg-white/[0.04] border border-white/10 hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              {/* Animated Message Stream */}
              <div
                ref={scrollContainerRef}
                className="flex-1 max-h-[400px] overflow-y-auto p-5 space-y-4"
              >
                <AnimatePresence initial={false}>
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 14, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                        className={`flex items-start gap-3 ${
                          isUser ? 'flex-row-reverse' : 'flex-row'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                            isUser
                              ? 'bg-[#A18BFF]/18 border-[#A18BFF]/40 text-[#A18BFF]'
                              : 'bg-[#42DDF2]/15 border-[#42DDF2]/40 text-[#42DDF2]'
                          }`}
                        >
                          {isUser ? (
                            <User className="w-4 h-4" />
                          ) : (
                            <Bot className="w-4 h-4" />
                          )}
                        </div>

                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-3 space-y-1.5 text-xs sm:text-sm leading-relaxed ${
                            isUser
                              ? 'bg-gradient-to-br from-[#233D5E]/90 to-[#1B314D]/90 border border-[#A18BFF]/30 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                              : 'bg-[#0C1A2B]/80 border border-white/12 text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4 text-[11px] text-[#AAB9CC]">
                            <span className="font-medium text-white/90">
                              {isUser ? 'You' : 'ClarityFlow AI'}
                            </span>
                            <span className="font-mono-data">{msg.timestamp}</span>
                          </div>
                          <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                        </div>
                      </motion.div>
                    );
                  })}

                  {isSending && (
                    <motion.div
                      key="ai-thinking"
                      initial={{ opacity: 0, y: 10, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ duration: 0.22 }}
                      className="flex items-start gap-3"
                    >
                      <div className="w-8 h-8 rounded-xl border bg-[#42DDF2]/15 border-[#42DDF2]/40 text-[#42DDF2] flex items-center justify-center shrink-0">
                        <Bot className="w-4 h-4" />
                      </div>
                      <div className="rounded-2xl px-4 py-3 bg-[#0C1A2B]/85 border border-[#42DDF2]/30 flex items-center gap-3">
                        <div className="flex items-center gap-1 h-4" aria-hidden="true">
                          {[0, 1, 2].map((barIdx) => (
                            <motion.span
                              key={barIdx}
                              animate={{ scaleY: [0.45, 1.15, 0.45], opacity: [0.45, 1, 0.45] }}
                              transition={{
                                duration: 0.9,
                                repeat: Infinity,
                                delay: barIdx * 0.16,
                                ease: 'easeInOut',
                              }}
                              className="w-1 h-3.5 rounded-full bg-[#42DDF2] origin-center"
                            />
                          ))}
                        </div>
                        <span className="text-xs text-[#AAB9CC]">
                          Checking gaps &amp; framing neutral clarification...
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {errorMessage && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl bg-rose-500/12 border border-rose-400/35 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-100"
                    role="alert"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-semibold text-white">Coordination Request Error</div>
                      <p className="text-rose-200/90 leading-relaxed">{errorMessage}</p>
                    </div>
                  </motion.div>
                )}
              </div>

              {/* Bottom Composer Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessageToGemini(inputValue);
                }}
                className="p-4 border-t border-white/10 bg-[#101E30]/65 backdrop-blur-md space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                  <label htmlFor="clarity-chat-input" className="sr-only">
                    Message for ClarityFlow coordination AI
                  </label>
                  <textarea
                    id="clarity-chat-input"
                    rows={2}
                    maxLength={1200}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Paste a client request, question, or scope concern..."
                    className="cf-glass-input flex-1 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#AAB9CC]/60 resize-none"
                  />

                  <button
                    type="submit"
                    disabled={isSending || inputValue.trim().length < 2}
                    className="cf-cyan-btn inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <span>{isSending ? 'Sending' : 'Send'}</span>
                    <Send className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#AAB9CC]">
                  <span>Enter to send · Shift+Enter for new line</span>
                  <span className="font-mono-data">{inputValue.length} / 1200</span>
                </div>
              </form>
            </div>
          </ScrollReveal>
        </div>
      </Scroll3DChartStage>
    </section>
  );
}
