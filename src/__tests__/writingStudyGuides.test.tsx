import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StudyHubView } from '../components/StudyHubView';
import { WRITING_CRAFT_GUIDES, WRITING_SECTION_GUIDES } from '../data/writingStudyGuides';
import { SKILL_SECTIONS } from '../domain/skillSections';

describe('Writing Study Guides inside StudyHubView', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders the 6 Writing Workshop guides and Craft Toolkit with checklists, phrase filters, self-checks, and read tracking', () => {
    render(<StudyHubView onBackToHome={vi.fn()} />);

    const writingCard = screen.getByRole('heading', { name: /^Writing$/i }).closest('article')!;
    expect(within(writingCard).getByText(/6 Craft Guides/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Open Writing Resources/i }));
    expect(screen.getByRole('heading', { name: /Writing Study Resources/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Format Blueprints & Annotated Models/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Core Writing Skills/i })).toBeInTheDocument();

    for (const sec of SKILL_SECTIONS.writing) {
      expect(screen.getByRole('heading', { name: sec })).toBeInTheDocument();
    }
    for (const craft of WRITING_CRAFT_GUIDES) {
      expect(screen.getByRole('heading', { name: craft.title })).toBeInTheDocument();
    }

    // Filter Core Writing Skills toolkit
    fireEvent.click(screen.getByRole('button', { name: /^Integrity$/i }));
    expect(screen.getByRole('heading', { name: /Originality & Paraphrasing/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Thesis & Central Claim/i })).not.toBeInTheDocument();

    // Open Email Writing guide and interact with phrase filter, checklist, self-check, read marker, and Next nav
    fireEvent.click(screen.getByRole('button', { name: /Open Email Writing/i }));
    expect(screen.getByRole('heading', { name: /^Email Writing$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Structure Blueprint/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Annotated Model:/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Closing$/i }));
    expect(screen.getByText(/^Kind regards,$/i)).toBeInTheDocument();
    expect(screen.queryByText(/I am writing to confirm/i)).not.toBeInTheDocument();

    const firstCheckbox = screen.getByLabelText(WRITING_SECTION_GUIDES[0].checklist[0]);
    fireEvent.click(firstCheckbox);
    expect(firstCheckbox).toBeChecked();
    expect(screen.getByText('1/4')).toBeInTheDocument();

    const correctOpt = WRITING_SECTION_GUIDES[0].selfCheck[0].options[2];
    fireEvent.click(screen.getByRole('button', { name: correctOpt }));
    expect(screen.getByText(/Correct:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mark Section as Read/i }));
    expect(screen.getByRole('button', { name: /Section Marked as Read/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Next: W2\. Essay Writing/i }));
    expect(screen.getByRole('heading', { name: /^Essay Writing$/i })).toBeInTheDocument();

    // Zero em dashes anywhere in rendered UI
    expect(document.body.textContent ?? '').not.toContain('\u2014');

    // Other placeholder skills stay Coming Soon
    fireEvent.click(screen.getByRole('button', { name: /All 7 Skills/i }));
    const vocabCard = screen.getByRole('heading', { name: /^Vocabulary$/i }).closest('article')!;
    expect(within(vocabCard).getByText(/Coming Soon/i)).toBeInTheDocument();
  });
});
