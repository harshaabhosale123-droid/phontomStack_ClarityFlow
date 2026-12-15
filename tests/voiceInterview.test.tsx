import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BriefWorkflowSteps } from '../src/components/BriefWorkflowSteps';
import { ClarificationVoiceInterview } from '../src/components/ClarificationVoiceInterview';
import {
  buildVoiceInterviewQueue,
  computeVoiceInterviewProgress,
  DEFAULT_VOICE_SETTINGS,
  evaluateAnswerForFollowUp,
  formatVoiceItemForSpeech,
  isSpeechRecognitionSupported,
  mapSpeechRecognitionError,
  rankNaturalFemaleVoices,
  recordFollowUpTurn,
  selectPreferredNaturalFemaleVoice,
  SPEECH_PRIVACY_DISCLOSURE,
  speakInterviewPrompt,
  startSpeechRecognitionCapture,
  stopInterviewSpeech,
  VOICE_INTERVIEW_INTRO_COPY,
  type SpeechRecognitionHost,
  type SpeechRecognitionLike,
  type SpeechSynthesisHost,
  type SpeechUtteranceLike,
  type SpeechVoiceLike,
} from '../src/lib/voiceInterview';
import {
  answerClarificationQuestion,
  resolveContradictionWithClarification,
} from '../src/shared/analysisEngine';
import type {
  AnalysisRecord,
  ProjectRecord,
  StructuredAnalysis,
} from '../src/shared/types';

function makeVoiceTestAnalysis(): StructuredAnalysis {
  return {
    sourceText:
      'We need an e-commerce store with Stripe or PayPal. Budget is maybe $5,000. Launch in 2 weeks vs 8 weeks. Use dark blue accent colors.',
    projectOverview: {
      summary: 'E-commerce storefront build',
      supportingEvidence: 'We need an e-commerce store',
      evidenceVerified: true,
    },
    clientObjectives: [],
    requirements: [
      {
        id: 'REQ-1',
        description: 'Payment checkout integration',
        classification: 'UNCLEAR',
        evidenceQuotation: 'Stripe or PayPal',
        evidenceVerified: true,
        verificationStatus: 'VERIFIED',
        semanticSupportStatus: 'QUOTE_MATCHES_NEEDS_REVIEW',
        semanticVerified: false,
        isConditional: false,
        conditionalTrigger: null,
        explanation: 'Multiple options mentioned.',
        evidenceNote: 'Exact quote match.',
      },
      {
        id: 'REQ-2',
        description: 'Brand accent color styling',
        classification: 'CONFIRMED',
        evidenceQuotation: 'Use dark blue accent colors.',
        evidenceVerified: true,
        verificationStatus: 'VERIFIED',
        semanticSupportStatus: 'QUOTE_MATCHES_NEEDS_REVIEW',
        semanticVerified: false,
        isConditional: false,
        conditionalTrigger: null,
        explanation: 'Requested styling.',
        evidenceNote: 'Exact quote match.',
      },
    ],
    missingInformation: [],
    contradictions: [
      {
        id: 'CON-1',
        firstStatement: 'Launch in 2 weeks',
        firstEvidenceQuotation: 'Launch in 2 weeks',
        firstQuoteVerified: true,
        secondStatement: 'Launch in 8 weeks',
        secondEvidenceQuotation: '8 weeks',
        secondQuoteVerified: true,
        sourceQuotesVerified: true,
        category: 'timeline',
        status: 'OPEN',
        explanation: 'Conflicting delivery timeline expectations.',
        clarificationQuestion: 'Should we target a 2-week or 8-week launch?',
      },
    ],
    requestedDeliverables: [],
    knownConstraints: [],
    unresolvedDecisions: ['Confirm payment gateway', 'Confirm launch timeline'],
    clarificationQuestions: [
      {
        id: 'Q-LOW',
        questionText: 'Which secondary button shade should we use?',
        reason: 'Minor UI detail.',
        priorityExplanation: 'Visual detail only; does not change scope or budget.',
        relatedRequirementId: 'REQ-2',
        priority: 'LOW',
        impactScore: 2,
      },
      {
        id: 'Q-HIGH',
        questionText: 'Which payment gateway should be integrated: Stripe, PayPal, or both?',
        reason: 'Payment choice directly affects scope, budget, and timeline.',
        priorityExplanation: 'Impacts checkout architecture, fees, and API integration time.',
        consequenceIfUnanswered: 'Checkout implementation cannot begin safely.',
        blocksDependentDecision: true,
        originalEvidence: 'Stripe or PayPal',
        relatedRequirementId: 'REQ-1',
        priority: 'HIGH',
        impactScore: 24,
      },
      {
        id: 'Q-MED',
        questionText: 'Will you need automated tax invoices at launch?',
        reason: 'Operational accounting question.',
        priorityExplanation: 'May require PDF receipt templates or tax APIs.',
        relatedRequirementId: 'REQ-1',
        priority: 'MEDIUM',
        impactScore: 12,
      },
    ],
    inputBoundary: {
      serializedAsJson: true,
      systemInstructionsSeparated: true,
      promptInjectionGuaranteedBlocked: false,
    },
    analyzedAt: '2026-12-01T00:00:00Z',
  };
}

