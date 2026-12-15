import { isContradictionResolved } from './briefWorkflow';
import type {
  ClarificationFollowUpTurn,
  ClarificationQuestion,
  ContradictionItem,
  QuestionPriority,
  StructuredAnalysis,
} from '../shared/types';

export type VoiceInterviewStatus =
  | 'IDLE'
  | 'SPEAKING'
  | 'READY_TO_LISTEN'
  | 'LISTENING'
  | 'TRANSCRIBING'
  | 'REVIEWING_ANSWER'
  | 'SAVING'
  | 'SAVED'
  | 'ERROR';

export interface VoiceSettingsConfig {
  preferredVoiceURI: string;
  rate: number;
  pitch: number;
  autoReadNext: boolean;
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettingsConfig = {
  preferredVoiceURI: '',
  rate: 0.96,
  pitch: 1.03,
  autoReadNext: false,
};

export const VOICE_INTERVIEW_INTRO_COPY =
  'ClarityFlow will ask your project clarification questions aloud. You can respond using your microphone or type your answers.';

export const SPEECH_PRIVACY_DISCLOSURE = {
  whyMicrophoneNeeded:
    'Microphone permission is requested only when you click "Start Speaking" so your browser can capture your spoken answer and convert it into an editable text transcript.',
  audioStoragePolicy:
    'ClarityFlow does not store raw microphone audio recordings. Only the confirmed text transcript you review and save is stored in your project brief.',
  remoteProcessingNotice:
    'Browser speech recognition (Web Speech API in Chrome, Edge, or Safari) may send your spoken audio to the browser vendor’s speech service for transcription. Use "Type Instead" anytime if you prefer keyboard-only input.',
};

export interface VoiceInterviewQuestionItem {
  kind: 'question';
  id: string;
  question: ClarificationQuestion;
  priority: QuestionPriority;
  questionText: string;
  contextText: string;
  consequenceIfUnanswered?: string;
  relatedRequirementText?: string;
  verifiedEvidence?: string | null;
}

export interface VoiceInterviewContradictionItem {
  kind: 'contradiction';
  id: string;
  contradiction: ContradictionItem;
  priority: 'HIGH';
  questionText: string;
  statementA: string;
  statementB: string;
  quotationA?: string | null;
  quotationB?: string | null;
  explanation: string;
}

export type VoiceInterviewItem = VoiceInterviewQuestionItem | VoiceInterviewContradictionItem;

export interface VoiceInterviewProgress {
  questionsAnswered: number;
  questionsRemaining: number;
  questionsSkipped: number;
  totalQuestions: number;
  unresolvedContradictions: number;
  resolvedContradictions: number;
  totalContradictions: number;
  completedItems: number;
  totalItems: number;
  percentComplete: number;
}

const PRIORITY_RANK: Record<QuestionPriority, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

export function isQuestionAnswered(
  question: ClarificationQuestion,
  resolvedIds: string[],
): boolean {
  return question.status === 'ANSWERED' || resolvedIds.includes(question.id);
}

export function sortClarificationQuestionsByPriority(
  questions: ClarificationQuestion[],
): ClarificationQuestion[] {
  return [...questions].sort((a, b) => {
    const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (rankDiff !== 0) return rankDiff;
    const scoreA = typeof a.impactScore === 'number' ? a.impactScore : 0;
    const scoreB = typeof b.impactScore === 'number' ? b.impactScore : 0;
    return scoreB - scoreA;
  });
}

export function buildVoiceInterviewQueue(
  analysis: StructuredAnalysis,
  resolvedIds: string[],
  skippedIds: string[] = [],
): VoiceInterviewItem[] {
  const skippedSet = new Set(skippedIds);
  const reqById = new Map(analysis.requirements.map((r) => [r.id, r]));

  const sortedQuestions = sortClarificationQuestionsByPriority(
    analysis.clarificationQuestions,
  ).filter((q) => !isQuestionAnswered(q, resolvedIds));

  const activeQuestions = sortedQuestions.filter((q) => !skippedSet.has(q.id));

  const questionItems: VoiceInterviewQuestionItem[] = activeQuestions.map((q) => {
    const relatedReq = q.relatedRequirementId ? reqById.get(q.relatedRequirementId) : undefined;
    return {
      kind: 'question',
      id: q.id,
      question: q,
      priority: q.priority,
      questionText: q.questionText,
      contextText: q.priorityExplanation || q.reason,
      consequenceIfUnanswered: q.consequenceIfUnanswered,
      relatedRequirementText: relatedReq?.description,
      verifiedEvidence: q.originalEvidence ?? relatedReq?.evidenceQuotation ?? null,
    };
  });

  const openContradictions = analysis.contradictions.filter(
    (c) =>
      c.status !== 'RESOLVED' &&
      !isContradictionResolved(resolvedIds, c.id) &&
      !skippedSet.has(c.id),
  );

  const contradictionItems: VoiceInterviewContradictionItem[] = openContradictions.map((c) => {
    const statementA = c.statementA || c.firstStatement;
    const statementB = c.statementB || c.secondStatement;
    return {
      kind: 'contradiction',
      id: c.id,
      contradiction: c,
      priority: 'HIGH',
      questionText: c.clarificationQuestion,
      statementA,
      statementB,
      quotationA: c.quotationA ?? c.firstEvidenceQuotation ?? null,
      quotationB: c.quotationB ?? c.secondEvidenceQuotation ?? null,
      explanation: c.explanation,
    };
  });

  // High-priority questions first, then open contradictions, then medium and low questions
  const highQuestions = questionItems.filter((item) => item.priority === 'HIGH');
  const mediumQuestions = questionItems.filter((item) => item.priority === 'MEDIUM');
  const lowQuestions = questionItems.filter((item) => item.priority === 'LOW');

  return [...highQuestions, ...contradictionItems, ...mediumQuestions, ...lowQuestions];
}

export function computeVoiceInterviewProgress(
  analysis: StructuredAnalysis,
  resolvedIds: string[],
  skippedIds: string[] = [],
): VoiceInterviewProgress {
  const skippedSet = new Set(skippedIds);
  const totalQuestions = analysis.clarificationQuestions.length;
  const questionsAnswered = analysis.clarificationQuestions.filter((q) =>
    isQuestionAnswered(q, resolvedIds),
  ).length;
  const questionsRemaining = Math.max(0, totalQuestions - questionsAnswered);
  const questionsSkipped = analysis.clarificationQuestions.filter(
    (q) => !isQuestionAnswered(q, resolvedIds) && skippedSet.has(q.id),
  ).length;

  const totalContradictions = analysis.contradictions.length;
  const resolvedContradictions = analysis.contradictions.filter(
    (c) => c.status === 'RESOLVED' || isContradictionResolved(resolvedIds, c.id),
  ).length;
  const unresolvedContradictions = Math.max(0, totalContradictions - resolvedContradictions);

  const totalItems = totalQuestions + totalContradictions;
  const completedItems = questionsAnswered + resolvedContradictions;
  const percentComplete = totalItems === 0 ? 100 : Math.round((completedItems / totalItems) * 100);

  return {
    questionsAnswered,
    questionsRemaining,
    questionsSkipped,
    totalQuestions,
    unresolvedContradictions,
    resolvedContradictions,
    totalContradictions,
    completedItems,
    totalItems,
    percentComplete,
  };
}

/**
 * Formats the exact spoken prompt without altering numbers, currencies, deadlines, or
 * technical terms, and without turning unresolved contradictions or assumptions into facts.
 */
export function formatVoiceItemForSpeech(item: VoiceInterviewItem): string {
  if (item.kind === 'question') {
    return item.questionText;
  }

  return [
    'Two statements in the client request appear to conflict, and nothing has been assumed.',
    `Statement A: ${item.statementA}.`,
    `Statement B: ${item.statementB}.`,
    item.questionText,
  ].join(' ');
}

export interface SpeechVoiceLike {
  voiceURI: string;
  name: string;
  lang: string;
  default?: boolean;
  localService?: boolean;
}

const NATURAL_FEMALE_KEYWORDS = [
  'natural',
  'neural',
  'online',
  'enhanced',
  'premium',
  'wavenet',
  'studio',
];

const FEMALE_VOICE_NAMES = [
  'aria',
  'ava',
  'jenny',
  'sonia',
  'libby',
  'samantha',
  'victoria',
  'serena',
  'karen',
  'moira',
  'tessa',
  'allison',
  'susan',
  'zira',
  'hazel',
  'joanna',
  'salli',
  'kimberly',
  'kendra',
  'amy',
  'emma',
  'claire',
  'natasha',
  'olivia',
  'google uk english female',
  'google us english',
  'female',
];

const MALE_VOICE_NAMES = [
  'daniel',
  'alex',
  'fred',
  'david',
  'mark',
  'george',
  'ryan',
  'guy',
  'thomas',
  'arthur',
  'oliver',
  'matthew',
  'christopher',
  'eric',
  'brian',
  'google uk english male',
  'male',
];

export function scoreNaturalFemaleVoice(voice: SpeechVoiceLike): number {
  const nameLower = voice.name.toLowerCase();
  const langLower = voice.lang.toLowerCase();
  let score = 0;

  if (langLower === 'en-us' || langLower === 'en-gb') {
    score += 40;
  } else if (langLower.startsWith('en')) {
    score += 30;
  }

  for (const kw of NATURAL_FEMALE_KEYWORDS) {
    if (nameLower.includes(kw)) score += 25;
  }

  for (const femaleName of FEMALE_VOICE_NAMES) {
    if (nameLower.includes(femaleName)) {
      score += 35;
      break;
    }
  }

  for (const maleName of MALE_VOICE_NAMES) {
    // Avoid false match where "female" contains "male"
    if (maleName === 'male' && nameLower.includes('female')) continue;
    if (nameLower.includes(maleName)) {
      score -= 60;
      break;
    }
  }

  if (voice.default) score += 2;
  return score;
}

export function rankNaturalFemaleVoices<T extends SpeechVoiceLike>(voices: readonly T[]): T[] {
  return [...voices].sort((a, b) => scoreNaturalFemaleVoice(b) - scoreNaturalFemaleVoice(a));
}

export function selectPreferredNaturalFemaleVoice<T extends SpeechVoiceLike>(
  voices: readonly T[],
  preferredVoiceURI?: string,
): T | null {
  if (!voices.length) return null;
  if (preferredVoiceURI) {
    const exact = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (exact) return exact;
  }
  return rankNaturalFemaleVoices(voices)[0] ?? null;
}

export interface SpeechUtteranceLike {
  text: string;
  rate: number;
  pitch: number;
  voice?: SpeechVoiceLike | null;
  lang?: string;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
}

export interface SpeechSynthesisLike {
  speaking?: boolean;
  cancel: () => void;
  speak: (utterance: SpeechUtteranceLike) => void;
  getVoices: () => SpeechVoiceLike[];
}

export interface SpeechSynthesisHost {
  speechSynthesis?: SpeechSynthesisLike;
  SpeechSynthesisUtterance?: new (text: string) => SpeechUtteranceLike;
}

export function isSpeechSynthesisSupported(host?: SpeechSynthesisHost): boolean {
  const target =
    host ?? (typeof window !== 'undefined' ? (window as unknown as SpeechSynthesisHost) : undefined);
  return Boolean(target?.speechSynthesis && target?.SpeechSynthesisUtterance);
}

export function speakInterviewPrompt(
  text: string,
  settings: VoiceSettingsConfig,
  callbacks: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (message: string) => void;
  },
  host?: SpeechSynthesisHost,
): { started: boolean; voiceUsed: SpeechVoiceLike | null } {
  const target =
    host ?? (typeof window !== 'undefined' ? (window as unknown as SpeechSynthesisHost) : undefined);

  if (!target?.speechSynthesis || !target?.SpeechSynthesisUtterance) {
    callbacks.onError?.('Browser text-to-speech is not available in this browser.');
    return { started: false, voiceUsed: null };
  }

  try {
    target.speechSynthesis.cancel();
    const utterance = new target.SpeechSynthesisUtterance(text);
    const voices = target.speechSynthesis.getVoices();
    const chosenVoice = selectPreferredNaturalFemaleVoice(voices, settings.preferredVoiceURI);

    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang || 'en-US';
    } else {
      utterance.lang = 'en-US';
    }

    utterance.rate = Math.min(1.3, Math.max(0.7, settings.rate));
    utterance.pitch = Math.min(1.25, Math.max(0.8, settings.pitch));

    utterance.onstart = () => {
      callbacks.onStart?.();
    };
    utterance.onend = () => {
      callbacks.onEnd?.();
    };
    utterance.onerror = (event) => {
      const code = event?.error || '';
      if (code === 'interrupted' || code === 'canceled') {
        callbacks.onEnd?.();
        return;
      }
      callbacks.onError?.(
        'Voice playback failed. You can read the question on screen and continue with text or voice.',
      );
    };

    target.speechSynthesis.speak(utterance);
    return { started: true, voiceUsed: chosenVoice };
  } catch {
    callbacks.onError?.(
      'Unable to start speech synthesis. You can read the question on screen and continue.',
    );
    return { started: false, voiceUsed: null };
  }
}

