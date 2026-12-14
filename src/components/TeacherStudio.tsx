import { useEffect, useMemo, useRef, useState } from 'react';
import {
  exportQuestionsToJson,
  parseTeacherUpload,
  SAMPLE_CSV_TEMPLATE,
  type ImportParseResult,
} from '../domain/importer';
import { ACTIVE_SKILLS, SKILL_META } from '../domain/levels';
import { countAvailableByDifficulty } from '../domain/picker';
import { parseYouTubeUrl } from '../domain/youtube';
import type {
  ActiveSkill,
  Assignment,
  Difficulty,
  LanguaLabState,
  Question,
  TeacherTab,
  UserSession,
} from '../types/domain';
import { ConfirmDialog } from './ConfirmDialog';
import { ResetFiltersIcon } from './Icons';

export interface TeacherStudioProps {
  state: LanguaLabState;
  session: UserSession;
  activeTab: TeacherTab;
  searchQuery: string;
  onChangeTab: (tab: TeacherTab) => void;
  onAddQuestions: (questions: Question[]) => void;
  onUpdateQuestion: (question: Question) => void;
  onDeleteQuestion: (questionId: string) => void;
  onPublishAssignment: (assignment: Assignment) => void;
  onDeleteAssignment: (assignmentId: string) => void;
}

const TEACHER_TABS: readonly TeacherTab[] = ['distribute', 'author', 'upload', 'bank'];

