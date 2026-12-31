import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StudyHubView } from '../components/StudyHubView';
import {
  CURATED_STUDY_RESOURCES,
  EXTERNAL_RESOURCE_SOURCES,
  getStudyResourcesForSection,
  getStudyResourcesForSkill,
} from '../data/studyExternalResources';

describe('Study curated external resource links', () => {
  it('includes all 6 approved official sources with https URLs and zero em dashes', () => {
    const representedSources = new Set(CURATED_STUDY_RESOURCES.map((item) => item.source));
    for (const source of EXTERNAL_RESOURCE_SOURCES) {
      expect(representedSources.has(source)).toBe(true);
    }

    for (const item of CURATED_STUDY_RESOURCES) {
      expect(item.url.startsWith('https://')).toBe(true);
      expect(item.title).not.toContain('\u2014');
      expect(item.note).not.toContain('\u2014');
      expect(item.focusTag).not.toContain('\u2014');
    }
  });

  it('covers every study skill and returns targeted pointers for sample sections', () => {
    for (const skill of [
      'vocabulary',
      'grammar',
      'listening',
      'speaking',
      'reading',
      'writing',
      'life-skills',
    ] as const) {
      expect(getStudyResourcesForSkill(skill).length).toBeGreaterThan(0);
    }

    expect(
      getStudyResourcesForSection('listening', 'Short Stories').some(
        (r) => r.source === 'DailyDictation',
      ),
    ).toBe(true);
    expect(
      getStudyResourcesForSection('vocabulary', 'Affixes').some(
        (r) => r.source === 'British Council',
      ),
    ).toBe(true);
    expect(
      getStudyResourcesForSection('life-skills', 'Human-AI Interaction').some(
        (r) => r.source === 'MIT OCW' || r.source === 'OER Commons',
      ),
    ).toBe(true);
  });

  it('renders outbound safe links in StudyHubView sections with zero Coming Soon text', () => {
    render(<StudyHubView onBackToHome={vi.fn()} />);
    expect(screen.queryByText(/Coming Soon/i)).not.toBeInTheDocument();

    // Listening -> Short Stories
    fireEvent.click(screen.getByRole('button', { name: /Open Listening Resources/i }));
    const listeningRegion = screen.getByRole('region', { name: /Listening Open Practice Links/i });
    expect(within(listeningRegion).getByRole('button', { name: 'ELLLO' })).toBeInTheDocument();
    expect(
      within(listeningRegion).getByRole('button', { name: 'DailyDictation' }),
    ).toBeInTheDocument();

    // Source filter chip narrows rows cleanly
    fireEvent.click(within(listeningRegion).getByRole('button', { name: 'ELLLO' }));
    expect(within(listeningRegion).getAllByRole('link')).toHaveLength(1);
    fireEvent.click(within(listeningRegion).getByRole('button', { name: 'All Sources' }));
    expect(within(listeningRegion).getAllByRole('link').length).toBeGreaterThan(3);

    fireEvent.click(screen.getByRole('button', { name: /Open Short Stories/i }));
    const storyLinks = screen.getAllByRole('link');
    expect(storyLinks.length).toBeGreaterThan(0);
    for (const link of storyLinks) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link.getAttribute('href')?.startsWith('https://')).toBe(true);
    }
    expect(document.body.textContent ?? '').not.toContain('\u2014');

    // Grammar guide compact reference links
    fireEvent.click(screen.getByRole('button', { name: /All 7 Skills/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Grammar Resources/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Tenses/i }));
    expect(screen.getByRole('heading', { name: /Tenses Reference Links/i })).toBeInTheDocument();
    expect(screen.getAllByText('Purdue OWL').length).toBeGreaterThan(0);

    // Collaborating -> Human-AI Interaction
    fireEvent.click(screen.getByRole('button', { name: /All 7 Skills/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Collaborating Resources/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Human-AI Interaction/i }));
    expect(
      screen.getByRole('heading', { name: /Human-AI Interaction Reference Links/i }),
    ).toBeInTheDocument();
  });
});
