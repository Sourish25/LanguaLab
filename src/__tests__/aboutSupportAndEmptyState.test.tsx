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

describe('About Us Page, ID Ordering, Contact Us & Redesigned Empty Assignments State', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('opens the separate About Us page at /about from Login, supports Contact Us + Feedback, returns to Sign In, and keeps workspace access', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    // Login screen exposes About & Buy IDs and bottom-left About Us corner button
    expect(screen.getByRole('button', { name: /About & Buy IDs/i })).toBeInTheDocument();
    const cornerLayer = screen.getByLabelText(/Site information and support/i);
    await user.click(within(cornerLayer).getByRole('button', { name: /^About Us$/i }));

    // Dedicated full page (not a dialog) at /about
    expect(window.location.pathname).toBe('/about');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /How CLSL Works/i })).toBeInTheDocument();
    expect(screen.getByText(/Master 7 Skills Including Life Skills/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Buy IDs for Individuals or Institutes/i })).toBeInTheDocument();

    // Toggle light/dark mode on About Us page
    const aboutHeader = screen.getByRole('banner');
    const aboutThemeBtn = within(aboutHeader).getByRole('button', { name: /Switch to light mode/i });
    await user.click(aboutThemeBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    // Open Contact Us dedicated page directly from the About Us page header
    const header = screen.getByRole('banner');
    await user.click(within(header).getByRole('button', { name: /^Contact Us$/i }));
    expect(window.location.pathname).toBe('/contact');
    expect(screen.getByRole('heading', { name: /Contact CLSL/i })).toBeInTheDocument();
    const contactThemeBtn = within(screen.getByRole('banner')).getByRole('button', {
      name: /Switch to dark mode/i,
    });
    await user.click(contactThemeBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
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

    // Return to Login using Sign In button in header
    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: /^Sign In$/i }));
    expect(window.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { name: /^Sign In$/i })).toBeInTheDocument();

    // Sign in and verify controls remain accessible + Back to Workspace from About Us
    await signInAsStudent(user);
    expect(screen.getByRole('button', { name: /^About Us$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Contact Us$/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^About Us$/i }));
    expect(window.location.pathname).toBe('/about');
    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: /^Back to Workspace$/i }));
    expect(window.location.pathname).toBe('/');

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Assignments/i }));
    expect(screen.getByRole('heading', { name: /No Assignments Shared Yet/i })).toBeInTheDocument();
    expect(screen.getByText(/All Caught Up/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Explore Skill Lab/i }));
    expect(screen.getByRole('heading', { name: /Skill Lab/i })).toBeInTheDocument();
  });

  it('loads directly at /about and submits Individual and Institute ID purchase requests', async () => {
    const user = userEvent.setup({ delay: null });
    window.history.replaceState({}, '', '/about');
    render(<App />);

    expect(screen.getByRole('heading', { name: /Build Stronger/i })).toBeInTheDocument();

    // Buy Individual ID (annual, qty 2)
    await user.click(screen.getByRole('button', { name: /Buy Individual ID/i }));
    await user.type(screen.getByLabelText(/Full Name/i), 'Riya Verma');
    const qtyInput = screen.getByLabelText(/Number of Individual IDs/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '2');
    await user.type(screen.getByLabelText(/Email or WhatsApp Number/i), 'riya@example.com');
    const summary = screen.getByLabelText(/Order summary/i);
    expect(within(summary).getByText(/2 Student IDs/i)).toBeInTheDocument();
    expect(within(summary).getByText(/₹4,998/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Submit ID Purchase Request/i }));
    expect(screen.getByText(/We have prepared your ID order/i)).toBeInTheDocument();
    expect(screen.getByText(/CLSL-ORD-/i)).toBeInTheDocument();

    // Switch to Institute pack and submit
    await user.click(screen.getByRole('button', { name: /Request Institute IDs/i }));
    await user.type(screen.getByLabelText(/Institute \/ School Name/i), 'Sunrise Public School');
    const teacherInput = screen.getByLabelText(/Number of Teachers/i);
    await user.clear(teacherInput);
    await user.type(teacherInput, '4');
    const seatsInput = screen.getByLabelText(/Students per Teacher/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, '50');
    expect(within(screen.getByLabelText(/Order summary/i)).getByText(/1 Admin \+ 4 Teachers \+ 200 Students/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Submit ID Purchase Request/i }));
    const orders = JSON.parse(window.localStorage.getItem('clsl:id-orders:v1') ?? '[]');
    expect(orders).toHaveLength(2);
    expect(orders[0].planId).toBe('institute');
    expect(orders[0].teacherCount).toBe(4);
    expect(orders[0].studentsPerTeacher).toBe(50);
    expect(orders[1].planId).toBe('individual');
    expect(orders[1].individualCount).toBe(2);
  });
});
