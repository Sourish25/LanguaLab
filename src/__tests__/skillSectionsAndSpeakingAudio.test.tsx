import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { SkillDetailView } from '../components/SkillDetailView';
import { SpeakingView } from '../components/SpeakingView';
import { TeacherStudentReportsPanel } from '../components/TeacherStudentReportsPanel';
import { WritingView } from '../components/WritingView';
import { createInitialState } from '../data/seedBank';
import { DEMO_STUDENT_ID, DEMO_TEACHER_ID } from '../domain/accessIds';
import { recordSpeakingAttempt, recordWritingSubmission } from '../domain/actions';
import { SKILL_SECTIONS, hasStructuredSections } from '../domain/skillSections';
import {
  buildSpeakingAudioExpiry,
  computeAudioExpiryLabel,
  loadSpeakingAudioRecording,
  saveSpeakingAudioRecording,
  SPEAKING_AUDIO_RETENTION_DAYS,
} from '../domain/speakingAudioStore';

describe('Canonical skill sections, mandatory selection, and 90-day speaking audio', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defines exact corrected sections for grammar, vocabulary, reading, writing, speaking and leaves listening untouched', () => {
    expect(hasStructuredSections('listening')).toBe(false);
    expect(SKILL_SECTIONS.vocabulary).toEqual([
      'Affixes',
      'Synonyms',
      'Antonyms',
      'Words from Other Languages',
      'Abbreviations and Acronyms',
      'Technical Vocabulary',
    ]);
    expect(SKILL_SECTIONS.writing).toEqual([
      'Email Writing',
      'Essay Writing',
      'Article Writing',
      'Paragraph Writing',
      'Report Writing',
      'Application Writing',
    ]);
    expect(SKILL_SECTIONS.speaking).toEqual([
      'Dialogues',
      'Monologue',
      'Group Discussions',
      'Debates',
      'Speaking Practice',
    ]);
    expect(SKILL_SECTIONS.reading).toEqual([
      'Case Study',
      'News-Based Paragraphs',
      'General Paragraphs',
      'Essay',
    ]);
    expect(SKILL_SECTIONS.grammar).toEqual([
      'Tenses',
      'Subject-Verb Agreement',
      'Parts of Speech',
      'Articles & Determiners',
      'Sentences, Clauses & Reporting',
      'Punctuation',
    ]);
  });

  it('requires students to pick a section on Grammar/Vocab/Reading while leaving Listening untouched', async () => {
    const user = userEvent.setup();
    const state = createInitialState();
    let pickedTopic = '';

    const { rerender } = render(
      <SkillDetailView
        state={state}
        skill="grammar"
        onBackToHome={() => undefined}
        onStartProgressivePractice={() => undefined}
        onStartSkillMistakeClearance={() => undefined}
        onPracticeTopic={(t) => {
          pickedTopic = t;
        }}
      />,
    );

    expect(screen.queryByRole('button', { name: /^Practice Grammar$/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/All Sections/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Skill Progression/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Choose a Grammar Section/i })).toBeInTheDocument();
    for (const sec of SKILL_SECTIONS.grammar) {
      expect(screen.getByRole('heading', { name: sec })).toBeInTheDocument();
    }

    await user.click(screen.getByRole('button', { name: /Open Subject-Verb Agreement/i }));
    expect(screen.getByRole('heading', { name: /Subject-Verb Agreement Progression/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Skill Accuracy/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Pace & Focus/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Practice Summary/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Practice Now$/i }));
    expect(pickedTopic).toBe('Subject-Verb Agreement');

    // Listening remains untouched with its existing Practice Listening button and Topic Breakdown
    rerender(
      <SkillDetailView
        state={state}
        skill="listening"
        onBackToHome={() => undefined}
        onStartProgressivePractice={() => undefined}
        onStartSkillMistakeClearance={() => undefined}
        onPracticeTopic={() => undefined}
      />,
    );
    expect(screen.getByRole('button', { name: /Practice Listening/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Topic Breakdown/i })).toBeInTheDocument();
  });

  it('shows all 6 Writing sections and 5 Speaking sections as primary selectors', async () => {
    const user = userEvent.setup();
    const state = createInitialState();

    const { unmount } = render(
      <WritingView
        prompts={state.writingPrompts}
        submissions={[]}
        classroomName={state.classroomName}
        onSubmitWriting={() => {
          throw new Error('not called');
        }}
      />,
    );
    expect(screen.queryByRole('button', { name: /^Practice Writing$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Skill Progression/i })).not.toBeInTheDocument();
    for (const sec of SKILL_SECTIONS.writing) {
      expect(screen.getByRole('heading', { name: sec })).toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: /Open Email Writing/i }));
    expect(screen.getByRole('heading', { name: /Email Writing Analytics & Progression/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Practice Now$/i })).toBeEnabled();
    unmount();

    render(
      <SpeakingView
        paragraphs={state.speakingParagraphs}
        attempts={[]}
        classroomName={state.classroomName}
        onSubmitSpeaking={() => {
          throw new Error('not called');
        }}
      />,
    );
    expect(screen.queryByRole('button', { name: /^Practice Speaking$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Skill Progression/i })).not.toBeInTheDocument();
    for (const sec of SKILL_SECTIONS.speaking) {
      expect(screen.getByRole('heading', { level: 3, name: sec })).toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: /Open Dialogues/i }));
    expect(screen.getByRole('heading', { name: /Dialogues Analytics & Progression/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Practice Now$/i })).toBeEnabled();
  });

  it('retains speaking audio for 90 days (3 months) and formats expiry countdown accurately', async () => {
    expect(SPEAKING_AUDIO_RETENTION_DAYS).toBe(90);
    const savedAt = '2026-12-01T10:00:00.000Z';
    const { expiresAt } = buildSpeakingAudioExpiry(savedAt);
    const nowMs = Date.parse('2026-12-02T09:00:00.000Z');
    const labelInfo = computeAudioExpiryLabel(expiresAt, nowMs);
    expect(labelInfo.expired).toBe(false);
    expect(labelInfo.label).toBe('Expires in 89d 1h');

    const expiredInfo = computeAudioExpiryLabel(expiresAt, Date.parse(expiresAt) + 1000);
    expect(expiredInfo.expired).toBe(true);
    expect(expiredInfo.label).toMatch(/Expired/i);

    const blob = new Blob(['test-audio'], { type: 'audio/webm' });
    await saveSpeakingAudioRecording('saudio-test-1', blob, new Date().toISOString());
    const loaded = await loadSpeakingAudioRecording('saudio-test-1');
    expect(loaded?.audioId).toBe('saudio-test-1');
    expect(loaded?.mimeType).toBe('audio/webm');
  });

  it('shows teacher section breakdowns, section filters, and speaking audio expiry countdown', async () => {
    const user = userEvent.setup();
    let state = createInitialState();
    const { expiresAt } = buildSpeakingAudioExpiry(new Date().toISOString());

    const wRes = recordWritingSubmission(state, {
      prompt: state.writingPrompts[0],
      responseText: 'Clear study habits require reducing phone alerts and scheduling deep focus blocks every morning.',
      timeSpentMs: 45_000,
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    state = wRes.nextState;

    const sRes = recordSpeakingAttempt(state, {
      paragraph: state.speakingParagraphs[0],
      spokenTranscript: state.speakingParagraphs[0].paragraph,
      durationMs: 28_000,
      recognitionUsed: true,
      audioRecordingId: 'saudio-teacher-check',
      audioExpiresAt: expiresAt,
      audioMimeType: 'audio/webm',
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    state = sRes.nextState;

    render(
      <TeacherStudentReportsPanel
        state={state}
        session={{
          role: 'teacher',
          accessId: DEMO_TEACHER_ID,
          displayName: 'Demo Teacher',
          signedInAt: new Date().toISOString(),
        }}
        searchQuery=""
        onSendTeacherMessage={() => undefined}
        onSendTeacherAnnouncement={() => 0}
        onRemoveTeacherMessage={() => undefined}
      />,
    );

    await user.click(screen.getByRole('button', { name: new RegExp(DEMO_STUDENT_ID, 'i') }));

    // Grammar section filter exists
    expect(screen.getByLabelText(/Filter submitted questions by section/i)).toBeInTheDocument();

    // Writing section breakdown exists
    await user.click(screen.getByRole('button', { name: /^Writing/i }));
    expect(screen.getByRole('heading', { name: /Writing Section Breakdown/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Filter writing submissions by section/i)).toBeInTheDocument();

    // Speaking section breakdown + audio expiry countdown shown under recording
    await user.click(screen.getByRole('button', { name: /^Speaking/i }));
    expect(screen.getByRole('heading', { name: /Speaking Section Breakdown/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Filter speaking logs by section/i)).toBeInTheDocument();
    expect(screen.getByText(/Sent to teacher · Expires in/i)).toBeInTheDocument();
  });
});
