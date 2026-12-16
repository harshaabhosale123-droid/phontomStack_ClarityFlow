import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  GitCompare,
  HelpCircle,
  Info,
  Keyboard,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  requestAnswerClarificationQuestion,
  requestContradictionResolution,
  requestVoiceFollowUpEvaluation,
} from '../lib/aiClient';
import { getContradictionResolutionKey } from '../lib/briefWorkflow';
import {
  buildVoiceInterviewQueue,
  computeVoiceInterviewProgress,
  DEFAULT_VOICE_SETTINGS,
  evaluateAnswerForFollowUp,
  formatVoiceItemForSpeech,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  rankNaturalFemaleVoices,
  recordFollowUpTurn,
  selectPreferredNaturalFemaleVoice,
  SPEECH_PRIVACY_DISCLOSURE,
  speakInterviewPrompt,
  startSpeechRecognitionCapture,
  stopInterviewSpeech,
  VOICE_INTERVIEW_INTRO_COPY,
  type ActiveSpeechRecognitionHandle,
  type GroundedFollowUpAssessment,
  type SpeechVoiceLike,
  type VoiceInterviewItem,
  type VoiceInterviewStatus,
  type VoiceSettingsConfig,
} from '../lib/voiceInterview';
import type {
  ClarificationFollowUpTurn,
  StructuredAnalysis,
} from '../shared/types';
import { priorityTone, StatusTag } from './StatusTag';

export interface ClarificationVoiceInterviewProps {
  draftAnalysis: StructuredAnalysis;
  resolvedIds: string[];
  onApplyPersistedUpdate: (
    nextAnalysis: StructuredAnalysis,
    nextResolvedIds: string[],
  ) => Promise<void>;
  onContinueWithText: () => void;
  onEndInterview: () => void;
}

const STATUS_LABELS: Record<VoiceInterviewStatus, string> = {
  IDLE: 'IDLE',
  SPEAKING: 'SPEAKING',
  READY_TO_LISTEN: 'READY_TO_LISTEN',
  LISTENING: 'LISTENING',
  TRANSCRIBING: 'TRANSCRIBING',
  REVIEWING_ANSWER: 'REVIEWING_ANSWER',
  SAVING: 'SAVING',
  SAVED: 'SAVED',
  ERROR: 'ERROR',
};

const STATUS_DESCRIPTIONS: Record<VoiceInterviewStatus, string> = {
  IDLE: 'Ready — click "Read Question" or "Start Speaking", or type your answer.',
  SPEAKING: 'Speaking the exact question aloud…',
  READY_TO_LISTEN: 'Question finished — click "Start Speaking" when ready to answer.',
  LISTENING: 'Microphone active — speak your answer clearly, then click "Stop Recording".',
  TRANSCRIBING: 'Finalizing speech-to-text transcript…',
  REVIEWING_ANSWER: 'Review and edit your transcript, then click "Confirm Answer" to save.',
  SAVING: 'Saving confirmed answer to your project brief…',
  SAVED: 'Confirmed answer saved.',
  ERROR: 'Action required — review the message below or continue with text.',
};

