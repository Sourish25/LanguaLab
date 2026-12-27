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

describe('About Us, Contact Us & Redesigned Empty Assignments State', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keeps About Us (bottom-left) and Contact Us (bottom-right) with Support and Feedback accessible on Login and inside Student workspace', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    // Visible on Login screen
    const cornerLayer = screen.getByLabelText(/Site information and support/i);
    await user.click(within(cornerLayer).getByRole('button', { name: /^About Us$/i }));
    expect(screen.getByRole('heading', { name: /How CLSL Works/i })).toBeInTheDocument();
    expect(screen.getByText(/Master 7 Skills Including Life Skills/i)).toBeInTheDocument();

    // Jump directly from About Us to Contact Us
    const aboutDialog = screen.getByRole('dialog');
    await user.click(within(aboutDialog).getByRole('button', { name: /Contact Us/i }));
    expect(screen.getByRole('heading', { name: /^Contact Us$/i })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Access ID or Email/i), 'student@school.edu');
    await user.type(screen.getByLabelText(/How can we help\?/i), 'Unable to play a listening video on my browser.');
    await user.click(screen.getByRole('button', { name: /Send Support Request/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Support request prepared for student@school\.edu/i);

    // Switch to Feedback tab and submit feedback
    await user.click(screen.getByRole('tab', { name: /^Feedback$/i }));
    await user.click(screen.getByRole('radio', { name: /^4\/5$/i }));
    await user.selectOptions(screen.getByLabelText(/Feedback Topic/i), 'feature');
    await user.type(screen.getByLabelText(/Share your feedback/i), 'Love the musical tile pronunciation game!');
    await user.click(screen.getByRole('button', { name: /^Send Feedback$/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Thank you for your feedback \(4\/5, feature\)/i);
    const savedFeedback = JSON.parse(window.localStorage.getItem('clsl:user-feedback:v1') ?? '[]');
    expect(savedFeedback).toHaveLength(1);
    expect(savedFeedback[0].rating).toBe(4);
    expect(savedFeedback[0].category).toBe('feature');

    await user.click(screen.getByRole('button', { name: /Close Contact Us/i }));

    // Sign in and verify controls remain accessible + redesigned No Assignments Shared Yet card
    await signInAsStudent(user);
    expect(screen.getByRole('button', { name: /^About Us$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Contact Us$/i })).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Assignments/i }));
    expect(screen.getByRole('heading', { name: /No Assignments Shared Yet/i })).toBeInTheDocument();
    expect(screen.getByText(/All Caught Up/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Explore Skill Lab/i }));
    expect(screen.getByRole('heading', { name: /Skill Lab/i })).toBeInTheDocument();
  });
});
