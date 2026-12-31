import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReadingBroadsheetHub } from '../components/ReadingBroadsheetHub';
import { SkillDetailView } from '../components/SkillDetailView';
import { StudyHubView } from '../components/StudyHubView';
import { GRAMMAR_STUDY_GUIDES } from '../data/grammarStudyGuides';
import { BROADSHEET_COLUMNS, BROADSHEET_DISPATCHES, NOTA_BENE_ITEMS } from '../data/readingBroadsheet';
import { createInitialState } from '../data/seedBank';
import { SKILL_SECTIONS } from '../domain/skillSections';

describe('The CLSL Chronicle (Reading Broadsheet) and 6 Grammar Editorial Guides', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('strictly aligns Grammar study guides to the exact 6 canonical Grammar sections only', () => {
    expect(GRAMMAR_STUDY_GUIDES.map((g) => g.section)).toEqual([...SKILL_SECTIONS.grammar]);
    expect(GRAMMAR_STUDY_GUIDES).toHaveLength(6);
    for (const guide of GRAMMAR_STUDY_GUIDES) {
      expect(guide.rules.length).toBeGreaterThanOrEqual(3);
      expect(guide.notaBene.length).toBeGreaterThanOrEqual(2);
      expect(guide.selfCheck).toHaveLength(2);
    }
  });

  it('renders The CLSL Chronicle 3-column broadsheet, Nota Bene strip, reader Margin Lens, bookmarking, and MCQ jump', () => {
    const onPractice = vi.fn();
    render(
      <ReadingBroadsheetHub
        studentKey="STU-READ-1"
        onPracticeSection={onPractice}
      />,
    );

    expect(screen.getByRole('heading', { name: /The CLSL Chronicle/i })).toBeInTheDocument();
    for (const col of BROADSHEET_COLUMNS) {
      expect(screen.getByRole('heading', { name: col.title })).toBeInTheDocument();
    }
    expect(screen.getByLabelText(/Nota Bene reading notes/i)).toBeInTheDocument();
    expect(NOTA_BENE_ITEMS.length).toBeGreaterThanOrEqual(3);

    // Save first dispatch and filter by Saved
    const saveBtns = screen.getAllByRole('button', { name: /^Save$/i });
    fireEvent.click(saveBtns[0]);
    fireEvent.click(screen.getByRole('button', { name: /Saved \(1\)/i }));
    expect(screen.getByRole('heading', { name: BROADSHEET_DISPATCHES[0].headline })).toBeInTheDocument();

    // Open dispatch reader and explore Margin Lens tabs
    fireEvent.click(screen.getByRole('button', { name: /Read more\.\.\./i }));
    expect(screen.getByLabelText(/Margin Lens reading guide/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Vocab/i }));
    expect(screen.getByText(BROADSHEET_DISPATCHES[0].keyVocab[0].term)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Reflect/i }));
    expect(screen.getByText(/Critical Question/i)).toBeInTheDocument();

    // Mark as Read and jump straight to the linked Reading MCQ section
    fireEvent.click(screen.getByRole('button', { name: /Mark as Read/i }));
    expect(screen.getByRole('button', { name: /Marked as Read/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Practice News-Based Paragraphs MCQs/i }));
    expect(onPractice).toHaveBeenCalledWith('News-Based Paragraphs');
  });

  it('renders reading dispatches inside the 4 preexisting Reading sections instead of a separate Chronicle block', () => {
    const state = createInitialState();
    render(
      <SkillDetailView
        state={state}
        skill="reading"
        studentKey="STU-00001-1-1"
        onBackToHome={vi.fn()}
        onStartProgressivePractice={vi.fn()}
        onStartSkillMistakeClearance={vi.fn()}
        onPracticeTopic={vi.fn()}
      />,
    );

    // No separate top-level Chronicle block on Reading overview
    expect(screen.queryByRole('heading', { name: /The CLSL Chronicle/i })).not.toBeInTheDocument();
    for (const sec of SKILL_SECTIONS.reading) {
      expect(screen.getByRole('button', { name: new RegExp(`Open ${sec}`, 'i') })).toBeInTheDocument();
    }

    // Opening Case Study reveals ONLY Case Study dispatches inside that section
    fireEvent.click(screen.getByRole('button', { name: /Open Case Study/i }));
    expect(screen.getByRole('heading', { name: /Case Study Dispatches/i })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /Case Study: Why Error Logs Outperformed Re-reading in Exam Cohorts/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /In Defense of Answering Slightly Later/i }),
    ).not.toBeInTheDocument();
  });

  it('renders the 6 editorial Grammar guides in StudyHubView with Precision/Pitfall, Nota Bene, self-check, and read tracking', () => {
    render(<StudyHubView onBackToHome={vi.fn()} />);

    expect(screen.getByText(/6 Guides Ready/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Open Grammar Resources/i }));
    expect(screen.getByRole('heading', { name: /Principles, Pitfalls & Nota Bene/i })).toBeInTheDocument();
    for (const sec of SKILL_SECTIONS.grammar) {
      expect(screen.getByRole('heading', { name: sec })).toBeInTheDocument();
    }

    // Open Tenses guide, check Precision/Pitfall/Nota Bene, answer self-check, mark read, go to Next
    fireEvent.click(screen.getByRole('button', { name: /Open Tenses/i }));
    expect(screen.getByRole('heading', { name: /^Tenses$/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Precision:/i, { selector: 'strong' })).toHaveLength(3);
    expect(screen.getAllByText(/Pitfall:/i, { selector: 'strong' })).toHaveLength(3);
    expect(screen.getByRole('heading', { name: /Nota Bene · Mark Well/i })).toBeInTheDocument();

    const correctOpt = GRAMMAR_STUDY_GUIDES[0].selfCheck[0].options[1];
    fireEvent.click(screen.getByRole('button', { name: correctOpt }));
    expect(screen.getByText(/Correct:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mark Section as Read/i }));
    expect(screen.getByRole('button', { name: /Section Marked as Read/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Next: II\. Subject-Verb Agreement/i }));
    expect(screen.getByRole('heading', { name: /^Subject-Verb Agreement$/i })).toBeInTheDocument();

    // Non-grammar skills expose curated external reference links instead of empty placeholders
    fireEvent.click(screen.getByRole('button', { name: /All 7 Skills/i }));
    const vocabCard = screen.getByRole('heading', { name: /^Vocabulary$/i }).closest('article')!;
    expect(within(vocabCard).getByText(/Curated Links/i)).toBeInTheDocument();
  });
});