export function ClarificationVoiceInterview({
  draftAnalysis,
  resolvedIds,
  onApplyPersistedUpdate,
  onContinueWithText,
  onEndInterview,
}: ClarificationVoiceInterviewProps) {
  const [status, setStatus] = useState<VoiceInterviewStatus>('IDLE');
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [transcriptDraft, setTranscriptDraft] = useState('');
  const [originalTranscript, setOriginalTranscript] = useState('');
  const [followUpHistory, setFollowUpHistory] = useState<ClarificationFollowUpTurn[]>([]);
  const [activeFollowUp, setActiveFollowUp] = useState<GroundedFollowUpAssessment | null>(null);
  const [contradictionChoice, setContradictionChoice] = useState<'A' | 'B' | 'CUSTOM'>('CUSTOM');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);
  const [checkingAiFollowUp, setCheckingAiFollowUp] = useState(false);
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettingsConfig>(DEFAULT_VOICE_SETTINGS);
  const [availableVoices, setAvailableVoices] = useState<SpeechVoiceLike[]>([]);

  const recognitionRef = useRef<ActiveSpeechRecognitionHandle | null>(null);
  const transcriptInputRef = useRef<HTMLTextAreaElement | null>(null);
  const lastSpokenTextRef = useRef<string>('');
  const activeFollowUpRef = useRef<GroundedFollowUpAssessment | null>(null);
  const lastShownFollowUpRef = useRef<string | null>(null);
  const isConfirmingRef = useRef<boolean>(false);

  const synthesisSupported = isSpeechSynthesisSupported();
  const recognitionSupported = isSpeechRecognitionSupported();

  const queue = useMemo(
    () => buildVoiceInterviewQueue(draftAnalysis, resolvedIds, skippedIds),
    [draftAnalysis, resolvedIds, skippedIds],
  );

  const progress = useMemo(
    () => computeVoiceInterviewProgress(draftAnalysis, resolvedIds, skippedIds),
    [draftAnalysis, resolvedIds, skippedIds],
  );

  const boundedIndex = queue.length === 0 ? 0 : Math.min(currentIndex, queue.length - 1);
  const currentItem: VoiceInterviewItem | null = queue[boundedIndex] ?? null;

  // Load browser voices cleanly (with voiceschanged listener)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    const refreshVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      const ranked = rankNaturalFemaleVoices(voices);
      setAvailableVoices(ranked);
    };

    refreshVoices();
    const synth = window.speechSynthesis;
    if ('onvoiceschanged' in synth) {
      synth.onvoiceschanged = refreshVoices;
    }

    return () => {
      if ('onvoiceschanged' in synth) {
        synth.onvoiceschanged = null;
      }
    };
  }, []);

  const selectedVoice = useMemo(
    () => selectPreferredNaturalFemaleVoice(availableVoices, voiceSettings.preferredVoiceURI),
    [availableVoices, voiceSettings.preferredVoiceURI],
  );

  const stopAllMedia = () => {
    stopInterviewSpeech();
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
  };

  // Unconditional unmount cleanup so speech & mic never stay active
  useEffect(() => {
    return () => {
      stopAllMedia();
    };
  }, []);

  const resetDraftForNextItem = () => {
    setTranscriptDraft('');
    setOriginalTranscript('');
    setFollowUpHistory([]);
    setActiveFollowUp(null);
    activeFollowUpRef.current = null;
    lastShownFollowUpRef.current = null;
    setContradictionChoice('CUSTOM');
    setErrorMessage(null);
    setIsEditingTranscript(false);
  };

  const handleReadItem = (itemToRead: VoiceInterviewItem) => {
    stopAllMedia();
    setErrorMessage(null);
    setStatusBanner(null);

    const speechText = formatVoiceItemForSpeech(itemToRead);
    lastSpokenTextRef.current = speechText;

    const { started } = speakInterviewPrompt(speechText, voiceSettings, {
      onStart: () => {
        setStatus('SPEAKING');
      },
      onEnd: () => {
        setStatus((prev) => (prev === 'SPEAKING' ? 'READY_TO_LISTEN' : prev));
      },
      onError: (msg) => {
        setErrorMessage(msg);
        setStatus('ERROR');
      },
    });

    if (started) {
      setStatus('SPEAKING');
    }
  };

  const handleStopVoice = () => {
    stopInterviewSpeech();
    setStatus((prev) => (prev === 'SPEAKING' ? 'READY_TO_LISTEN' : 'IDLE'));
  };

  const handleStartSpeaking = () => {
    if (!currentItem) return;
    stopAllMedia();
    setErrorMessage(null);
    setStatusBanner(null);

    if (!recognitionSupported) {
      setErrorMessage(
        'Microphone speech-to-text is not supported in this browser. Please type your answer below.',
      );
      setStatus('REVIEWING_ANSWER');
      setIsEditingTranscript(true);
      return;
    }

    const handle = startSpeechRecognitionCapture({
      onListeningStart: () => {
        setStatus('LISTENING');
      },
      onTranscriptUpdate: (partial, isFinal) => {
        setTranscriptDraft(partial);
        setOriginalTranscript((prev) => prev || partial.trim());
        if (isFinal) {
          setStatus('TRANSCRIBING');
        }
      },
      onComplete: (finalTranscript) => {
        recognitionRef.current = null;
        setTranscriptDraft(finalTranscript);
        setOriginalTranscript((prev) => prev || finalTranscript);
        const previousFollowUp = activeFollowUpRef.current;
        if (previousFollowUp?.needsFollowUp && previousFollowUp.followUpQuestion) {
          setFollowUpHistory((prev) =>
            recordFollowUpTurn(prev, previousFollowUp.followUpQuestion, finalTranscript),
          );
        }
        const followUp = evaluateAnswerForFollowUp(currentItem, finalTranscript);
        const nextFollowUp = followUp.needsFollowUp ? followUp : null;
        activeFollowUpRef.current = nextFollowUp;
        if (nextFollowUp?.followUpQuestion) {
          lastShownFollowUpRef.current = nextFollowUp.followUpQuestion;
        }
        setActiveFollowUp(nextFollowUp);
        setStatus('REVIEWING_ANSWER');
      },
      onError: (mapped) => {
        recognitionRef.current = null;
        setErrorMessage(mapped.userMessage);
        setStatus('ERROR');
      },
    });

    recognitionRef.current = handle;
  };

  const handleStopRecording = () => {
    if (!recognitionRef.current) return;
    setStatus('TRANSCRIBING');
    recognitionRef.current.stop();
  };

  const handleTypeInstead = () => {
    stopAllMedia();
    setErrorMessage(null);
    setStatus('REVIEWING_ANSWER');
    setIsEditingTranscript(true);
    setTimeout(() => {
      transcriptInputRef.current?.focus();
    }, 0);
  };

  const handleTranscriptChange = (nextValue: string) => {
    setTranscriptDraft(nextValue);
    if (status === 'IDLE' || status === 'READY_TO_LISTEN' || status === 'ERROR' || status === 'SAVED') {
      setStatus('REVIEWING_ANSWER');
    }
    if (currentItem) {
      const check = evaluateAnswerForFollowUp(currentItem, nextValue);
      const nextFollowUp = check.needsFollowUp ? check : null;
      activeFollowUpRef.current = nextFollowUp;
      if (nextFollowUp?.followUpQuestion) {
        lastShownFollowUpRef.current = nextFollowUp.followUpQuestion;
      }
      setActiveFollowUp(nextFollowUp);
    }
  };

  const handleCheckFollowUpWithAi = async () => {
    if (!currentItem || !transcriptDraft.trim()) return;
    setCheckingAiFollowUp(true);
    setErrorMessage(null);
    try {
      const evaluation = await requestVoiceFollowUpEvaluation({
        questionText: currentItem.questionText,
        reason:
          currentItem.kind === 'question' ? currentItem.contextText : currentItem.explanation,
        relatedRequirementText:
          currentItem.kind === 'question' ? currentItem.relatedRequirementText : undefined,
        verifiedEvidence:
          currentItem.kind === 'question' ? currentItem.verifiedEvidence || undefined : undefined,
        clientTranscript: transcriptDraft.trim(),
        contradictionStatements:
          currentItem.kind === 'contradiction'
            ? {
                statementA: currentItem.statementA,
                statementB: currentItem.statementB,
              }
            : undefined,
      });
      const nextFollowUp = evaluation.needsFollowUp ? evaluation : null;
      activeFollowUpRef.current = nextFollowUp;
      if (nextFollowUp?.followUpQuestion) {
        lastShownFollowUpRef.current = nextFollowUp.followUpQuestion;
      }
      setActiveFollowUp(nextFollowUp);
      if (!evaluation.needsFollowUp) {
        setStatusBanner(
          'Answer looks clear and specific. Review the transcript and click "Confirm Answer" to save.',
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to run AI follow-up check right now. Review your transcript directly.',
      );
    } finally {
      setCheckingAiFollowUp(false);
    }
  };

  const handleConfirmAnswer = async () => {
    if (!currentItem || isConfirmingRef.current) return;
    const trimmed = transcriptDraft.trim();
    if (!trimmed) {
      setErrorMessage('Provide or record a non-empty answer before confirming.');
      setStatus('ERROR');
      return;
    }

    isConfirmingRef.current = true;
    stopAllMedia();
    setErrorMessage(null);
    setStatusBanner(null);
    setStatus('SAVING');

    try {
      if (currentItem.kind === 'question') {
        const pendingFollowUp = lastShownFollowUpRef.current;
        const alreadyRecorded =
          pendingFollowUp &&
          followUpHistory.some(
            (turn) =>
              turn.followUpQuestion === pendingFollowUp && turn.answerText === trimmed,
          );
        const effectiveFollowUpHistory =
          pendingFollowUp && !alreadyRecorded && trimmed !== originalTranscript.trim()
            ? recordFollowUpTurn(followUpHistory, pendingFollowUp, trimmed)
            : followUpHistory;

        const result = await requestAnswerClarificationQuestion({
          questionId: currentItem.id,
          answerText: trimmed,
          analysis: draftAnalysis,
          originalTranscript: originalTranscript.trim() || trimmed,
          followUpHistory:
            effectiveFollowUpHistory.length > 0 ? effectiveFollowUpHistory : undefined,
        });
        const nextResolved = resolvedIds.includes(currentItem.id)
          ? resolvedIds
          : [...resolvedIds, currentItem.id];
        await onApplyPersistedUpdate(result.analysis, nextResolved);
        setStatus('SAVED');
        setStatusBanner(`Confirmed answer saved for "${currentItem.questionText}".`);
        resetDraftForNextItem();
        setCurrentIndex(0);

        const nextQueue = buildVoiceInterviewQueue(result.analysis, nextResolved, skippedIds);
        if (voiceSettings.autoReadNext && nextQueue[0]) {
          handleReadItem(nextQueue[0]);
        }
      } else {
        const result = await requestContradictionResolution({
          contradictionId: currentItem.id,
          chosenOption: contradictionChoice,
          clarificationText: trimmed,
          analysis: draftAnalysis,
        });
        const resolutionKey = getContradictionResolutionKey(currentItem.id);
        const nextResolved = resolvedIds.includes(resolutionKey)
          ? resolvedIds
          : [...resolvedIds, resolutionKey];
        await onApplyPersistedUpdate(result.analysis, nextResolved);
        setStatus('SAVED');
        setStatusBanner(
          'Confirmed client resolution saved while preserving both original conflicting quotes.',
        );
        resetDraftForNextItem();
        setCurrentIndex(0);

        const nextQueue = buildVoiceInterviewQueue(result.analysis, nextResolved, skippedIds);
        if (voiceSettings.autoReadNext && nextQueue[0]) {
          handleReadItem(nextQueue[0]);
        }
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to save confirmed answer. Your transcript is preserved below to retry.',
      );
      setStatus('ERROR');
    } finally {
      isConfirmingRef.current = false;
    }
  };

  const handleCancelUnconfirmed = () => {
    stopAllMedia();
    resetDraftForNextItem();
    setStatus('IDLE');
    setStatusBanner('Draft transcript cleared without saving.');
  };

  const handleSkipCurrent = () => {
    if (!currentItem) return;
    stopAllMedia();
    const nextSkipped = skippedIds.includes(currentItem.id)
      ? skippedIds
      : [...skippedIds, currentItem.id];
    setSkippedIds(nextSkipped);
    resetDraftForNextItem();
    setStatus('IDLE');
    setStatusBanner('Question skipped for now — it remains open and unconfirmed.');
  };

  const handleRevisitSkipped = () => {
    stopAllMedia();
    setSkippedIds([]);
    setCurrentIndex(0);
    resetDraftForNextItem();
    setStatus('IDLE');
    setStatusBanner(null);
  };

  const handleExitTextMode = () => {
    stopAllMedia();
    onContinueWithText();
  };

  const handleEndInterview = () => {
    stopAllMedia();
    onEndInterview();
  };

  const isSpeaking = status === 'SPEAKING';
  const isListening = status === 'LISTENING';
  const isSaving = status === 'SAVING';

  return (
    <div
      className="cf-card cf-gloss-sheen rounded-2xl p-5 sm:p-6 space-y-5 border border-[#42DDF2]/30"
      aria-label="ClarityFlow Voice Interview"
    >
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h4 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Volume2 className="w-5 h-5 text-[#42DDF2]" />
              <span>Clarification Voice Interview</span>
            </h4>
            <span
              data-testid="voice-interview-status"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-mono-data font-semibold border ${
                isListening
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : isSpeaking
                    ? 'bg-[#42DDF2]/15 border-[#42DDF2]/40 text-[#42DDF2]'
                    : status === 'ERROR'
                      ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                      : 'bg-white/[0.05] border-white/15 text-[#AAB9CC]'
              }`}
            >
              {STATUS_LABELS[status]}
            </span>
          </div>
          <p className="text-xs text-[#AAB9CC]">{VOICE_INTERVIEW_INTRO_COPY}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={showVoiceSettings}
            aria-controls="voice-settings-panel"
            onClick={() => setShowVoiceSettings((prev) => !prev)}
            className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5 text-[#42DDF2]" />
            <span>Voice Settings</span>
          </button>

          <button
            type="button"
            onClick={handleExitTextMode}
            className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <Keyboard className="w-3.5 h-3.5 text-[#A18BFF]" />
            <span>Continue with Text</span>
          </button>

          <button
            type="button"
            onClick={handleEndInterview}
            className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-rose-200 border-rose-400/30 cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span>End Interview</span>
          </button>
        </div>
      </div>

      {/* Voice Settings Drawer */}
      {showVoiceSettings && (
        <div
          id="voice-settings-panel"
          className="cf-card-secondary rounded-xl p-4 space-y-3 border border-white/10"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h5 className="text-xs font-semibold text-white">Voice Settings</h5>
            <span className="text-[11px] text-[#AAB9CC]">
              {selectedVoice
                ? `Active natural voice: ${selectedVoice.name} (${selectedVoice.lang})`
                : synthesisSupported
                  ? 'Using browser default speech voice'
                  : 'Text-to-speech unavailable in this browser'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label htmlFor="voice-select" className="block text-[11px] text-[#AAB9CC] mb-1">
                AI Voice (Natural Female Preferred)
              </label>
              <select
                id="voice-select"
                value={voiceSettings.preferredVoiceURI || selectedVoice?.voiceURI || ''}
                onChange={(e) =>
                  setVoiceSettings((prev) => ({ ...prev, preferredVoiceURI: e.target.value }))
                }
                className="cf-glass-input w-full rounded-lg px-3 py-2 text-xs text-white"
              >
                {availableVoices.length === 0 ? (
                  <option value="">Default Browser Voice</option>
                ) : (
                  availableVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label htmlFor="voice-rate" className="block text-[11px] text-[#AAB9CC] mb-1">
                Speaking Speed ({voiceSettings.rate.toFixed(2)}x)
              </label>
              <input
                id="voice-rate"
                type="range"
                min={0.8}
                max={1.2}
                step={0.02}
                value={voiceSettings.rate}
                onChange={(e) =>
                  setVoiceSettings((prev) => ({ ...prev, rate: Number(e.target.value) }))
                }
                className="w-full accent-[#42DDF2]"
              />
            </div>

            <div>
              <label htmlFor="voice-pitch" className="block text-[11px] text-[#AAB9CC] mb-1">
                Voice Tone Pitch ({voiceSettings.pitch.toFixed(2)})
              </label>
              <input
                id="voice-pitch"
                type="range"
                min={0.85}
                max={1.15}
                step={0.02}
                value={voiceSettings.pitch}
                onChange={(e) =>
                  setVoiceSettings((prev) => ({ ...prev, pitch: Number(e.target.value) }))
                }
                className="w-full accent-[#42DDF2]"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#AAB9CC] cursor-pointer">
            <input
              type="checkbox"
              checked={voiceSettings.autoReadNext}
              onChange={(e) =>
                setVoiceSettings((prev) => ({ ...prev, autoReadNext: e.target.checked }))
              }
              className="rounded border-slate-500 bg-[#071321]"
            />
            <span>
              Automatically read the next question aloud after confirming an answer (microphone
              never starts automatically)
            </span>
          </label>
        </div>
      )}

      {/* Progress Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
        <div className="cf-card-secondary rounded-xl px-3 py-2.5">
          <div className="font-mono-data text-base font-bold text-emerald-300 tabular-nums">
            {progress.questionsAnswered}
          </div>
          <div className="text-[#AAB9CC]">Questions Answered</div>
        </div>
        <div className="cf-card-secondary rounded-xl px-3 py-2.5">
          <div className="font-mono-data text-base font-bold text-[#42DDF2] tabular-nums">
            {progress.questionsRemaining}
          </div>
          <div className="text-[#AAB9CC]">Questions Remaining</div>
        </div>
        <div className="cf-card-secondary rounded-xl px-3 py-2.5">
          <div className="font-mono-data text-base font-bold text-amber-300 tabular-nums">
            {progress.questionsSkipped}
          </div>
          <div className="text-[#AAB9CC]">Questions Skipped</div>
        </div>
        <div className="cf-card-secondary rounded-xl px-3 py-2.5">
          <div className="font-mono-data text-base font-bold text-rose-300 tabular-nums">
            {progress.unresolvedContradictions}
          </div>
          <div className="text-[#AAB9CC]">Unresolved Contradictions</div>
        </div>
        <div className="cf-card-secondary rounded-xl px-3 py-2.5 col-span-2 sm:col-span-1">
          <div className="font-mono-data text-base font-bold text-white tabular-nums">
            {progress.percentComplete}%
          </div>
          <div className="text-[#AAB9CC]">Overall Progress</div>
        </div>
      </div>

      {/* Live Voice Activity & Status Bar */}
      <div
        role="status"
        aria-live="polite"
        className="rounded-xl bg-[#071321]/70 border border-white/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
      >
        <div className="flex items-center gap-2.5 text-[#AAB9CC]">
          {isListening ? (
            <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
              <Mic className="w-4 h-4 animate-pulse" />
              <span>Microphone Active</span>
            </span>
          ) : isSpeaking ? (
            <span className="inline-flex items-center gap-1 text-[#42DDF2] font-semibold">
              <Volume2 className="w-4 h-4" />
              <span>AI Voice Speaking</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-slate-300 font-medium">
              <MicOff className="w-4 h-4 text-slate-400" />
              <span>Microphone Off</span>
            </span>
          )}
          <span className="text-white/20">|</span>
          <span>{STATUS_DESCRIPTIONS[status]}</span>
        </div>

        <span className="text-[11px] font-mono-data text-slate-400 tabular-nums">
          {queue.length > 0
            ? `Item ${boundedIndex + 1} of ${queue.length} open`
            : '0 open items in queue'}
        </span>
      </div>

      {/* Status & Error Banners */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/10 border border-rose-400/35 px-4 py-3 text-xs text-rose-200 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
          <div className="space-y-1">
            <div>{errorMessage}</div>
          </div>
        </div>
      )}

      {statusBanner && (
        <div
          role="status"
          className="rounded-xl bg-emerald-500/10 border border-emerald-400/35 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
          <span>{statusBanner}</span>
        </div>
      )}

      {/* Main Question / Contradiction Panel */}
      {!currentItem ? (
        <div className="cf-card-secondary rounded-2xl p-6 text-center space-y-3 border border-white/10">
          <CheckCircle2 className="w-8 h-8 text-emerald-300 mx-auto" />
          {progress.questionsSkipped > 0 ? (
            <>
              <h5 className="text-sm font-semibold text-white">
                All unskipped items reviewed ({progress.questionsSkipped} skipped item
                {progress.questionsSkipped === 1 ? '' : 's'} still open)
              </h5>
              <p className="text-xs text-[#AAB9CC] max-w-lg mx-auto">
                Skipped questions remain unanswered and unconfirmed. You can review them now or
                return to the text workflow.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleRevisitSkipped}
                  className="cf-cyan-btn inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Review Skipped Questions ({progress.questionsSkipped})</span>
                </button>
                <button
                  type="button"
                  onClick={handleEndInterview}
                  className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                >
                  <span>Finish &amp; Return to Brief</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <h5 className="text-sm font-semibold text-white">
                All clarification questions and contradictions are answered
              </h5>
              <p className="text-xs text-[#AAB9CC] max-w-md mx-auto">
                Every open clarification item has an explicitly confirmed client answer. Continue to
                review your final brief.
              </p>
              <button
                type="button"
                onClick={handleEndInterview}
                className="cf-cyan-btn inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <span>Done — Return to Step 4</span>
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="cf-card-secondary rounded-2xl p-5 space-y-4 border border-white/10">
          {/* Question Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono-data font-semibold text-[#42DDF2] tabular-nums">
                Question {boundedIndex + 1} of {queue.length}
              </span>
              <span className="text-white/25">•</span>
              <span className="text-[#AAB9CC] tabular-nums">
                {progress.questionsRemaining + progress.unresolvedContradictions} unanswered total
              </span>
            </div>

            <div className="flex items-center gap-2">
              {currentItem.kind === 'contradiction' && (
                <StatusTag label="CONTRADICTION — NEUTRAL CHECK" tone="amber" />
              )}
              <StatusTag
                label={`${currentItem.priority} PRIORITY`}
                tone={priorityTone(currentItem.priority)}
              />
            </div>
          </div>

          {/* Complete Question or Contradiction Display */}
          {currentItem.kind === 'question' ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5">
                <HelpCircle className="w-5 h-5 text-[#42DDF2] shrink-0 mt-0.5" />
                <h5 className="text-base sm:text-lg font-semibold text-white leading-snug">
                  {currentItem.questionText}
                </h5>
              </div>

              <div className="rounded-xl bg-[#071321]/65 border border-white/10 p-3.5 space-y-2 text-xs text-[#AAB9CC]">
                <div>
                  <strong className="text-slate-200">Why we are asking: </strong>
                  <span>{currentItem.contextText}</span>
                </div>
                {currentItem.consequenceIfUnanswered && (
                  <div className="text-amber-200/90">
                    <strong>If left unanswered: </strong>
                    <span>{currentItem.consequenceIfUnanswered}</span>
                  </div>
                )}
                {currentItem.verifiedEvidence && (
                  <div>
                    <strong className="text-slate-200">Verified client quote: </strong>
                    <span className="italic text-slate-300">
                      &ldquo;{currentItem.verifiedEvidence}&rdquo;
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5">
                <GitCompare className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <h5 className="text-base sm:text-lg font-semibold text-white leading-snug">
                  {currentItem.questionText}
                </h5>
              </div>

              <p className="text-xs text-[#AAB9CC]">{currentItem.explanation}</p>

              {/* Side-by-side conflicting statements preserved neutrally */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#071321]/70 p-3.5 space-y-1.5 border border-white/10">
                  <div className="font-semibold text-white">Statement A</div>
                  <div className="text-slate-200">{currentItem.statementA}</div>
                  {currentItem.quotationA && (
                    <div className="italic text-[#AAB9CC] pt-1 border-t border-white/10">
                      &ldquo;{currentItem.quotationA}&rdquo;
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-[#071321]/70 p-3.5 space-y-1.5 border border-white/10">
                  <div className="font-semibold text-white">Statement B</div>
                  <div className="text-slate-200">{currentItem.statementB}</div>
                  {currentItem.quotationB && (
                    <div className="italic text-[#AAB9CC] pt-1 border-t border-white/10">
                      &ldquo;{currentItem.quotationB}&rdquo;
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#AAB9CC]">Client direction:</span>
                <button
                  type="button"
                  aria-pressed={contradictionChoice === 'A'}
                  onClick={() => {
                    setContradictionChoice('A');
                    if (!transcriptDraft.trim()) {
                      handleTranscriptChange(currentItem.statementA);
                    }
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    contradictionChoice === 'A'
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-white/[0.04] border-white/15 text-[#AAB9CC] hover:text-white'
                  }`}
                >
                  Confirm Statement A
                </button>
                <button
                  type="button"
                  aria-pressed={contradictionChoice === 'B'}
                  onClick={() => {
                    setContradictionChoice('B');
                    if (!transcriptDraft.trim()) {
                      handleTranscriptChange(currentItem.statementB);
                    }
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    contradictionChoice === 'B'
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-white/[0.04] border-white/15 text-[#AAB9CC] hover:text-white'
                  }`}
                >
                  Confirm Statement B
                </button>
                <button
                  type="button"
                  aria-pressed={contradictionChoice === 'CUSTOM'}
                  onClick={() => setContradictionChoice('CUSTOM')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    contradictionChoice === 'CUSTOM'
                      ? 'bg-[#42DDF2]/20 border-[#42DDF2]/50 text-[#42DDF2]'
                      : 'bg-white/[0.04] border-white/15 text-[#AAB9CC] hover:text-white'
                  }`}
                >
                  Custom Clarification
                </button>
              </div>
            </div>
          )}

          {/* Captions Box */}
          <div className="rounded-xl bg-[#071321]/50 border border-white/10 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-[#42DDF2]">Spoken Captions: </span>
            <span className="text-slate-200">{formatVoiceItemForSpeech(currentItem)}</span>
          </div>

          {/* Speech & Microphone Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleReadItem(currentItem)}
              disabled={!synthesisSupported || isSaving}
              className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 text-[#42DDF2]" />
              <span>Read Question</span>
            </button>

            <button
              type="button"
              onClick={() => handleReadItem(currentItem)}
              disabled={!synthesisSupported || isSaving}
              className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#42DDF2]" />
              <span>Repeat Question</span>
            </button>

            <button
              type="button"
              onClick={handleStopVoice}
              disabled={!isSpeaking}
              className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <VolumeX className="w-3.5 h-3.5 text-amber-300" />
              <span>Stop Voice</span>
            </button>

            {isListening ? (
              <button
                type="button"
                onClick={handleStopRecording}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold bg-rose-500/20 border border-rose-400/50 text-rose-100 cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Recording</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartSpeaking}
                disabled={isSaving}
                className="cf-cyan-btn inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Start Speaking</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTypeInstead}
              disabled={isSaving}
              className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
            >
              <Keyboard className="w-3.5 h-3.5 text-[#A18BFF]" />
              <span>Type Instead</span>
            </button>
          </div>

          {/* Transparent Microphone & Speech Privacy Disclosure */}
          <div className="rounded-xl bg-[#071321]/60 border border-white/10 px-3.5 py-2.5 text-[11px] text-[#AAB9CC] flex items-start gap-2 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div>{SPEECH_PRIVACY_DISCLOSURE.whyMicrophoneNeeded}</div>
              <div>
                {SPEECH_PRIVACY_DISCLOSURE.audioStoragePolicy}{' '}
                {SPEECH_PRIVACY_DISCLOSURE.remoteProcessingNotice}
              </div>
            </div>
          </div>

          {/* Grounded Follow-Up Prompt (when transcript is tentative / incomplete) */}
          {activeFollowUp?.needsFollowUp && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-amber-200 flex items-center gap-1.5">
                  <Info className="w-4 h-4 shrink-0" />
                  <span>Suggested Follow-Up Clarification (Unconfirmed Answer)</span>
                </div>
              </div>
              <p className="text-[#AAB9CC]">{activeFollowUp.uncertaintyReason}</p>
              <p className="text-white font-medium">{activeFollowUp.followUpQuestion}</p>
              <p className="text-[11px] text-[#AAB9CC]">
                The original question above remains unchanged. Update your transcript or record a
                clarified answer before confirming.
              </p>
            </div>
          )}

          {/* Editable Transcript Review Box */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="voice-transcript-input"
                className="text-xs font-semibold text-white"
              >
                Your Answer Transcript (Review &amp; Edit Before Saving)
              </label>

              {transcriptDraft.trim() && (
                <button
                  type="button"
                  onClick={() => void handleCheckFollowUpWithAi()}
                  disabled={checkingAiFollowUp || isSaving}
                  className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-medium text-[#42DDF2] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {checkingAiFollowUp ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>Check Clarity with AI</span>
                </button>
              )}
            </div>

            <textarea
              ref={transcriptInputRef}
              id="voice-transcript-input"
              rows={3}
              maxLength={2000}
              value={transcriptDraft}
              onChange={(e) => handleTranscriptChange(e.target.value)}
              placeholder={
                recognitionSupported
                  ? 'Click "Start Speaking" to dictate your answer, or type your answer directly here...'
                  : 'Browser speech recognition is unavailable — type your answer here to continue...'
              }
              className={`cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white ${
                isEditingTranscript ? 'border-[#42DDF2]/60' : ''
              }`}
            />

            {originalTranscript && originalTranscript !== transcriptDraft.trim() && (
              <div className="text-[11px] text-[#AAB9CC]">
                Original spoken transcript preserved: &ldquo;{originalTranscript}&rdquo;
              </div>
            )}
          </div>

          {/* Explicit Confirmation & Review Action Bar */}
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditingTranscript(true);
                  setStatus('REVIEWING_ANSWER');
                  transcriptInputRef.current?.focus();
                }}
                disabled={isSaving}
                className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#42DDF2]" />
                <span>Edit Transcript</span>
              </button>

              <button
                type="button"
                onClick={handleStartSpeaking}
                disabled={isSaving || isListening}
                className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#42DDF2]" />
                <span>Record Again</span>
              </button>

              <button
                type="button"
                onClick={handleCancelUnconfirmed}
                disabled={isSaving}
                className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#AAB9CC] cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>

              <button
                type="button"
                onClick={handleSkipCurrent}
                disabled={isSaving}
                className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-amber-200 cursor-pointer whitespace-nowrap"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Skip for Now</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleConfirmAnswer()}
              disabled={isSaving || !transcriptDraft.trim()}
              className="cf-cyan-btn inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Confirmed Answer...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm Answer</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