export function TeacherStudio({
  state,
  session,
  activeTab,
  searchQuery,
  onChangeTab,
  onAddQuestions,
  onUpdateQuestion,
  onDeleteQuestion,
  onPublishAssignment,
  onDeleteAssignment,
}: TeacherStudioProps) {
  const [skillFilter, setSkillFilter] = useState<'all' | ActiveSkill>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | Difficulty>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'seed' | 'teacher'>('all');

  const [assignTitle, setAssignTitle] = useState('');
  const [assignDescription, setAssignDescription] = useState('');
  const [assignSkills, setAssignSkills] = useState<ActiveSkill[]>([...ACTIVE_SKILLS]);
  const [sec1Diff, setSec1Diff] = useState<Difficulty>('easy');
  const [sec2Diff, setSec2Diff] = useState<Difficulty>('medium');
  const [sec3Diff, setSec3Diff] = useState<Difficulty>('hard');
  const [sec1Count, setSec1Count] = useState(4);
  const [sec2Count, setSec2Count] = useState(4);
  const [sec3Count, setSec3Count] = useState(4);
  const [preventRepeat, setPreventRepeat] = useState(true);
  const [assignFeedback, setAssignFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Assignment | null>(null);
  const [deleteQuestionTarget, setDeleteQuestionTarget] = useState<Question | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qSkill, setQSkill] = useState<ActiveSkill>('grammar');
  const [qDifficulty, setQDifficulty] = useState<Difficulty>('easy');
  const [qPrompt, setQPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIdx, setCorrectIdx] = useState<0 | 1 | 2 | 3>(0);
  const [qExplanation, setQExplanation] = useState('');
  const [ytUrl, setYtUrl] = useState('');
  const [ytTitle, setYtTitle] = useState('');
  const [ytChannel, setYtChannel] = useState('');
  const [passageTitle, setPassageTitle] = useState('');
  const [passageTopic, setPassageTopic] = useState('');
  const [passageText, setPassageText] = useState('');
  const [authorFeedback, setAuthorFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [uploadFilename, setUploadFilename] = useState('');
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadPreview, setUploadPreview] = useState<ImportParseResult | null>(null);
  const [uploadDoneMsg, setUploadDoneMsg] = useState<string | null>(null);
  const uploadRequestSeqRef = useRef(0);
  const prevTabRef = useRef<TeacherTab>(activeTab);

  const resetAuthorForm = () => {
    setQSkill('grammar');
    setQDifficulty('easy');
    setQPrompt('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectIdx(0);
    setQExplanation('');
    setYtUrl('');
    setYtTitle('');
    setYtChannel('');
    setPassageTitle('');
    setPassageTopic('');
    setPassageText('');
  };

  useEffect(() => {
    // Clear edit state only when leaving the author tab so bank -> Edit transitions survive.
    if (prevTabRef.current === 'author' && activeTab !== 'author') {
      setEditingQuestionId(null);
      resetAuthorForm();
      setAuthorFeedback(null);
    }
    prevTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    setEditingQuestionId(null);
    resetAuthorForm();
    setAuthorFeedback(null);
  }, [session.role, session.handle, session.classroomCode, session.signedInAt]);

  const resetFilters = () => {
    setSkillFilter('all');
    setDifficultyFilter('all');
    setSourceFilter('all');
  };

  const hasActiveFilters = skillFilter !== 'all' || difficultyFilter !== 'all' || sourceFilter !== 'all';
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const bankCapacity = useMemo(
    () => countAvailableByDifficulty(state.bank, assignSkills, [], false),
    [state.bank, assignSkills],
  );

  const skillCounts = useMemo(
    () => ({
      grammar: state.bank.filter((q) => q.skill === 'grammar').length,
      vocabulary: state.bank.filter((q) => q.skill === 'vocabulary').length,
      listening: state.bank.filter((q) => q.skill === 'listening').length,
      reading: state.bank.filter((q) => q.skill === 'reading').length,
    }),
    [state.bank],
  );

  const difficultyCounts = useMemo(
    () => ({
      easy: state.bank.filter((q) => q.difficulty === 'easy').length,
      medium: state.bank.filter((q) => q.difficulty === 'medium').length,
      hard: state.bank.filter((q) => q.difficulty === 'hard').length,
    }),
    [state.bank],
  );

  const requestedByDifficulty = useMemo(() => {
    const totals: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
    totals[sec1Diff] += sec1Count;
    totals[sec2Diff] += sec2Count;
    totals[sec3Diff] += sec3Count;
    return totals;
  }, [sec1Diff, sec2Diff, sec3Diff, sec1Count, sec2Count, sec3Count]);

  const filteredBank = useMemo(() => {
    return state.bank.filter((q) => {
      if (skillFilter !== 'all' && q.skill !== skillFilter) return false;
      if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
      if (sourceFilter !== 'all' && q.source !== sourceFilter) return false;
      if (normalizedQuery) {
        const haystack = [
          q.prompt,
          q.skill,
          q.difficulty,
          q.source,
          q.explanation,
          q.youtube?.title ?? '',
          q.youtube?.channel ?? '',
          q.passage?.title ?? '',
          q.passage?.topic ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [state.bank, skillFilter, difficultyFilter, sourceFilter, normalizedQuery]);

  const filteredAssignments = useMemo(() => {
    return state.assignments.filter((a) => {
      if (skillFilter !== 'all' && !a.skills.includes(skillFilter)) return false;
      if (
        difficultyFilter !== 'all' &&
        !a.sections.some((s) => s.difficulty === difficultyFilter && s.questionCount > 0)
      ) {
        return false;
      }
      if (sourceFilter === 'teacher' && a.createdBy !== 'teacher') return false;
      if (sourceFilter === 'seed' && a.createdBy !== 'curriculum') return false;
      if (normalizedQuery) {
        const haystack = `${a.title} ${a.description} ${a.skills.join(' ')}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [state.assignments, skillFilter, difficultyFilter, sourceFilter, normalizedQuery]);

  const parsedPreviewYt = qSkill === 'listening' ? parseYouTubeUrl(ytUrl) : null;

  const handleAuthorSkillChange = (nextSkill: ActiveSkill) => {
    setQSkill(nextSkill);
    setAuthorFeedback(null);
    if (nextSkill !== 'listening') {
      setYtUrl('');
      setYtTitle('');
      setYtChannel('');
    }
    if (nextSkill !== 'reading') {
      setPassageTitle('');
      setPassageTopic('');
      setPassageText('');
    }
  };

  const handleStartEditQuestion = (question: Question) => {
    setEditingQuestionId(question.id);
    setQSkill(question.skill);
    setQDifficulty(question.difficulty);
    setQPrompt(question.prompt);
    setOptA(question.options[0]);
    setOptB(question.options[1]);
    setOptC(question.options[2]);
    setOptD(question.options[3]);
    setCorrectIdx(question.correctIndex);
    setQExplanation(question.explanation);

    if (question.skill === 'listening' && question.youtube) {
      setYtUrl(question.youtube.url);
      setYtTitle(question.youtube.title);
      setYtChannel(question.youtube.channel);
    } else {
      setYtUrl('');
      setYtTitle('');
      setYtChannel('');
    }

    if (question.skill === 'reading' && question.passage) {
      setPassageTitle(question.passage.title);
      setPassageTopic(question.passage.topic);
      setPassageText(question.passage.paragraphs.join('\n\n'));
    } else {
      setPassageTitle('');
      setPassageTopic('');
      setPassageText('');
    }

    setAuthorFeedback(null);
    onChangeTab('author');
  };

  const handleCancelEdit = () => {
    setEditingQuestionId(null);
    resetAuthorForm();
    setAuthorFeedback(null);
  };

  const handlePublishAssignment = (event: React.FormEvent) => {
    event.preventDefault();
    if (!assignTitle.trim()) {
      setAssignFeedback({ ok: false, text: 'Enter an assignment title before publishing.' });
      return;
    }
    if (assignSkills.length === 0) {
      setAssignFeedback({ ok: false, text: 'Select at least one skill to distribute.' });
      return;
    }
    if (sec1Count + sec2Count + sec3Count <= 0) {
      setAssignFeedback({ ok: false, text: 'Total questions across the 3 sections must be at least 1.' });
      return;
    }

    const newAssignment: Assignment = {
      id: `teacher-assign-${Date.now()}`,
      title: assignTitle.trim(),
      description:
        assignDescription.trim() ||
        `Teacher-published 3-section assignment (${sec1Count} ${sec1Diff}, ${sec2Count} ${sec2Diff}, ${sec3Count} ${sec3Diff}).`,
      skills: assignSkills,
      sections: [
        { sectionNumber: 1, label: 'Section 1', difficulty: sec1Diff, questionCount: sec1Count },
        { sectionNumber: 2, label: 'Section 2', difficulty: sec2Diff, questionCount: sec2Count },
        { sectionNumber: 3, label: 'Section 3', difficulty: sec3Diff, questionCount: sec3Count },
      ],
      createdBy: 'teacher',
      createdAt: new Date().toISOString(),
      preventRepeat,
    };

    onPublishAssignment(newAssignment);
    setAssignTitle('');
    setAssignDescription('');
    setAssignFeedback({
      ok: true,
      text: `Published "${newAssignment.title}" to Student Classwork across 3 difficulty sections.`,
    });
  };

  const handleSaveQuestion = (event: React.FormEvent) => {
    event.preventDefault();
    setAuthorFeedback(null);

    if (qPrompt.trim().length < 5) {
      setAuthorFeedback({ ok: false, text: 'Question prompt must be at least 5 characters.' });
      return;
    }

    const options = [optA.trim(), optB.trim(), optC.trim(), optD.trim()];
    if (options.some((o) => !o)) {
      setAuthorFeedback({ ok: false, text: 'Fill in all four MCQ options (A, B, C, D).' });
      return;
    }

    let youtubePayload: Question['youtube'];
    if (qSkill === 'listening') {
      const parsed = parseYouTubeUrl(ytUrl);
      if (!parsed) {
        setAuthorFeedback({
          ok: false,
          text: 'Listening questions require a valid YouTube watch or share URL (youtube.com or youtu.be).',
        });
        return;
      }
      youtubePayload = {
        url: parsed.watchUrl,
        videoId: parsed.videoId,
        title: ytTitle.trim() || 'Teacher Listening Video',
        channel: ytChannel.trim() || 'YouTube Lesson',
      };
    }

    let readingPayload: { passageId: string; passage: NonNullable<Question['passage']> } | undefined;
    if (qSkill === 'reading') {
      const paragraphs = passageText
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (paragraphs.length === 0) {
        setAuthorFeedback({
          ok: false,
          text: 'Reading questions require at least one paragraph in the reading passage field.',
        });
        return;
      }
      const existingEditing = editingQuestionId
        ? state.bank.find((q) => q.id === editingQuestionId)
        : undefined;
      const pid = existingEditing?.passageId || `teacher-pass-${Date.now()}`;
      readingPayload = {
        passageId: pid,
        passage: {
          id: pid,
          title: passageTitle.trim() || 'Teacher Reading Passage',
          topic: passageTopic.trim() || 'Classroom Reading',
          paragraphs,
        },
      };
    }

    if (editingQuestionId !== null) {
      const existing = state.bank.find((q) => q.id === editingQuestionId);
      if (!existing) {
        setEditingQuestionId(null);
        resetAuthorForm();
        setAuthorFeedback({
          ok: false,
          text: 'The selected question could not be found in the bank.',
        });
        return;
      }

      const updated: Question = {
        id: existing.id,
        skill: qSkill,
        difficulty: qDifficulty,
        prompt: qPrompt.trim(),
        options: [options[0], options[1], options[2], options[3]],
        correctIndex: correctIdx,
        explanation: qExplanation.trim() || 'Review the core concept covered by this question.',
        source: existing.source,
        createdAt: existing.createdAt,
        ...(youtubePayload ? { youtube: youtubePayload } : {}),
        ...(readingPayload ? readingPayload : {}),
      };

      onUpdateQuestion(updated);
      setEditingQuestionId(null);
      resetAuthorForm();
      setAuthorFeedback({
        ok: true,
        text: `Updated ${qSkill} (${qDifficulty}) question in the bank.`,
      });
      return;
    }

    const question: Question = {
      id: `teacher-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      skill: qSkill,
      difficulty: qDifficulty,
      prompt: qPrompt.trim(),
      options: [options[0], options[1], options[2], options[3]],
      correctIndex: correctIdx,
      explanation: qExplanation.trim() || 'Review the core concept covered by this question.',
      source: 'teacher',
      createdAt: new Date().toISOString(),
      ...(youtubePayload ? { youtube: youtubePayload } : {}),
      ...(readingPayload ? readingPayload : {}),
    };

    onAddQuestions([question]);
    resetAuthorForm();
    setAuthorFeedback({
      ok: true,
      text: `Added ${qSkill} (${qDifficulty}) question to the bank. It is ready for 3-section distribution.`,
    });
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = event.currentTarget;
    const file = inputEl.files?.[0];
    setUploadDoneMsg(null);
    setUploadError(null);
    if (!file) return;

    const requestId = ++uploadRequestSeqRef.current;
    setUploadFilename(file.name);
    setUploadPreview(null);
    setUploadLoading(true);

    try {
      const content = await file.text();
      if (uploadRequestSeqRef.current !== requestId) return;
      const parsed = parseTeacherUpload(file.name, content);
      setUploadPreview(parsed);
      if (parsed.validQuestions.length === 0) {
        setUploadError(
          parsed.errors[0]?.reason
            ? `No valid questions were found in "${file.name}" (${parsed.errors[0].reason}).`
            : `No valid questions were found in "${file.name}".`,
        );
      }
    } catch (err) {
      if (uploadRequestSeqRef.current !== requestId) return;
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      setUploadError(
        `Could not read "${file.name}"${detail}. Check that it is an accessible UTF-8 CSV or JSON file and try again.`,
      );
      setUploadPreview(null);
    } finally {
      if (uploadRequestSeqRef.current === requestId) {
        setUploadLoading(false);
      }
      inputEl.value = '';
    }
  };

  const handleCommitUpload = () => {
    if (!uploadPreview || uploadPreview.validQuestions.length === 0) return;
    onAddQuestions(uploadPreview.validQuestions);
    setUploadDoneMsg(
      `Imported ${uploadPreview.validQuestions.length} valid question(s) into the LanguaLab bank.`,
    );
    setUploadError(null);
    setUploadPreview(null);
    setUploadFilename('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleTabKeyDown = (event: React.KeyboardEvent, current: TeacherTab) => {
    const idx = TEACHER_TABS.indexOf(current);
    let nextIdx = idx;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % TEACHER_TABS.length;
    else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + TEACHER_TABS.length) % TEACHER_TABS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = TEACHER_TABS.length - 1;
    else return;
    event.preventDefault();
    const nextTab = TEACHER_TABS[nextIdx];
    onChangeTab(nextTab);
    document.getElementById(`t-tab-${nextTab}`)?.focus();
  };

  const downloadTextFile = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const isEditing = editingQuestionId !== null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="page-header-row">
        <div className="page-title-block">
          <h1>Teacher Studio</h1>
          <p className="page-subtitle">
            {state.classroomName} ({session.classroomCode}) · {state.bank.length} bank questions
          </p>
        </div>

        <div className="page-filters" role="group" aria-label="Filter teacher studio">
          <label className="filter-pill-wrap" htmlFor="teacher-filter-skill">
            <span className="filter-pill-prefix">Skill:</span>
            <select
              id="teacher-filter-skill"
              className="filter-pill-select"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value as 'all' | ActiveSkill)}
            >
              <option value="all">All</option>
              <option value="grammar">Grammar</option>
              <option value="vocabulary">Vocabulary</option>
              <option value="listening">Listening</option>
              <option value="reading">Reading</option>
            </select>
          </label>

          <label className="filter-pill-wrap" htmlFor="teacher-filter-difficulty">
            <span className="filter-pill-prefix">Difficulty:</span>
            <select
              id="teacher-filter-difficulty"
              className="filter-pill-select"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as 'all' | Difficulty)}
            >
              <option value="all">All</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>

          <label className="filter-pill-wrap" htmlFor="teacher-filter-source">
            <span className="filter-pill-prefix">Source:</span>
            <select
              id="teacher-filter-source"
              className="filter-pill-select"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | 'seed' | 'teacher')}
            >
              <option value="all">All</option>
              <option value="seed">Core Seed</option>
              <option value="teacher">Teacher</option>
            </select>
          </label>

          <button
            type="button"
            className="filter-reset-btn"
            aria-label="Reset teacher filters"
            title="Reset filters"
            onClick={resetFilters}
          >
            <ResetFiltersIcon size={17} />
          </button>
        </div>
      </div>

      <div className="bento-top-pair" aria-label="Classroom question bank summary">
        <article className="bento-card">
          <div className="bento-card-head">
            <h2 className="bento-card-title">Bank Skill Distribution</h2>
            <span className="status-tag status-tag-neutral">{state.bank.length} Qs</span>
          </div>
          <div className="responsive-two-col">
            <div className="section-pill-row">
              <span>Grammar</span>
              <strong>{skillCounts.grammar}</strong>
            </div>
            <div className="section-pill-row">
              <span>Vocabulary</span>
              <strong>{skillCounts.vocabulary}</strong>
            </div>
            <div className="section-pill-row">
              <span>Listening</span>
              <strong>{skillCounts.listening}</strong>
            </div>
            <div className="section-pill-row">
              <span>Reading</span>
              <strong>{skillCounts.reading}</strong>
            </div>
          </div>
        </article>

        <article className="bento-card">
          <div className="bento-card-head">
            <h2 className="bento-card-title">3-Section Pool Capacity</h2>
            <span className="status-tag status-tag-passed">{state.assignments.length} Tests</span>
          </div>
          <ul className="section-breakdown-list">
            <li className="section-pill-row">
              <span>Section 1 (Easy)</span>
              <strong>{difficultyCounts.easy} Qs</strong>
            </li>
            <li className="section-pill-row">
              <span>Section 2 (Medium)</span>
              <strong>{difficultyCounts.medium} Qs</strong>
            </li>
            <li className="section-pill-row">
              <span>Section 3 (Hard)</span>
              <strong>{difficultyCounts.hard} Qs</strong>
            </li>
          </ul>
        </article>
      </div>

      <section className="panel-card" aria-label="Teacher Classroom Studio Workspace">
        <div className="tablist-bar" role="tablist" aria-label="Teacher Classroom Sections">
          <button
            type="button"
            role="tab"
            id="t-tab-distribute"
            aria-controls="t-panel-distribute"
            className="tab-btn"
            aria-selected={activeTab === 'distribute'}
            tabIndex={activeTab === 'distribute' ? 0 : -1}
            onKeyDown={(e) => handleTabKeyDown(e, 'distribute')}
            onClick={() => onChangeTab('distribute')}
          >
            3-Section Distribution
          </button>
          <button
            type="button"
            role="tab"
            id="t-tab-author"
            aria-controls="t-panel-author"
            className="tab-btn"
            aria-selected={activeTab === 'author'}
            tabIndex={activeTab === 'author' ? 0 : -1}
            onKeyDown={(e) => handleTabKeyDown(e, 'author')}
            onClick={() => onChangeTab('author')}
          >
            {isEditing ? 'Edit Question' : 'Set Question'}
          </button>
          <button
            type="button"
            role="tab"
            id="t-tab-upload"
            aria-controls="t-panel-upload"
            className="tab-btn"
            aria-selected={activeTab === 'upload'}
            tabIndex={activeTab === 'upload' ? 0 : -1}
            onKeyDown={(e) => handleTabKeyDown(e, 'upload')}
            onClick={() => onChangeTab('upload')}
          >
            Bulk Upload (CSV / JSON)
          </button>
          <button
            type="button"
            role="tab"
            id="t-tab-bank"
            aria-controls="t-panel-bank"
            className="tab-btn"
            aria-selected={activeTab === 'bank'}
            tabIndex={activeTab === 'bank' ? 0 : -1}
            onKeyDown={(e) => handleTabKeyDown(e, 'bank')}
            onClick={() => onChangeTab('bank')}
          >
            Question Bank ({state.bank.length})
          </button>
        </div>

        {activeTab === 'distribute' && (
          <div id="t-panel-distribute" role="tabpanel" aria-labelledby="t-tab-distribute" className="teacher-grid">
            <form
              onSubmit={handlePublishAssignment}
              data-teacher-editor="true"
              style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
            >
              <h2>Distribute Questions Across 3 Sections</h2>
              <p className="muted-copy">
                Allocate question counts across 3 difficulty sections and publish directly to your students.
              </p>

              <div className="field-group">
                <label htmlFor="teacher-assign-title">Assignment Title</label>
                <input
                  id="teacher-assign-title"
                  type="text"
                  className="field-control"
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  placeholder="e.g., Week 4 Grammar & Reading Check"
                  required
                />
              </div>

              <div className="field-group">
                <label htmlFor="teacher-assign-desc">Instructions for Students</label>
                <textarea
                  id="teacher-assign-desc"
                  className="field-control"
                  style={{ minBlockSize: '80px' }}
                  value={assignDescription}
                  onChange={(e) => setAssignDescription(e.target.value)}
                  placeholder="Optional guidance or grading expectations"
                />
              </div>

              <fieldset
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-control)',
                  padding: '14px',
                }}
              >
                <legend style={{ fontWeight: 700, padding: '0 6px' }}>Skills Included</legend>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                  {ACTIVE_SKILLS.map((skill) => (
                    <label
                      key={skill}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        minBlockSize: '44px',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={assignSkills.includes(skill)}
                        onChange={() =>
                          setAssignSkills((prev) =>
                            prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill],
                          )
                        }
                        style={{ inlineSize: '1.05rem', blockSize: '1.05rem', accentColor: 'var(--accent-lime)' }}
                      />
                      <span>{SKILL_META[skill].label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {[
                {
                  num: 1,
                  diff: sec1Diff,
                  setDiff: setSec1Diff,
                  count: sec1Count,
                  setCount: setSec1Count,
                },
                {
                  num: 2,
                  diff: sec2Diff,
                  setDiff: setSec2Diff,
                  count: sec2Count,
                  setCount: setSec2Count,
                },
                {
                  num: 3,
                  diff: sec3Diff,
                  setDiff: setSec3Diff,
                  count: sec3Count,
                  setCount: setSec3Count,
                },
              ].map((sec) => {
                const maxAvail = bankCapacity[sec.diff].total;
                const combinedRequested = requestedByDifficulty[sec.diff];
                const overCap = combinedRequested > maxAvail;
                return (
                  <div
                    key={sec.num}
                    className="responsive-two-col"
                    style={{
                      padding: '14px',
                      borderRadius: 'var(--radius-control)',
                      background: 'var(--bg-card-hover)',
                      border: `1px solid ${overCap ? 'var(--accent-orange)' : 'var(--border-subtle)'}`,
                    }}
                  >
                    <div className="field-group">
                      <label htmlFor={`t-sec-${sec.num}-diff`}>Section {sec.num} Difficulty</label>
                      <select
                        id={`t-sec-${sec.num}-diff`}
                        className="field-control"
                        value={sec.diff}
                        onChange={(e) => sec.setDiff(e.target.value as Difficulty)}
                      >
                        <option value="easy">Easy (Bank: {bankCapacity.easy.total})</option>
                        <option value="medium">Medium (Bank: {bankCapacity.medium.total})</option>
                        <option value="hard">Hard (Bank: {bankCapacity.hard.total})</option>
                      </select>
                    </div>
                    <div className="field-group">
                      <label htmlFor={`t-sec-${sec.num}-count`}>Section {sec.num} Questions</label>
                      <input
                        id={`t-sec-${sec.num}-count`}
                        type="number"
                        min={0}
                        max={200}
                        className="field-control"
                        value={sec.count}
                        onChange={(e) => sec.setCount(Math.max(0, Number(e.target.value) || 0))}
                      />
                    </div>
                    {overCap && (
                      <p
                        style={{
                          gridColumn: '1 / -1',
                          color: 'var(--accent-orange-text)',
                          fontSize: '0.84rem',
                          fontWeight: 600,
                        }}
                      >
                        Total {sec.diff} questions requested across sections ({combinedRequested}) exceeds the{' '}
                        {maxAvail} matching {sec.diff} question(s) currently in the bank. Upload more questions later
                        or lower the count.
                      </p>
                    )}
                  </div>
                );
              })}

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  minBlockSize: '44px',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={preventRepeat}
                  onChange={(e) => setPreventRepeat(e.target.checked)}
                  style={{ inlineSize: '1.1rem', blockSize: '1.1rem', accentColor: 'var(--accent-lime)' }}
                />
                <span>Enforce zero repetition across student attempts</span>
              </label>

              {assignFeedback && (
                <p
                  role="status"
                  className={assignFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}
                >
                  {assignFeedback.text}
                </p>
              )}

              <div>
                <button type="submit" className="btn btn-primary">
                  Publish 3-Section Assignment ({sec1Count + sec2Count + sec3Count} Total Qs)
                </button>
              </div>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <h2>Active Classroom Assignments ({filteredAssignments.length})</h2>
              <p className="muted-copy">
                Students see published assignments immediately on their Home screen.
              </p>

              {filteredAssignments.length === 0 ? (
                <div className="empty-state-box">
                  <h3>No Assignments Match Current Filters</h3>
                  <p className="muted-copy">
                    Adjust your search query or header filter pills to view distributed assignments.
                  </p>
                  {hasActiveFilters && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                filteredAssignments.map((a) => (
                  <article
                    key={a.id}
                    style={{
                      padding: '16px',
                      borderRadius: 'var(--radius-tile)',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-card-hover)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <strong>{a.title}</strong>
                      <span className="meta-label">
                        {a.createdBy === 'teacher' ? 'Teacher Created' : 'Core Lab'}
                      </span>
                    </div>
                    <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
                      {a.sections.map((s) => `Sec ${s.sectionNumber}: ${s.questionCount} ${s.difficulty}`).join(' | ')}
                    </p>
                    {a.createdBy === 'teacher' && (
                      <div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setDeleteTarget(a)}
                        >
                          Remove Assignment
                        </button>
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'author' && (
          <div id="t-panel-author" role="tabpanel" aria-labelledby="t-tab-author">
            <form
              onSubmit={handleSaveQuestion}
              data-teacher-editor="true"
              style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '760px' }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}
              >
                <h2>{isEditing ? 'Edit Bank Question' : 'Add Individual Question to Bank'}</h2>
                {isEditing && (
                  <span className="status-tag status-tag-neutral">Editing {editingQuestionId}</span>
                )}
              </div>
              <p className="muted-copy">
                Questions route automatically into Section 1 (Easy), Section 2 (Medium), or Section 3 (Hard).
              </p>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
                  gap: '14px',
                }}
              >
                <div className="field-group">
                  <label htmlFor="author-skill">Skill Module</label>
                  <select
                    id="author-skill"
                    className="field-control"
                    value={qSkill}
                    onChange={(e) => handleAuthorSkillChange(e.target.value as ActiveSkill)}
                  >
                    <option value="grammar">Grammar (MCQ)</option>
                    <option value="vocabulary">Vocabulary (MCQ)</option>
                    <option value="listening">Listening (YouTube Video + MCQ)</option>
                    <option value="reading">Reading (Paragraphs + MCQ)</option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="author-diff">Difficulty &amp; Target Section</label>
                  <select
                    id="author-diff"
                    className="field-control"
                    value={qDifficulty}
                    onChange={(e) => setQDifficulty(e.target.value as Difficulty)}
                  >
                    <option value="easy">Easy (Section 1)</option>
                    <option value="medium">Medium (Section 2)</option>
                    <option value="hard">Hard (Section 3)</option>
                  </select>
                </div>
              </div>

              {qSkill === 'listening' && (
                <div
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-tile)',
                    background: 'var(--bg-card-hover)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                  }}
                >
                  <h3>YouTube Video Source</h3>
                  <div className="field-group">
                    <label htmlFor="author-yt-url">YouTube Video URL</label>
                    <span className="field-hint">Example: https://www.youtube.com/watch?v=XakoA2D0Okw</span>
                    <input
                      id="author-yt-url"
                      type="url"
                      className="field-control"
                      value={ytUrl}
                      onChange={(e) => setYtUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      required
                    />
                  </div>
                  <div className="responsive-two-col">
                    <div className="field-group">
                      <label htmlFor="author-yt-title">Video Title</label>
                      <input
                        id="author-yt-title"
                        type="text"
                        className="field-control"
                        value={ytTitle}
                        onChange={(e) => setYtTitle(e.target.value)}
                        placeholder="e.g., TED-Ed Pronoun Lesson"
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="author-yt-channel">Channel Name</label>
                      <input
                        id="author-yt-channel"
                        type="text"
                        className="field-control"
                        value={ytChannel}
                        onChange={(e) => setYtChannel(e.target.value)}
                        placeholder="e.g., TED-Ed"
                      />
                    </div>
                  </div>
                  {parsedPreviewYt && (
                    <p className="muted-copy" style={{ color: 'var(--accent-lime-text)', fontWeight: 600 }}>
                      Verified YouTube ID: {parsedPreviewYt.videoId}
                    </p>
                  )}
                </div>
              )}

              {qSkill === 'reading' && (
                <div
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-tile)',
                    background: 'var(--bg-card-hover)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                  }}
                >
                  <h3>Reading Passage Paragraphs</h3>
                  <div className="responsive-two-col">
                    <div className="field-group">
                      <label htmlFor="author-pass-title">Passage Title</label>
                      <input
                        id="author-pass-title"
                        type="text"
                        className="field-control"
                        value={passageTitle}
                        onChange={(e) => setPassageTitle(e.target.value)}
                        placeholder="e.g., History of Printing"
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="author-pass-topic">Topic Label</label>
                      <input
                        id="author-pass-topic"
                        type="text"
                        className="field-control"
                        value={passageTopic}
                        onChange={(e) => setPassageTopic(e.target.value)}
                        placeholder="e.g., Cultural History"
                      />
                    </div>
                  </div>
                  <div className="field-group">
                    <label htmlFor="author-pass-text">Paragraphs (separate paragraphs with a blank line)</label>
                    <textarea
                      id="author-pass-text"
                      className="field-control"
                      value={passageText}
                      onChange={(e) => setPassageText(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}

              <div className="field-group">
                <label htmlFor="author-question-prompt">Question Prompt</label>
                <textarea
                  id="author-question-prompt"
                  className="field-control"
                  style={{ minBlockSize: '84px' }}
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                  required
                />
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))',
                  gap: '14px',
                }}
              >
                <div className="field-group">
                  <label htmlFor="author-opt-a">Option A</label>
                  <input
                    id="author-opt-a"
                    type="text"
                    className="field-control"
                    value={optA}
                    onChange={(e) => setOptA(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="author-opt-b">Option B</label>
                  <input
                    id="author-opt-b"
                    type="text"
                    className="field-control"
                    value={optB}
                    onChange={(e) => setOptB(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="author-opt-c">Option C</label>
                  <input
                    id="author-opt-c"
                    type="text"
                    className="field-control"
                    value={optC}
                    onChange={(e) => setOptC(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="author-opt-d">Option D</label>
                  <input
                    id="author-opt-d"
                    type="text"
                    className="field-control"
                    value={optD}
                    onChange={(e) => setOptD(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="responsive-split-col">
                <div className="field-group">
                  <label htmlFor="author-correct">Correct Option</label>
                  <select
                    id="author-correct"
                    className="field-control"
                    value={correctIdx}
                    onChange={(e) => setCorrectIdx(Number(e.target.value) as 0 | 1 | 2 | 3)}
                  >
                    <option value={0}>Option A</option>
                    <option value={1}>Option B</option>
                    <option value={2}>Option C</option>
                    <option value={3}>Option D</option>
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="author-expl">Explanation (shown in Mistake Vault)</label>
                  <input
                    id="author-expl"
                    type="text"
                    className="field-control"
                    value={qExplanation}
                    onChange={(e) => setQExplanation(e.target.value)}
                    placeholder="Concise explanation why the correct choice works"
                  />
                </div>
              </div>

              {authorFeedback && (
                <p
                  role="status"
                  className={authorFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}
                >
                  {authorFeedback.text}
                </p>
              )}

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button type="submit" className="btn btn-primary">
                  {isEditing ? 'Save Question Changes' : 'Save Question to Bank'}
                </button>
                {isEditing && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleCancelEdit}
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        {activeTab === 'upload' && (
          <div
            id="t-panel-upload"
            role="tabpanel"
            aria-labelledby="t-tab-upload"
            data-teacher-editor="true"
            style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
          >
            <h2>Bulk Upload Questions (CSV or JSON)</h2>
            <p className="muted-copy">
              Upload spreadsheet packs exported as CSV or JSON to expand your 3-section question bank at any time.
            </p>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => downloadTextFile('langualab-template.csv', SAMPLE_CSV_TEMPLATE, 'text/csv')}
              >
                Download CSV Template
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  downloadTextFile(
                    'langualab-bank-export.json',
                    exportQuestionsToJson(state.bank),
                    'application/json',
                  )
                }
              >
                Export Current Bank ({state.bank.length} Qs)
              </button>
            </div>

            <div className="field-group" style={{ width: '100%', maxWidth: '460px' }}>
              <label htmlFor="bulk-file-input">Select CSV or JSON Question File</label>
              <input
                ref={fileInputRef}
                id="bulk-file-input"
                type="file"
                accept=".csv,.json"
                className="field-control"
                disabled={uploadLoading}
                onChange={handleFileUpload}
              />
            </div>

            {uploadLoading && (
              <div role="status" aria-live="polite" aria-busy="true" className="empty-state-box">
                <strong>Reading and validating {uploadFilename}...</strong>
                <p className="muted-copy">
                  Parsing rows and verifying skills, difficulty tiers, options, and YouTube or reading payloads.
                </p>
              </div>
            )}

            {uploadError && (
              <div
                role="alert"
                className="alert-inline-error"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  <strong>Upload Error:</strong> {uploadError}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setUploadError(null);
                    setUploadPreview(null);
                    setUploadFilename('');
                  }}
                >
                  Clear
                </button>
              </div>
            )}

            {uploadDoneMsg && (
              <p role="status" className="alert-inline-pass">
                {uploadDoneMsg}
              </p>
            )}

            {!uploadLoading && !uploadError && !uploadPreview && !uploadDoneMsg && (
              <div className="empty-state-box">
                <h3>No Question File Queued</h3>
                <p className="muted-copy">
                  Select a CSV or JSON file above to preview and validate rows before adding them to the classroom bank.
                </p>
              </div>
            )}

            {uploadPreview && (
              <div
                style={{
                  padding: '16px',
                  borderRadius: 'var(--radius-tile)',
                  background: 'var(--bg-card-hover)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <h3>Import Validation Summary: {uploadFilename}</h3>
                <p>
                  Valid questions ready: <strong>{uploadPreview.validQuestions.length}</strong> · Rows with errors:{' '}
                  <strong
                    style={{
                      color: uploadPreview.errors.length > 0 ? 'var(--accent-orange-text)' : 'inherit',
                    }}
                  >
                    {uploadPreview.errors.length}
                  </strong>
                </p>

                {uploadPreview.errors.length > 0 && (
                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: '1.2rem',
                      color: 'var(--accent-orange-text)',
                      fontSize: '0.88rem',
                    }}
                  >
                    {uploadPreview.errors.map((err, i) => (
                      <li key={i}>
                        Row {err.rowNumber}: {err.reason}
                      </li>
                    ))}
                  </ul>
                )}

                {uploadPreview.validQuestions.length > 0 && (
                  <>
                    <div className="data-table-wrap" tabIndex={0} role="region" aria-label="Upload preview table">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">Skill</th>
                            <th scope="col">Difficulty</th>
                            <th scope="col">Prompt</th>
                          </tr>
                        </thead>
                        <tbody>
                          {uploadPreview.validQuestions.slice(0, 5).map((q) => (
                            <tr key={q.id}>
                              <td>{SKILL_META[q.skill].label}</td>
                              <td>{q.difficulty}</td>
                              <td>{q.prompt}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-primary" onClick={handleCommitUpload}>
                        Import {uploadPreview.validQuestions.length} Valid Question(s)
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                          setUploadError(null);
                          setUploadPreview(null);
                          setUploadFilename('');
                        }}
                      >
                        Clear
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'bank' && (
          <div
            id="t-panel-bank"
            role="tabpanel"
            aria-labelledby="t-tab-bank"
            style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
          >
            {filteredBank.length === 0 ? (
              <div className="empty-state-box">
                <h3>No Questions Match Current Filters</h3>
                <p className="muted-copy">
                  Switch the search or header filters above, or add new questions in Set Question or Bulk Upload.
                </p>
                {hasActiveFilters && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <div
                className="data-table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Classroom question bank table"
              >
                <table className="data-table">
                  <caption>
                    Showing {filteredBank.length} question(s) in the classroom bank
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Skill</th>
                      <th scope="col">Difficulty</th>
                      <th scope="col">Prompt &amp; Media</th>
                      <th scope="col">Source &amp; Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBank.map((q) => (
                      <tr key={q.id}>
                        <td>{SKILL_META[q.skill].label}</td>
                        <td>
                          {q.difficulty} (Sec {q.difficulty === 'easy' ? 1 : q.difficulty === 'medium' ? 2 : 3})
                        </td>
                        <td>
                          <div>{q.prompt}</div>
                          {q.youtube && (
                            <div className="muted-copy" style={{ fontSize: '0.8rem', marginTop: '4px' }}>
                              YouTube: {q.youtube.title}
                            </div>
                          )}
                          {q.passage && (
                            <div className="muted-copy" style={{ fontSize: '0.8rem', marginTop: '4px' }}>
                              Passage: {q.passage.title} ({q.passage.paragraphs.length} paragraphs)
                            </div>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span className="meta-label">
                              {q.source === 'teacher' ? 'Teacher' : 'Core Seed'}
                            </span>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleStartEditQuestion(q)}
                            >
                              Edit
                            </button>
                            {q.source === 'teacher' && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setDeleteQuestionTarget(q)}
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove teacher assignment?"
        confirmLabel="Remove Assignment"
        cancelLabel="Keep Assignment"
        confirmTone="mistake"
        onConfirm={() => {
          if (deleteTarget) onDeleteAssignment(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      >
        <p className="muted-copy">
          Are you sure you want to remove <strong>{deleteTarget?.title}</strong>? Past mistake records remain saved in the Mistake Vault.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(deleteQuestionTarget)}
        title="Delete teacher question from bank?"
        confirmLabel="Delete Question"
        cancelLabel="Keep Question"
        confirmTone="mistake"
        onConfirm={() => {
          if (deleteQuestionTarget) onDeleteQuestion(deleteQuestionTarget.id);
          setDeleteQuestionTarget(null);
        }}
        onCancel={() => setDeleteQuestionTarget(null)}
      >
        <p className="muted-copy">
          Remove "{deleteQuestionTarget?.prompt.slice(0, 90)}" from the question bank? Existing past mistake records stay preserved.
        </p>
      </ConfirmDialog>
    </div>
  );
}
