import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { PLANNER_COVERAGE_MATRIX, PLANNER_MONTHS, PLANNER_WEEKS } from '../data/coursePlanner';
import { LIFE_SKILL_SECTIONS } from '../data/lifeSkills';
import { getSkillSections } from '../domain/skillSections';
import { DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD } from '../domain/accessIds';

describe('CLSL 6-Month Course Planner', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('divides all CLSL skills and sections across 6 months (25 weeks) and Foundational/Independent/Proficient levels', () => {
    expect(PLANNER_MONTHS).toHaveLength(6);
    expect(PLANNER_WEEKS).toHaveLength(25);
    expect(PLANNER_WEEKS.map((w) => w.week)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));

    const coveredNames = new Set(
      PLANNER_COVERAGE_MATRIX.flatMap((group) => group.sections.map((s) => s.name.toLowerCase())),
    );

    for (const sk of ['grammar', 'vocabulary', 'reading', 'writing', 'speaking'] as const) {
      for (const sec of getSkillSections(sk)) {
        const present =
          coveredNames.has(sec.toLowerCase()) ||
          (sec === 'Speaking Practice' && coveredNames.has('speaking practice & tiles'));
        expect(present, `Missing section in planner: ${sk} -> ${sec}`).toBe(true);
      }
    }

    for (const ls of LIFE_SKILL_SECTIONS) {
      expect(coveredNames.has(ls.label.toLowerCase()), `Missing life skill: ${ls.label}`).toBe(true);
    }
  });

  it('places Course Planner as a calendar icon button below the theme toggle in the left rail and opens /planner', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    // Corner controls contain only About Us and Contact Us now
    const cornerLayer = screen.getByLabelText(/Site information and support/i);
    expect(within(cornerLayer).getByRole('button', { name: /^About Us$/i })).toBeInTheDocument();
    expect(within(cornerLayer).getByRole('button', { name: /^Contact Us$/i })).toBeInTheDocument();
    expect(within(cornerLayer).queryByRole('button', { name: /^Course Planner$/i })).not.toBeInTheDocument();

    // Sign in to see WorkspaceRail
    await user.type(screen.getByLabelText(/^Access ID$/i), DEMO_STUDENT_ID);
    await user.type(screen.getByLabelText(/^Password$/i), DEMO_STUDENT_PASSWORD);
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));

    const rail = screen.getByLabelText(/Workspace tools/i);
    const railButtons = within(rail).getAllByRole('button');
    // Order: Sound -> Theme toggle -> Course Planner (calendar icon) -> Scroll to top
    expect(railButtons[1]).toHaveAccessibleName(/Switch to (light|dark) mode/i);
    expect(railButtons[2]).toHaveAccessibleName(/^Course Planner$/i);
    expect(railButtons[2].textContent).toBe('');

    await user.click(railButtons[2]);

    expect(window.location.pathname).toBe('/planner');
    expect(screen.getByRole('note', { name: /Course planner reference notice/i })).toHaveTextContent(
      /Only for Reference/i,
    );
    expect(screen.getByRole('heading', { name: /CLSL 6-Month Course Planner/i })).toBeInTheDocument();
    expect(screen.getByText(/Showing 25 of 25 weeks/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Proficient$/i }));
    expect(screen.getByText(/Showing 9 of 25 weeks/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Month 6$/i }));
    expect(screen.getByText(/Showing 5 of 25 weeks/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Reset Filters$/i }));
    expect(screen.getByText(/Showing 25 of 25 weeks/i)).toBeInTheDocument();

    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: /^Back to Workspace$/i }));
    expect(window.location.pathname).toBe('/');
  });
});