export function stopInterviewSpeech(host?: SpeechSynthesisHost): void {
  const target =
    host ?? (typeof window !== 'undefined' ? (window as unknown as SpeechSynthesisHost) : undefined);
  try {
    target?.speechSynthesis?.cancel();
  } catch {
    // Ignore browser cleanup failures
  }
}

export interface SpeechRecognitionResultEventLike {
  resultIndex?: number;
  results: ArrayLike<{
    isFinal?: boolean;
    length: number;
    [index: number]: { transcript: string; confidence?: number };
  }>;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: { error?: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface SpeechRecognitionHost {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

export function getSpeechRecognitionConstructor(
  host?: SpeechRecognitionHost,
): (new () => SpeechRecognitionLike) | null {
  const target =
    host ?? (typeof window !== 'undefined' ? (window as unknown as SpeechRecognitionHost) : undefined);
  if (!target) return null;
  return target.SpeechRecognition || target.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(host?: SpeechRecognitionHost): boolean {
  return getSpeechRecognitionConstructor(host) !== null;
}

export interface MappedSpeechError {
  code: string;
  userMessage: string;
  canRetry: boolean;
  suggestTextFallback: boolean;
  isPermissionDenied: boolean;
}

export function mapSpeechRecognitionError(errorCode?: string): MappedSpeechError {
  const normalized = (errorCode || '').toLowerCase().trim();
  if (normalized === 'not-allowed' || normalized === 'service-not-allowed') {
    return {
      code: normalized,
      userMessage:
        'Microphone access was denied or blocked by browser settings. Enable microphone permission to use voice, or click "Type Instead" to answer with text.',
      canRetry: true,
      suggestTextFallback: true,
      isPermissionDenied: true,
    };
  }
  if (normalized === 'no-speech') {
    return {
      code: normalized,
      userMessage:
        'No speech was detected. Check that your microphone is unmuted and try speaking again, or type your answer instead.',
      canRetry: true,
      suggestTextFallback: true,
      isPermissionDenied: false,
    };
  }
  if (normalized === 'audio-capture') {
    return {
      code: normalized,
      userMessage:
        'No active microphone was found. Connect a microphone and retry, or continue by typing your answer.',
      canRetry: true,
      suggestTextFallback: true,
      isPermissionDenied: false,
    };
  }
  if (normalized === 'network') {
    return {
      code: normalized,
      userMessage:
        'Speech recognition could not reach your browser’s speech service. Check your connection and retry, or type your answer instead.',
      canRetry: true,
      suggestTextFallback: true,
      isPermissionDenied: false,
    };
  }
  if (normalized === 'aborted') {
    return {
      code: normalized,
      userMessage: 'Voice recording was stopped before transcription finished.',
      canRetry: true,
      suggestTextFallback: false,
      isPermissionDenied: false,
    };
  }
  return {
    code: normalized || 'unknown',
    userMessage:
      'Speech recognition encountered an error. You can try speaking again or switch to typing your answer.',
    canRetry: true,
    suggestTextFallback: true,
    isPermissionDenied: false,
  };
}

export function extractTranscriptFromRecognitionEvent(event: SpeechRecognitionResultEventLike): {
  transcript: string;
  hasFinalResult: boolean;
} {
  let finalParts: string[] = [];
  let interimParts: string[] = [];
  let hasFinalResult = false;

  for (let i = 0; i < event.results.length; i += 1) {
    const result = event.results[i];
    const text = result?.[0]?.transcript?.trim();
    if (!text) continue;
    if (result.isFinal) {
      hasFinalResult = true;
      finalParts.push(text);
    } else {
      interimParts.push(text);
    }
  }

  const combined = [...finalParts, ...interimParts].join(' ').replace(/\s+/g, ' ').trim();
  return { transcript: combined, hasFinalResult };
}

export interface ActiveSpeechRecognitionHandle {
  stop: () => void;
  abort: () => void;
}

export function startSpeechRecognitionCapture(
  callbacks: {
    onListeningStart?: () => void;
    onTranscriptUpdate?: (transcript: string, isFinal: boolean) => void;
    onComplete?: (finalTranscript: string) => void;
    onError?: (mapped: MappedSpeechError) => void;
  },
  host?: SpeechRecognitionHost,
): ActiveSpeechRecognitionHandle | null {
  const Ctor = getSpeechRecognitionConstructor(host);
  if (!Ctor) {
    callbacks.onError?.({
      code: 'unsupported',
      userMessage:
        'Speech-to-text microphone input is not supported in this browser. Type your answer below to continue the interview.',
      canRetry: false,
      suggestTextFallback: true,
      isPermissionDenied: false,
    });
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = 'en-US';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let latestTranscript = '';
  let finishedByError = false;
  let manuallyAborted = false;

  recognition.onstart = () => {
    callbacks.onListeningStart?.();
  };

  recognition.onresult = (event) => {
    const { transcript, hasFinalResult } = extractTranscriptFromRecognitionEvent(event);
    if (transcript) {
      latestTranscript = transcript;
    }
    callbacks.onTranscriptUpdate?.(latestTranscript, hasFinalResult);
  };

  recognition.onerror = (event) => {
    finishedByError = true;
    if (manuallyAborted && (event?.error || '').toLowerCase() === 'aborted') {
      return;
    }
    callbacks.onError?.(mapSpeechRecognitionError(event?.error));
  };

  recognition.onend = () => {
    if (finishedByError || manuallyAborted) return;
    if (!latestTranscript.trim()) {
      callbacks.onError?.(mapSpeechRecognitionError('no-speech'));
      return;
    }
    callbacks.onComplete?.(latestTranscript.trim());
  };

  try {
    recognition.start();
  } catch {
    callbacks.onError?.(mapSpeechRecognitionError('audio-capture'));
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore stop when already ended
      }
    },
    abort: () => {
      manuallyAborted = true;
      try {
        recognition.abort();
      } catch {
        // Ignore abort when already ended
      }
    },
  };
}

export interface GroundedFollowUpAssessment {
  needsFollowUp: boolean;
  uncertaintyReason: string;
  followUpQuestion: string;
}

const VAGUE_ANSWER_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(maybe|perhaps|possibly|might|could be|not sure|unsure|i don'?t know|idk)\b/i,
    reason: 'The response contains uncertain or tentative wording.',
  },
  {
    pattern: /\b(it depends|depends on|budget allows|we'?ll see|later|phase 2|tbd|to be decided|not decided)\b/i,
    reason: 'The decision appears deferred or conditional rather than confirmed.',
  },
  {
    pattern: /\b(whatever works|up to you|you decide|anything is fine|doesn'?t matter)\b/i,
    reason: 'The answer delegates a project decision without specifying a concrete preference.',
  },
];

const SPECIFIC_CHOICE_QUESTION_RE =
  /^(which|what|how many|when|who|where)\b|\b(or)\b/i;

/**
 * Deterministic, evidence-grounded follow-up check.
 * Never invents requirements or assumptions, never modifies the original question,
 * and suggests at most ONE concise follow-up grounded in the original question and context.
 */
export function evaluateAnswerForFollowUp(
  item: VoiceInterviewItem,
  transcript: string,
): GroundedFollowUpAssessment {
  const cleaned = transcript.trim();
  if (!cleaned) {
    return {
      needsFollowUp: true,
      uncertaintyReason: 'No spoken or typed answer was provided yet.',
      followUpQuestion: `Could you clarify your answer to: "${item.questionText}"`,
    };
  }

  const wordCount = cleaned.split(/\s+/).filter(Boolean).length;

  for (const rule of VAGUE_ANSWER_PATTERNS) {
    if (rule.pattern.test(cleaned)) {
      if (item.kind === 'contradiction') {
        return {
          needsFollowUp: true,
          uncertaintyReason: rule.reason,
          followUpQuestion: `To avoid assuming, should we follow Statement A ("${item.statementA}"), Statement B ("${item.statementB}"), or a specific compromise you confirm?`,
        };
      }

      const subjectHint = item.relatedRequirementText
        ? ` for "${item.relatedRequirementText}"`
        : '';
      return {
        needsFollowUp: true,
        uncertaintyReason: rule.reason,
        followUpQuestion: `Your answer sounds tentative${subjectHint}. Could you confirm a concrete decision for this question ("${item.questionText}"), or should it remain open until confirmed?`,
      };
    }
  }

  if (
    item.kind === 'question' &&
    SPECIFIC_CHOICE_QUESTION_RE.test(item.questionText) &&
    wordCount <= 2 &&
    /^(yes|no|yeah|yep|nope|ok|okay|sure|fine)\.?$/i.test(cleaned)
  ) {
    return {
      needsFollowUp: true,
      uncertaintyReason: 'The question asks for a specific choice, number, or detail rather than yes/no.',
      followUpQuestion: `Thanks — since the question asks "${item.questionText}", could you specify the exact option, number, or target detail to confirm?`,
    };
  }

  if (wordCount < 2 && !/^\d+$/.test(cleaned)) {
    return {
      needsFollowUp: true,
      uncertaintyReason: 'The response may be too brief to confirm unambiguously.',
      followUpQuestion: `Could you add one short detail so we record your exact intent for: "${item.questionText}"?`,
    };
  }

  return {
    needsFollowUp: false,
    uncertaintyReason: '',
    followUpQuestion: '',
  };
}

export function recordFollowUpTurn(
  history: ClarificationFollowUpTurn[],
  followUpQuestion: string,
  answerText: string,
): ClarificationFollowUpTurn[] {
  return [
    ...history,
    {
      followUpQuestion: followUpQuestion.trim(),
      answerText: answerText.trim(),
      askedAt: new Date().toISOString(),
    },
  ];
}