const sampleProject: ProjectRecord = {
  projectId: 'prj_voice',
  ownerUid: 'usr_1',
  clientId: 'cli_1',
  clientName: 'Taylor',
  clientEmail: 'taylor@example.com',
  projectName: 'Storefront Redesign',
  projectDescription: 'Storefront redesign project',
  projectStatus: 'clarifying',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

describe('Task 5 — ClarityFlow Voice Interview', () => {
  it('1. Voice playback controls and natural human female voice selection preserve exact numbers, currencies, and deadlines', () => {
    const voices: SpeechVoiceLike[] = [
      { voiceURI: 'daniel-en-gb', name: 'Daniel', lang: 'en-GB' },
      { voiceURI: 'alex-en-us', name: 'Alex', lang: 'en-US' },
      {
        voiceURI: 'ava-natural',
        name: 'Microsoft Ava Online (Natural) - English (United States)',
        lang: 'en-US',
      },
      { voiceURI: 'samantha-en', name: 'Samantha', lang: 'en-US' },
    ];

    const ranked = rankNaturalFemaleVoices(voices);
    expect(ranked[0].voiceURI).toBe('ava-natural');
    expect(ranked[1].voiceURI).toBe('samantha-en');
    expect(selectPreferredNaturalFemaleVoice(voices)?.voiceURI).toBe('ava-natural');

    const spokenUtterances: SpeechUtteranceLike[] = [];
    const cancelSpy = vi.fn();

    class FakeUtterance implements SpeechUtteranceLike {
      text: string;
      rate = 1;
      pitch = 1;
      voice?: SpeechVoiceLike | null;
      lang?: string;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: { error?: string }) => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    const host: SpeechSynthesisHost = {
      SpeechSynthesisUtterance: FakeUtterance,
      speechSynthesis: {
        cancel: cancelSpy,
        speak: (u) => {
          spokenUtterances.push(u);
          u.onstart?.();
        },
        getVoices: () => voices,
      },
    };

    const exactQuestion = 'Is the $12,500 budget fixed for the June 15, 2027 Phase 1 launch?';
    const onStart = vi.fn();
    const res = speakInterviewPrompt(
      exactQuestion,
      DEFAULT_VOICE_SETTINGS,
      { onStart },
      host,
    );

    expect(res.started).toBe(true);
    expect(res.voiceUsed?.voiceURI).toBe('ava-natural');
    expect(spokenUtterances[0].text).toBe(exactQuestion);
    expect(onStart).toHaveBeenCalledTimes(1);

    // Repeat triggers cancel before speaking again
    speakInterviewPrompt(exactQuestion, DEFAULT_VOICE_SETTINGS, {}, host);
    expect(cancelSpy).toHaveBeenCalledTimes(2);

    // Stop Voice cancels speech synthesis
    stopInterviewSpeech(host);
    expect(cancelSpy).toHaveBeenCalledTimes(3);
  });

  it('2. Speech recognition supported-browser path captures SpeechRecognition / webkitSpeechRecognition transcripts', () => {
    let instanceRef: SpeechRecognitionLike | null = null;

    class FakeWebkitSpeechRecognition implements SpeechRecognitionLike {
      lang = '';
      continuous = true;
      interimResults = false;
      onstart: (() => void) | null = null;
      onresult: ((e: { results: ArrayLike<{ isFinal?: boolean; length: number; [k: number]: { transcript: string } }> }) => void) | null = null;
      onerror: ((e: { error?: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn(() => {
        this.onstart?.();
      });
      stop = vi.fn(() => {
        this.onend?.();
      });
      abort = vi.fn();
      constructor() {
        instanceRef = this;
      }
    }

    const host: SpeechRecognitionHost = {
      webkitSpeechRecognition: FakeWebkitSpeechRecognition,
    };

    expect(isSpeechRecognitionSupported(host)).toBe(true);
    const onListeningStart = vi.fn();
    const onTranscriptUpdate = vi.fn();
    const onComplete = vi.fn();

    const handle = startSpeechRecognitionCapture(
      { onListeningStart, onTranscriptUpdate, onComplete },
      host,
    );
    expect(handle).not.toBeNull();
    expect(onListeningStart).toHaveBeenCalledTimes(1);

    instanceRef!.onresult?.({
      results: [
        {
          isFinal: true,
          length: 1,
          0: { transcript: 'We want Stripe only for launch.' },
        },
      ],
    });
    handle?.stop();

    expect(onTranscriptUpdate).toHaveBeenCalledWith('We want Stripe only for launch.', true);
    expect(onComplete).toHaveBeenCalledWith('We want Stripe only for launch.');
  });

  it('3. Unsupported browser preserves full text fallback without crashing', () => {
    const emptyHost: SpeechRecognitionHost = {};
    expect(isSpeechRecognitionSupported(emptyHost)).toBe(false);

    const onError = vi.fn();
    const handle = startSpeechRecognitionCapture({ onError }, emptyHost);
    expect(handle).toBeNull();
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'unsupported',
        suggestTextFallback: true,
      }),
    );

    const html = renderToStaticMarkup(
      <ClarificationVoiceInterview
        draftAnalysis={makeVoiceTestAnalysis()}
        resolvedIds={[]}
        onApplyPersistedUpdate={vi.fn(async () => {})}
        onContinueWithText={vi.fn()}
        onEndInterview={vi.fn()}
      />,
    );

    expect(html).toContain('Type Instead');
    expect(html).toContain('Continue with Text');
    expect(html).toContain('Your Answer Transcript');
  });

  it('4, 5, 6. Permission denial, empty no-speech results, and recoverable recognition failures map cleanly for retry or text fallback', () => {
    const denied = mapSpeechRecognitionError('not-allowed');
    expect(denied.isPermissionDenied).toBe(true);
    expect(denied.suggestTextFallback).toBe(true);
    expect(denied.userMessage).toContain('Microphone access was denied');

    const empty = mapSpeechRecognitionError('no-speech');
    expect(empty.canRetry).toBe(true);
    expect(empty.userMessage).toContain('No speech was detected');

    // Empty transcript onend triggers no-speech error rather than saving
    let recInstance: SpeechRecognitionLike | null = null;
    class EmptySpeechRecognition implements SpeechRecognitionLike {
      lang = '';
      continuous = false;
      interimResults = true;
      onstart: SpeechRecognitionLike['onstart'] = null;
      onresult: SpeechRecognitionLike['onresult'] = null;
      onerror: SpeechRecognitionLike['onerror'] = null;
      onend: SpeechRecognitionLike['onend'] = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
      constructor() {
        recInstance = this;
      }
    }

    const onComplete = vi.fn();
    const onError = vi.fn();
    startSpeechRecognitionCapture(
      { onComplete, onError },
      { SpeechRecognition: EmptySpeechRecognition },
    );
    recInstance!.onend?.();
    expect(onComplete).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'no-speech' }));

    // Network/audio failure allows retry
    const networkErr = mapSpeechRecognitionError('network');
    expect(networkErr.canRetry).toBe(true);
    expect(networkErr.suggestTextFallback).toBe(true);
  });

  it('7, 8, 9. Unconfirmed transcripts are never saved; edited transcripts save against the exact question ID', () => {
    const analysis = makeVoiceTestAnalysis();
    const queue = buildVoiceInterviewQueue(analysis, [], []);
    // Priority ordering: HIGH first, then unresolved contradictions, then MEDIUM, then LOW
    expect(queue.map((item) => item.id)).toEqual(['Q-HIGH', 'CON-1', 'Q-MED', 'Q-LOW']);

    // Speaking/editing draft locally does NOT modify original analysis until confirmed
    const spokenOriginal = 'Use Stripe.';
    const editedTranscript = 'Use Stripe Checkout only; defer PayPal to Phase 2.';
    expect(analysis.clarificationQuestions.find((q) => q.id === 'Q-HIGH')?.status).not.toBe(
      'ANSWERED',
    );

    const saved = answerClarificationQuestion(analysis, {
      questionId: 'Q-HIGH',
      answerText: editedTranscript,
      answeredByClient: true,
      originalTranscript: spokenOriginal,
    });

    expect(saved.answeredQuestion.id).toBe('Q-HIGH');
    expect(saved.answeredQuestion.status).toBe('ANSWERED');
    expect(saved.answeredQuestion.clientAnswer).toBe(editedTranscript);
    expect(saved.answeredQuestion.originalTranscript).toBe(spokenOriginal);
    expect(saved.answeredQuestion.questionText).toBe(
      'Which payment gateway should be integrated: Stripe, PayPal, or both?',
    );
    // Other questions remain open
    expect(saved.analysis.clarificationQuestions.find((q) => q.id === 'Q-LOW')?.status).not.toBe(
      'ANSWERED',
    );
  });

  it('10. Skipped questions remain unanswered and unconfirmed in progress metrics', () => {
    const analysis = makeVoiceTestAnalysis();
    const skippedIds = ['Q-LOW'];
    const queueAfterSkip = buildVoiceInterviewQueue(analysis, [], skippedIds);
    expect(queueAfterSkip.some((item) => item.id === 'Q-LOW')).toBe(false);

    const progress = computeVoiceInterviewProgress(analysis, [], skippedIds);
    expect(progress.questionsSkipped).toBe(1);
    expect(progress.questionsAnswered).toBe(0);
    expect(progress.questionsRemaining).toBe(3);
    expect(analysis.clarificationQuestions.find((q) => q.id === 'Q-LOW')?.status).not.toBe(
      'ANSWERED',
    );
  });

  it('11. Follow-up question triggers for tentative/incomplete answers and never overwrites original question', () => {
    const analysis = makeVoiceTestAnalysis();
    const queue = buildVoiceInterviewQueue(analysis, [], []);
    const highItem = queue[0];

    const vagueCheck = evaluateAnswerForFollowUp(highItem, 'Maybe later depending on budget');
    expect(vagueCheck.needsFollowUp).toBe(true);
    expect(vagueCheck.followUpQuestion).toContain(highItem.questionText);

    const clearCheck = evaluateAnswerForFollowUp(
      highItem,
      'Integrate Stripe Checkout only for v1.',
    );
    expect(clearCheck.needsFollowUp).toBe(false);

    const history = recordFollowUpTurn(
      [],
      vagueCheck.followUpQuestion,
      'Integrate Stripe Checkout only for v1.',
    );
    const saved = answerClarificationQuestion(analysis, {
      questionId: 'Q-HIGH',
      answerText: 'Integrate Stripe Checkout only for v1.',
      originalTranscript: 'Maybe later depending on budget',
      followUpHistory: history,
    });

    expect(saved.answeredQuestion.questionText).toBe(highItem.questionText);
    expect(saved.answeredQuestion.originalEvidence).toBe('Stripe or PayPal');
    expect(saved.answeredQuestion.followUpHistory).toHaveLength(1);
    expect(saved.answeredQuestion.originalTranscript).toBe('Maybe later depending on budget');
  });

  it('12. Contradictions are read neutrally and remain unresolved until explicit client confirmation', () => {
    const analysis = makeVoiceTestAnalysis();
    const queue = buildVoiceInterviewQueue(analysis, [], []);
    const contradictionItem = queue.find((item) => item.kind === 'contradiction');
    expect(contradictionItem).toBeDefined();

    const speechPrompt = formatVoiceItemForSpeech(contradictionItem!);
    expect(speechPrompt).toContain('Statement A: Launch in 2 weeks');
    expect(speechPrompt).toContain('Statement B: Launch in 8 weeks');
    expect(analysis.contradictions[0].status).toBe('OPEN');

    const resolved = resolveContradictionWithClarification(analysis, {
      contradictionId: 'CON-1',
      chosenOption: 'B',
      clarificationText: 'Confirmed 8-week launch schedule.',
      resolvedByClient: true,
    });

    expect(resolved.resolvedContradiction.status).toBe('RESOLVED');
    expect(resolved.resolvedContradiction.firstEvidenceQuotation).toBe('Launch in 2 weeks');
    expect(resolved.resolvedContradiction.secondEvidenceQuotation).toBe('8 weeks');
  });

  it('13. Stopping / aborting speech recognition and synthesis ensures microphone never stays active', () => {
    const stopSpy = vi.fn();
    const abortSpy = vi.fn();
    const cancelSpy = vi.fn();

    class ActiveSpeechRec implements SpeechRecognitionLike {
      lang = '';
      continuous = false;
      interimResults = true;
      onstart: SpeechRecognitionLike['onstart'] = null;
      onresult: SpeechRecognitionLike['onresult'] = null;
      onerror: SpeechRecognitionLike['onerror'] = null;
      onend: SpeechRecognitionLike['onend'] = null;
      start = vi.fn();
      stop = stopSpy;
      abort = abortSpy;
    }

    const handle = startSpeechRecognitionCapture(
      {},
      { SpeechRecognition: ActiveSpeechRec },
    );
    handle?.abort();
    stopInterviewSpeech({
      speechSynthesis: { cancel: cancelSpy, speak: vi.fn(), getVoices: () => [] },
    });

    expect(abortSpy).toHaveBeenCalledTimes(1);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
  });

  it('14 & 15. Step 4 integrates Start Voice Interview entry point while preserving existing text-answer workflow and privacy disclosures', () => {
    const analysis = makeVoiceTestAnalysis();
    const analysisRecord: AnalysisRecord = {
      analysisId: 'anl_voice',
      ownerUid: 'usr_1',
      projectId: 'prj_voice',
      originalClientRequest: analysis.sourceText || '',
      structuredAnalysis: analysis,
      internalNotes: '',
      resolvedQuestionIds: [],
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };

    const step4Html = renderToStaticMarkup(
      <BriefWorkflowSteps
        currentStep={4}
        project={sampleProject}
        analysis={analysisRecord}
        draftAnalysis={analysis}
        onChangeDraftAnalysis={vi.fn()}
        internalNotes=""
        onChangeInternalNotes={vi.fn()}
        resolvedIds={[]}
        onToggleResolvedId={vi.fn()}
        selectedScopeReqIds={['REQ-2']}
        onToggleScopeReqId={vi.fn()}
        includeNotesInPdf={false}
        onChangeIncludeNotesInPdf={vi.fn()}
        scopeNotes=""
        onChangeScopeNotes={vi.fn()}
        activeScopeVersion={null}
        nextScopeVersionNumber={1}
        saving={false}
        lockingScope={false}
        onSaveChanges={vi.fn()}
        onApproveScopeBaseline={vi.fn()}
        onGoToStep={vi.fn()}
      />,
    );

    expect(step4Html).toContain('Start Voice Interview');
    expect(step4Html).toContain(VOICE_INTERVIEW_INTRO_COPY);
    // Existing text workflow remains completely intact
    expect(step4Html).toContain('Step 4: Answer Important Questions');
    expect(step4Html).toContain('Client Answer / Clarification Record');
    expect(step4Html).toContain('High Priority — Clarify First');
    expect(step4Html).toContain('Generate Project Brief');

    const interviewHtml = renderToStaticMarkup(
      <ClarificationVoiceInterview
        draftAnalysis={analysis}
        resolvedIds={[]}
        onApplyPersistedUpdate={vi.fn(async () => {})}
        onContinueWithText={vi.fn()}
        onEndInterview={vi.fn()}
      />,
    );

    expect(interviewHtml).toContain('Clarification Voice Interview');
    expect(interviewHtml).toContain('IDLE');
    expect(interviewHtml).toContain('Voice Settings');
    expect(interviewHtml).toContain('Continue with Text');
    expect(interviewHtml).toContain('End Interview');
    expect(interviewHtml).toContain('Read Question');
    expect(interviewHtml).toContain('Repeat Question');
    expect(interviewHtml).toContain('Stop Voice');
    expect(interviewHtml).toContain('Start Speaking');
    expect(interviewHtml).toContain('Type Instead');
    expect(interviewHtml).toContain('Confirm Answer');
    expect(interviewHtml).toContain('Edit Transcript');
    expect(interviewHtml).toContain('Record Again');
    expect(interviewHtml).toContain('Skip for Now');
    expect(interviewHtml).toContain('Microphone permission is requested only when you click');
    expect(interviewHtml).toContain('ClarityFlow does not store raw microphone audio recordings.');
    expect(interviewHtml).toContain('Questions Answered');
    expect(interviewHtml).toContain('Questions Remaining');
    expect(interviewHtml).toContain('Questions Skipped');
    expect(interviewHtml).toContain('Unresolved Contradictions');
    expect(interviewHtml).toContain('Overall Progress');
  });
});
