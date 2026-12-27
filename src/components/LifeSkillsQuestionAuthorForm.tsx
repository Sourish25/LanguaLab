import { useEffect, useState } from 'react';
import {
  addCustomLifeSkillsQuestion,
  getLifeSkillSectionsByCategory,
  LIFE_SKILL_CATEGORIES,
  LIFE_SKILL_SECTIONS,
  type CustomLifeSkillQuestion,
  type LifeSkillCategoryId,
  type LifeSkillSectionId,
} from '../data/lifeSkills';
import { playSound } from '../domain/soundFx';
import type { Difficulty } from '../types/domain';

export interface LifeSkillsQuestionAuthorFormProps {
  isAdminMode: boolean;
  teacherId: string;
  teacherName: string;
  initialCategory?: LifeSkillCategoryId | null;
  onCreated?: (item: CustomLifeSkillQuestion) => void;
}

export function LifeSkillsQuestionAuthorForm({
  isAdminMode,
  teacherId,
  teacherName,
  initialCategory = null,
  onCreated,
}: LifeSkillsQuestionAuthorFormProps) {
  const activeCatMeta = initialCategory
    ? LIFE_SKILL_CATEGORIES.find((c) => c.id === initialCategory) ?? null
    : null;
  const [sectionId, setSectionId] = useState<LifeSkillSectionId | ''>(
    () => (activeCatMeta ? activeCatMeta.sectionIds[0] : ''),
  );

  useEffect(() => {
    if (activeCatMeta) {
      setSectionId(activeCatMeta.sectionIds[0]);
    } else {
      setSectionId('');
    }
  }, [activeCatMeta]);
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [scenario, setScenario] = useState('');
  const [prompt, setPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIndex, setCorrectIndex] = useState<0 | 1 | 2 | 3>(0);
  const [explanation, setExplanation] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (!sectionId) {
      playSound('error');
      setFeedback({ ok: false, text: 'Select a Life Skills section before saving.' });
      return;
    }
    if (scenario.trim().length < 10) {
      playSound('error');
      setFeedback({ ok: false, text: 'Enter a realistic scenario (at least 10 characters).' });
      return;
    }
    if (prompt.trim().length < 5) {
      playSound('error');
      setFeedback({ ok: false, text: 'Enter a question prompt (at least 5 characters).' });
      return;
    }
    const opts = [optA.trim(), optB.trim(), optC.trim(), optD.trim()];
    if (opts.some((o) => !o)) {
      playSound('error');
      setFeedback({ ok: false, text: 'Fill in all four MCQ options (A, B, C, D).' });
      return;
    }

    const created = addCustomLifeSkillsQuestion({
      sectionId,
      difficulty,
      scenario: scenario.trim(),
      prompt: prompt.trim(),
      options: [opts[0], opts[1], opts[2], opts[3]],
      correctIndex,
      explanation: explanation.trim() || 'Review the core life skill principle illustrated in this scenario.',
      source: isAdminMode ? 'clsl' : 'teacher',
      ...(isAdminMode
        ? { teacherName: 'CLSL' }
        : { teacherId, teacherName }),
    });

    playSound('success');
    const secLabel = LIFE_SKILL_SECTIONS.find((s) => s.id === sectionId)?.label ?? 'Life Skills';
    setSectionId(activeCatMeta ? activeCatMeta.sectionIds[0] : '');
    setScenario('');
    setPrompt('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectIndex(0);
    setExplanation('');
    setFeedback({
      ok: true,
      text: isAdminMode
        ? `Added default CLSL Life Skills question to ${secLabel} (visible to all students).`
        : `Added Life Skills question to ${secLabel} (visible to your students only).`,
    });
    onCreated?.(created);
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-teacher-editor="true"
      style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '760px' }}
    >
      <div>
        <h2>{activeCatMeta ? `Add ${activeCatMeta.label} Question` : 'Add Life Skills Question'}</h2>
        <p className="muted-copy">
          {activeCatMeta
            ? `Create a scenario-based MCQ inside ${activeCatMeta.label} (${getLifeSkillSectionsByCategory(activeCatMeta.id).map((s) => s.label).join(', ')}).`
            : 'Create a scenario-based MCQ inside Thinking, Feeling, or Collaborating (9 Life Skills sections).'}
        </p>
      </div>

      <div className="responsive-two-col">
        <div className="field-group">
          <label htmlFor="author-ls-diff">Difficulty Category</label>
          <select
            id="author-ls-diff"
            className="field-control"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as Difficulty)}
          >
            <option value="easy">Foundational</option>
            <option value="medium">Independent</option>
            <option value="hard">Proficient</option>
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="author-ls-section">Life Skills Section (Required)</label>
          <select
            id="author-ls-section"
            className="field-control"
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value as LifeSkillSectionId | '')}
            required
          >
            <option value="">Select a Life Skills section...</option>
            {LIFE_SKILL_CATEGORIES.map((cat) => (
              <optgroup key={cat.id} label={cat.label}>
                {getLifeSkillSectionsByCategory(cat.id).map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>

      <div className="field-group">
        <label htmlFor="author-ls-scenario">Scenario</label>
        <textarea
          id="author-ls-scenario"
          className="field-control"
          style={{ minBlockSize: '84px' }}
          value={scenario}
          onChange={(e) => setScenario(e.target.value)}
          placeholder="Describe a real-world study, workplace, or communication situation..."
          required
        />
      </div>

      <div className="field-group">
        <label htmlFor="author-ls-prompt">Question Prompt</label>
        <input
          id="author-ls-prompt"
          type="text"
          className="field-control"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="e.g., What is the strongest first step to resolve this issue?"
          required
        />
      </div>

      <div className="responsive-two-col">
        <div className="field-group">
          <label htmlFor="author-ls-opt-a">Option A</label>
          <input id="author-ls-opt-a" type="text" className="field-control" value={optA} onChange={(e) => setOptA(e.target.value)} required />
        </div>
        <div className="field-group">
          <label htmlFor="author-ls-opt-b">Option B</label>
          <input id="author-ls-opt-b" type="text" className="field-control" value={optB} onChange={(e) => setOptB(e.target.value)} required />
        </div>
        <div className="field-group">
          <label htmlFor="author-ls-opt-c">Option C</label>
          <input id="author-ls-opt-c" type="text" className="field-control" value={optC} onChange={(e) => setOptC(e.target.value)} required />
        </div>
        <div className="field-group">
          <label htmlFor="author-ls-opt-d">Option D</label>
          <input id="author-ls-opt-d" type="text" className="field-control" value={optD} onChange={(e) => setOptD(e.target.value)} required />
        </div>
      </div>

      <div className="responsive-two-col">
        <div className="field-group">
          <label htmlFor="author-ls-correct">Correct Option</label>
          <select
            id="author-ls-correct"
            className="field-control"
            value={correctIndex}
            onChange={(e) => setCorrectIndex(Number(e.target.value) as 0 | 1 | 2 | 3)}
          >
            <option value={0}>Option A</option>
            <option value={1}>Option B</option>
            <option value={2}>Option C</option>
            <option value={3}>Option D</option>
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="author-ls-explanation">Explanation (shown after finishing)</label>
          <input
            id="author-ls-explanation"
            type="text"
            className="field-control"
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="Concise reason why the best option works."
          />
        </div>
      </div>

      {feedback && (
        <p role="status" className={feedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
          {feedback.text}
        </p>
      )}

      <div>
        <button type="submit" className="btn btn-primary">
          Save Life Skills Question
        </button>
      </div>
    </form>
  );
}
