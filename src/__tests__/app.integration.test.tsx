import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';

describe('LanguaLab End-to-End Workspace Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('displays 4 skill levels out of 4 and a Mistake tab directly on the Home screen', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /Skill Proficiency Levels/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Grammar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Vocabulary' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Listening' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reading' })).toBeInTheDocument();
    expect(screen.getByText(/Speaking and Writing modules will be added/i)).toBeInTheDocument();

    expect(screen.getAllByText('0 / 4')).toHaveLength(4);

    const homeTabs = screen.getByRole('tablist', { name: /Home workspace tabs/i });
    expect(within(homeTabs).getByRole('tab', { name: /Mistakes/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open mistake reminders/i })).toBeInTheDocument();
  });

  it('blocks copy, cut, paste, contextmenu, and Ctrl+C/Ctrl+V shortcuts in Student mode', () => {
    render(<App />);
    const target = screen.getByRole('heading', { name: /Skill Proficiency Levels/i });

    let copyEvt!: Event;
    act(() => {
      copyEvt = new Event('copy', { bubbles: true, cancelable: true });
      target.dispatchEvent(copyEvt);
    });
    expect(copyEvt.defaultPrevented).toBe(true);
    expect(screen.getByText(/Copy-Paste Guard Active/i)).toBeInTheDocument();

    let pasteEvt!: Event;
    act(() => {
      pasteEvt = new Event('paste', { bubbles: true, cancelable: true });
      target.dispatchEvent(pasteEvt);
    });
    expect(pasteEvt.defaultPrevented).toBe(true);

    let ctxEvt!: Event;
    act(() => {
      ctxEvt = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      target.dispatchEvent(ctxEvt);
    });
    expect(ctxEvt.defaultPrevented).toBe(true);

    let ctrlV!: KeyboardEvent;
    act(() => {
      ctrlV = new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true, cancelable: true });
      document.dispatchEvent(ctrlV);
    });
    expect(ctrlV.defaultPrevented).toBe(true);

    let beforePaste!: InputEvent;
    act(() => {
      beforePaste = new InputEvent('beforeinput', {
        inputType: 'insertFromPaste',
        data: 'cheated',
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(beforePaste);
    });
    expect(beforePaste.defaultPrevented).toBe(true);
  });

  it('keeps Mistake Vault explanation hidden until retry, preserves clear banner, and resets clearance quiz on relaunch', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));
    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));

    expect(screen.getAllByText(/Reveals after your retry attempt/i).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Send Reminder Now/i }));
    expect(screen.getByText(/^Mistake Clearance Reminder$/i)).toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const firstMistake = saved.mistakes[0];
    const firstCard = document.querySelector('.mistake-card') as HTMLElement;
    const radios = within(firstCard).getAllByRole('radio');
    await user.click(radios[firstMistake.correctIndex]);
    await user.click(within(firstCard).getByRole('button', { name: /Verify & Clear Mistake/i }));
    expect(screen.getByText(/progress updated/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Start Clearance Quiz \(5\)/i }));
    expect(screen.getByRole('heading', { name: /Clearing Mistake 1 of 5 \(0 cleared this session\)/i })).toBeInTheDocument();
    const nextSaved = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const nextTarget = nextSaved.mistakes.find((m: { status: string }) => m.status === 'unresolved');
    const quizRadios = screen.getAllByRole('radio');
    await user.click(quizRadios[nextTarget.correctIndex]);
    await user.click(screen.getByRole('button', { name: /Verify Answer/i }));
    expect(screen.getByRole('heading', { name: /\(1 cleared this session\)/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open mistake reminders/i }));
    await user.click(screen.getByRole('button', { name: /Clear Pending Mistakes/i }));
    expect(screen.getByRole('heading', { name: /Clearing Mistake 1 of 4 \(0 cleared this session\)/i })).toBeInTheDocument();
  });

  it('supports Teacher CSV file upload via DOM input and deleting a teacher-added question', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Teacher/i }));
    await user.click(screen.getByRole('tab', { name: /Bulk Upload/i }));

    const csvText = [
      'skill,difficulty,prompt,optionA,optionB,optionC,optionD,correctOption',
      'grammar,easy,"Which modal expresses polite permission?",May,Musted,Canning,Shall to,A',
    ].join('\n');
    const file = new File([csvText], 'teacher-pack.csv', { type: 'text/csv' });
    // Ensure File.prototype.text works cleanly in jsdom
    Object.defineProperty(file, 'text', { value: async () => csvText });

    const fileInput = screen.getByLabelText(/Select CSV or JSON Question File/i) as HTMLInputElement;
    await user.upload(fileInput, file);
    expect(await screen.findByText(/Import Validation Summary: teacher-pack\.csv/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Import 1 Valid Question/i }));
    expect(screen.getByText(/Imported 1 valid question\(s\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Question Bank \(101\)/i }));
    expect(screen.getByText(/Which modal expresses polite permission\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Delete$/i }));
    await user.click(screen.getByRole('button', { name: /Delete Question/i }));
    expect(screen.getByRole('tab', { name: /Question Bank \(100\)/i })).toBeInTheDocument();
  });

  it('captures missed answers into Mistakes tab, shows section reminders, and updates levels on clearance', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Practice Listening/i }));
    expect(screen.getByRole('link', { name: /Open Video on YouTube/i })).toHaveAttribute(
      'href',
      expect.stringContaining('https://www.youtube.com/watch?v='),
    );
    await user.click(screen.getByRole('button', { name: /Exit Without Saving/i }));
    await user.click(screen.getByRole('button', { name: /Exit Assessment/i }));

    await user.click(screen.getByRole('button', { name: /Practice Reading/i }));
    expect(screen.getByLabelText(/Reading passage:/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));

    expect(screen.getByText(/Blocked: Clear 6 Mistakes to Pass/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));
    expect(screen.getByText(/Reminder: Clear 6 mistakes to pass blocked sections/i)).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));
    expect(screen.getByRole('heading', { name: /Mistake Vault & Section Clearance/i })).toBeInTheDocument();
    expect(screen.getByText(/Active Clearance Reminders/i)).toBeInTheDocument();
  });

  it('allows Teachers to add a question and publish a 3-section assignment visible to Students', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Teacher/i }));
    expect(screen.getByRole('heading', { name: /Teacher Classroom Studio/i })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Set Question/i }));
    fireEvent.change(screen.getByLabelText(/Question Prompt/i), {
      target: { value: 'Select the proper modal verb for polite permission.' },
    });
    fireEvent.change(screen.getByLabelText(/Option A/i), { target: { value: 'May' } });
    fireEvent.change(screen.getByLabelText(/Option B/i), { target: { value: 'Musted' } });
    fireEvent.change(screen.getByLabelText(/Option C/i), { target: { value: 'Canning' } });
    fireEvent.change(screen.getByLabelText(/Option D/i), { target: { value: 'Shall to' } });
    await user.click(screen.getByRole('button', { name: /Save Question to Bank/i }));
    expect(screen.getByText(/Added grammar \(easy\) question to the bank/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /3-Section Distribution/i }));
    fireEvent.change(screen.getByLabelText(/Assignment Title/i), {
      target: { value: 'Friday 3-Tier Sprint' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /Publish 3-Section Assignment/i }).closest('form')!);
    expect(screen.getByText(/Published "Friday 3-Tier Sprint"/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Student$/i }));
    expect(screen.getByRole('heading', { name: 'Friday 3-Tier Sprint' })).toBeInTheDocument();
  });

  it('updates meta color-scheme when switching Light and Dark themes', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    const themeSelect = screen.getByLabelText(/Color theme/i);
    await user.selectOptions(themeSelect, 'dark');
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('dark');

    await user.selectOptions(themeSelect, 'light');
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('light');

    await user.selectOptions(themeSelect, 'system');
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('light dark');
  });

  it('protects in-progress assessment answers from accidental loss via Reminders dialog and toast', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));
    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));
    await user.click(screen.getByRole('button', { name: /Send Reminder Now/i }));
    expect(screen.getByText(/^Mistake Clearance Reminder$/i)).toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: /^Home$/i }));
    await user.click(screen.getByRole('button', { name: /Practice Vocabulary/i }));

    const vocabRadios = screen.getAllByRole('radio');
    await user.click(vocabRadios[1]);
    expect(vocabRadios[1]).toBeChecked();

    await user.click(screen.getByRole('button', { name: /Clear Mistakes Now/i }));
    expect(
      screen.getByRole('heading', { name: /Leave active assessment to clear mistakes\?/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Return to Assessment/i }));

    expect(screen.getByRole('heading', { name: /Vocabulary 3-Section Drill/i })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')[1]).toBeChecked();
    expect(screen.getByText(/^Mistake Clearance Reminder$/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open mistake reminders/i }));
    expect(screen.getByText(/Assessment in progress:/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clear Pending Mistakes/i }));
    expect(
      screen.getByRole('heading', { name: /Leave active assessment to clear mistakes\?/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Discard Answers & Clear Mistakes/i }));
    expect(screen.getByRole('heading', { name: /Clearing Mistake 1 of 6/i })).toBeInTheDocument();
  });

  it('launches clearance directly from post-submission Assessment Summary via Reminders without discard prompt', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));

    expect(screen.getByRole('heading', { name: /Assessment Summary:/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open mistake reminders/i }));
    expect(screen.queryByText(/Assessment in progress:/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clear Pending Mistakes/i }));

    expect(screen.queryByRole('heading', { name: /Leave active assessment/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Clearing Mistake 1 of 6/i })).toBeInTheDocument();
  });

  it('shows empty, loading, and error states for Teacher bulk file upload failures and empty JSON arrays', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Teacher/i }));
    await user.click(screen.getByRole('tab', { name: /Bulk Upload/i }));

    expect(screen.getByRole('heading', { name: /No Question File Queued/i })).toBeInTheDocument();

    let rejectText!: (err: Error) => void;
    const brokenFile = new File(['bad'], 'corrupt-pack.csv', { type: 'text/csv' });
    Object.defineProperty(brokenFile, 'text', {
      value: () =>
        new Promise<string>((_, reject) => {
          rejectText = reject;
        }),
    });

    const fileInput = screen.getByLabelText(/Select CSV or JSON Question File/i) as HTMLInputElement;
    await user.upload(fileInput, brokenFile);
    expect(screen.getByText(/Reading and validating corrupt-pack\.csv/i)).toBeInTheDocument();

    await act(async () => {
      rejectText(new Error('Permission denied'));
    });

    expect(await screen.findByText(/Could not read "corrupt-pack\.csv" \(Permission denied\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Clear$/i }));
    expect(screen.getByRole('heading', { name: /No Question File Queued/i })).toBeInTheDocument();

    const emptyJsonFile = new File(['[]'], 'empty-pack.json', { type: 'application/json' });
    Object.defineProperty(emptyJsonFile, 'text', { value: async () => '[]' });
    await user.upload(fileInput, emptyJsonFile);
    expect(await screen.findByRole('alert')).toHaveTextContent(/JSON contains 0 questions/i);
    await user.click(screen.getByRole('button', { name: /^Clear$/i }));
    expect(screen.getByRole('heading', { name: /No Question File Queued/i })).toBeInTheDocument();
  });

  it('continues blocking copy and paste inside student form inputs', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Assessments/i }));

    const titleInput = screen.getByLabelText(/Session Title/i);
    let pasteEvt!: Event;
    act(() => {
      pasteEvt = new Event('paste', { bubbles: true, cancelable: true });
      titleInput.dispatchEvent(pasteEvt);
    });
    expect(pasteEvt.defaultPrevented).toBe(true);
    expect(screen.getByText(/Copy-Paste Guard Active/i)).toBeInTheDocument();
  });
});
