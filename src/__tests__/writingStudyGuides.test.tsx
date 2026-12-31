import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StudyHubView } from '../components/StudyHubView';
import { WRITING_CRAFT_GUIDES, WRITING_SECTION_GUIDES } from '../data/writingStudyGuides';
import { SKILL_SECTIONS } from '../domain/skillSections';

describe('Writing Study Guides inside StudyHubView', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders the simplified 2-tab Writing Workshop index and calm tabbed section guide without dropping content', () => {
    render(<StudyHubView onBackToHome={vi.fn()} />);

    const writingCard = screen.getByRole('heading', { name: /^Writing$/i }).closest('article')!;
    expect(within(writingCard).getByText(/6 Craft Guides/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Open Writing Resources/i }));
    expect(screen.getByRole('heading', { name: /Writing Study Resources/i })).toBeInTheDocument();

    // Default tab shows only the 6 clean format cards
    for (const sec of SKILL_SECTIONS.writing) {
      expect(screen.getByRole('heading', { name: sec })).toBeInTheDocument();
    }
    expect(screen.queryByRole('heading', { name: /Thesis & Central Claim/i })).not.toBeInTheDocument();

    // Switch to Core Writing Skills tab and filter
    fireEvent.click(screen.getByRole('tab', { name: /Core Writing Skills \(6\)/i }));
    for (const craft of WRITING_CRAFT_GUIDES) {
      expect(screen.getByRole('heading', { name: craft.title })).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole('button', { name: /^Integrity$/i }));
    expect(screen.getByRole('heading', { name: /Originality & Paraphrasing/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Thesis & Central Claim/i })).not.toBeInTheDocument();

    // Expand the Integrity craft guide
    fireEvent.click(screen.getByRole('button', { name: /^Read$/i }));
    expect(screen.getByText(/Key Takeaway:/i)).toBeInTheDocument();

    // Switch back to formats and open Email Writing
    fireEvent.click(screen.getByRole('tab', { name: /Writing Formats \(6\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Email Writing/i }));
    expect(screen.getByRole('heading', { name: /^Email Writing$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Structure Blueprint/i })).toBeInTheDocument();

    // Tab 2: Sample Model
    fireEvent.click(screen.getByRole('tab', { name: /Sample Model/i }));
    expect(screen.getByRole('heading', { name: /Annotated Model:/i })).toBeInTheDocument();

    // Tab 3: Examples & Phrases
    fireEvent.click(screen.getByRole('tab', { name: /Examples & Phrases/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Closing$/i }));
    expect(screen.getByText(/^Kind regards,$/i)).toBeInTheDocument();
    expect(screen.queryByText(/I am writing to confirm/i)).not.toBeInTheDocument();

    // Tab 4: Checklist
    fireEvent.click(screen.getByRole('tab', { name: /Checklist/i }));
    const firstCheckbox = screen.getByLabelText(WRITING_SECTION_GUIDES[0].checklist[0]);
    fireEvent.click(firstCheckbox);
    expect(firstCheckbox).toBeChecked();
    expect(screen.getByText('1/4')).toBeInTheDocument();

    // Tab 5: Self-Check
    fireEvent.click(screen.getByRole('tab', { name: /Self-Check/i }));
    const correctOpt = WRITING_SECTION_GUIDES[0].selfCheck[0].options[2];
    fireEvent.click(screen.getByRole('button', { name: correctOpt }));
    expect(screen.getByText(/Correct:/i)).toBeInTheDocument();

    // Mark as read & navigate Next
    fireEvent.click(screen.getByRole('button', { name: /Mark Section as Read/i }));
    expect(screen.getByRole('button', { name: /Section Marked as Read/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Next: W2\. Essay Writing/i }));
    expect(screen.getByRole('heading', { name: /^Essay Writing$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Structure Blueprint/i })).toBeInTheDocument();

    // Zero em dashes anywhere in rendered UI
    expect(document.body.textContent ?? '').not.toContain('\u2014');

    // Other skills expose curated external reference links
    fireEvent.click(screen.getByRole('button', { name: /All 7 Skills/i }));
    const vocabCard = screen.getByRole('heading', { name: /^Vocabulary$/i }).closest('article')!;
    expect(within(vocabCard).getByText(/Curated Links/i)).toBeInTheDocument();
  });
});
