import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD } from '../domain/accessIds';

async function signInAsStudent(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/^Access ID$/i), DEMO_STUDENT_ID);
  await user.type(screen.getByLabelText(/^Password$/i), DEMO_STUDENT_PASSWORD);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

describe('About Us, Contact Support & Redesigned Empty Assignments State', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keeps About Us (bottom-left) and Contact Support (bottom-right) accessible on Login and inside Student workspace', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    // Visible on Login screen
    const cornerLayer = screen.getByLabelText(/Site information and support/i);
    await user.click(within(cornerLayer).getByRole('button', { name: /^About Us$/i }));
    expect(screen.getByRole('heading', { name: /How CLSL Works/i })).toBeInTheDocument();
    expect(screen.getByText(/Master 7 Skills Including Life Skills/i)).toBeInTheDocument();

    // Jump directly from About Us to Contact Support
    const aboutDialog = screen.getByRole('dialog');
    await user.click(within(aboutDialog).getByRole('button', { name: /Contact Support/i }));
    expect(screen.getByRole('heading', { name: /^Contact Support$/i })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Access ID or Email/i), 'student@school.edu');
    await user.type(screen.getByLabelText(/How can we help\?/i), 'Unable to play a listening video on my browser.');
    await user.click(screen.getByRole('button', { name: /Send Support Request/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Support request prepared for student@school\.edu/i);
    await user.click(screen.getByRole('button', { name: /Close Contact Support/i }));

    // Sign in and verify controls remain accessible + redesigned No Assignments Shared Yet card
    await signInAsStudent(user);
    expect(screen.getByRole('button', { name: /^About Us$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Contact Support$/i })).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Assignments/i }));
    expect(screen.getByRole('heading', { name: /No Assignments Shared Yet/i })).toBeInTheDocument();
    expect(screen.getByText(/All Caught Up/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Explore Skill Lab/i }));
    expect(screen.getByRole('heading', { name: /Skill Lab/i })).toBeInTheDocument();
  });
});
