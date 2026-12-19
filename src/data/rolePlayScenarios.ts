import type { Difficulty } from '../types/domain';

export interface RolePlayRole {
  id: 'A' | 'B';
  name: string;
  goal: string;
}

export interface RolePlayTurn {
  speaker: 'A' | 'B';
  cue: string;
  sampleLine: string;
  phrases: string[];
}

export interface RolePlayScenario {
  id: string;
  title: string;
  category: string;
  difficulty: Difficulty;
  setting: string;
  roleA: RolePlayRole;
  roleB: RolePlayRole;
  turns: RolePlayTurn[];
}

export const ROLE_PLAY_SCENARIOS: readonly RolePlayScenario[] = [
  {
    id: 'rp-cafe',
    title: 'Ordering at a Busy Cafe',
    category: 'Everyday Conversation',
    difficulty: 'easy',
    setting: 'A neighborhood coffee shop during the morning rush. Practice polite requests, clarifications, and payment.',
    roleA: {
      id: 'A',
      name: 'Barista',
      goal: 'Greet the customer, clarify size/milk preferences, and confirm the order total.',
    },
    roleB: {
      id: 'B',
      name: 'Customer',
      goal: 'Order a drink and snack politely, answer follow-up questions, and pay.',
    },
    turns: [
      {
        speaker: 'A',
        cue: 'Welcome the customer and ask how you can help them today.',
        sampleLine: 'Good morning! Welcome to Bean & Leaf. What can I get started for you today?',
        phrases: ['Good morning!', 'What can I get for you?', 'Ready to order?'],
      },
      {
        speaker: 'B',
        cue: 'Order a hot drink and ask if they have a pastry or sandwich.',
        sampleLine: 'Hi! Could I please have a medium latte and do you have any fresh almond croissants left?',
        phrases: ['Could I please have...', 'Do you have any...', 'To go, please.'],
      },
      {
        speaker: 'A',
        cue: 'Confirm the pastry is available and ask about milk choice or sugar.',
        sampleLine: 'Yes, we just took a tray out of the oven! Would you like regular milk or oat milk in your latte?',
        phrases: ['Would you like...', 'Regular or oat milk?', 'For here or to go?'],
      },
      {
        speaker: 'B',
        cue: 'Specify your milk preference and ask how much the total is.',
        sampleLine: 'Oat milk would be great, thanks. No extra sugar. How much will that be altogether?',
        phrases: ['Oat milk, please.', 'No extra sugar.', 'How much is the total?'],
      },
      {
        speaker: 'A',
        cue: 'State the total clearly and invite the customer to tap or pay by card.',
        sampleLine: 'That comes to eight dollars and fifty cents. You can tap your card right here whenever you are ready.',
        phrases: ['That comes to...', 'You can tap your card here.', 'Would you like a receipt?'],
      },
      {
        speaker: 'B',
        cue: 'Thank the barista, say you will wait at the pickup counter, and wish them a good day.',
        sampleLine: 'All set—thank you so much! I will wait by the pickup counter. Have a great morning!',
        phrases: ['Thank you so much!', 'No receipt needed.', 'Have a great day!'],
      },
    ],
  },
  {
    id: 'rp-interview',
    title: 'Graduate Job Interview',
    category: 'Career & Professional',
    difficulty: 'medium',
    setting: 'A structured video or in-person interview for a junior coordinator position. Practice clear examples and professional tone.',
    roleA: {
      id: 'A',
      name: 'Interviewer',
      goal: 'Evaluate teamwork skills, problem solving, and candidate motivation professionally.',
    },
    roleB: {
      id: 'B',
      name: 'Candidate',
      goal: 'Give concise, structured answers highlighting strengths and ask one thoughtful question.',
    },
    turns: [
      {
        speaker: 'A',
        cue: 'Thank the candidate for joining and invite them to briefly introduce themselves.',
        sampleLine: 'Thanks for making time to speak with us today. Could you start by telling me a little about your background?',
        phrases: ['Thanks for joining us.', 'Tell me about yourself.', 'What drew you to this role?'],
      },
      {
        speaker: 'B',
        cue: 'Summarize your relevant background and explain why you applied for this role.',
        sampleLine: 'Thank you for having me. I recently completed my degree in communications and coordinated two campus events, which made me excited about this coordinator role.',
        phrases: ['I recently completed...', 'My experience includes...', 'I am excited to contribute...'],
      },
      {
        speaker: 'A',
        cue: 'Ask how the candidate handled a tight deadline or disagreement on a team.',
        sampleLine: 'Could you share an example of a time when your team faced a tight deadline and how you handled it?',
        phrases: ['Share an example of...', 'How did you prioritize?', 'What was the outcome?'],
      },
      {
        speaker: 'B',
        cue: 'Describe the situation, your specific action, and the positive result.',
        sampleLine: 'During our annual symposium, a speaker cancelled two days early. I reorganized the schedule, confirmed a backup panelist, and kept every attendee updated so the event ran smoothly.',
        phrases: ['The challenge was...', 'I took initiative by...', 'As a result...'],
      },
      {
        speaker: 'A',
        cue: 'Respond positively and ask whether the candidate has any questions for you.',
        sampleLine: 'That sounds like very steady coordination under pressure. Do you have any questions for me about the team or role?',
        phrases: ['That sounds impressive.', 'Do you have any questions?', 'Before we wrap up...'],
      },
      {
        speaker: 'B',
        cue: 'Ask a thoughtful question about success in the first 90 days and thank the interviewer.',
        sampleLine: 'Yes—what would success look like for this role during the first ninety days? Thank you again for the conversation.',
        phrases: ['What does success look like...', 'How does the team collaborate?', 'Thank you for your time.'],
      },
    ],
  },
  {
    id: 'rp-airport',
    title: 'Airport Check-In Counter',
    category: 'Travel & Mobility',
    difficulty: 'easy',
    setting: 'An international departure terminal two hours before boarding. Practice document checks, seat requests, and directions.',
    roleA: {
      id: 'A',
      name: 'Check-In Agent',
      goal: 'Verify passport and booking, handle luggage, and explain boarding gate details.',
    },
    roleB: {
      id: 'B',
      name: 'Traveler',
      goal: 'Check a suitcase, request a window or aisle seat, and confirm boarding time.',
    },
    turns: [
      {
        speaker: 'A',
        cue: 'Ask the traveler for their passport and destination.',
        sampleLine: 'Hello! May I see your passport and confirm which flight you are checking in for today?',
        phrases: ['May I see your passport?', 'Where are you flying today?', 'Any bags to check?'],
      },
      {
        speaker: 'B',
        cue: 'Hand over your passport, state your destination, and mention one checked bag.',
        sampleLine: 'Of course, here is my passport. I am flying to Singapore on Flight 412, and I have one suitcase to check.',
        phrases: ['Here is my passport.', 'I am flying to...', 'I have one bag to check.'],
      },
      {
        speaker: 'A',
        cue: 'Ask them to place the bag on the scale and confirm their seat preference.',
        sampleLine: 'Great, please place your suitcase on the scale. Would you prefer a window or an aisle seat if available?',
        phrases: ['Place it on the scale.', 'Window or aisle seat?', 'Do you have fragile items?'],
      },
      {
        speaker: 'B',
        cue: 'Request your preferred seat and ask what time boarding begins.',
        sampleLine: 'A window seat would be wonderful, thank you. Could you also tell me which gate I should head to and when boarding starts?',
        phrases: ['A window seat, please.', 'An aisle seat, please.', 'When does boarding begin?'],
      },
      {
        speaker: 'A',
        cue: 'Provide the gate number, boarding time, and remind them about security.',
        sampleLine: 'You are confirmed in seat 14A. Boarding begins at 6:20 PM from Gate B12, just past passport control on your left.',
        phrases: ['You are confirmed in...', 'Boarding begins at...', 'Follow the signs for...'],
      },
      {
        speaker: 'B',
        cue: 'Confirm you understood the gate details and thank the agent.',
        sampleLine: 'Gate B12 at 6:20 PM—got it! Thank you for your help, and have a nice shift.',
        phrases: ['Got it, thank you!', 'Thanks for your help.', 'Have a great day.'],
      },
    ],
  },
  {
    id: 'rp-hotel',
    title: 'Resolving a Hotel Room Issue',
    category: 'Negotiation & Problem Solving',
    difficulty: 'hard',
    setting: 'A hotel reception desk late in the evening. Practice diplomatic complaints, apologies, and practical compromises.',
    roleA: {
      id: 'A',
      name: 'Receptionist',
      goal: 'Stay calm and empathetic, apologize sincerely, and offer a fair room solution.',
    },
    roleB: {
      id: 'B',
      name: 'Guest',
      goal: 'Explain the issue politely yet firmly and agree on an acceptable resolution.',
    },
    turns: [
      {
        speaker: 'A',
        cue: 'Greet the guest warmly and ask how you can assist them this evening.',
        sampleLine: 'Good evening, welcome to the front desk. How may I assist you tonight?',
        phrases: ['Good evening.', 'How may I assist you?', 'Is everything alright with your room?'],
      },
      {
        speaker: 'B',
        cue: 'Politely explain that the air conditioning in your room is noisy and not cooling properly.',
        sampleLine: 'Hello, I just checked into Room 604, and I am afraid the air conditioning is rattling loudly and blowing warm air.',
        phrases: ['I am afraid there is an issue...', 'Could someone look into...', 'It is making it hard to rest.'],
      },
      {
        speaker: 'A',
        cue: 'Apologize sincerely and offer either a maintenance check or a quiet room move.',
        sampleLine: 'I sincerely apologize for that inconvenience. Since it is late, I can either send maintenance right away or move you immediately to a quiet room on the eighth floor.',
        phrases: ['I sincerely apologize.', 'Let me offer two options...', 'I can upgrade you to...'],
      },
      {
        speaker: 'B',
        cue: 'Request the immediate room move and politely ask if breakfast or late checkout can be arranged.',
        sampleLine: 'I would appreciate moving to the eighth floor so I can get some sleep before my morning call. Would a slightly later checkout also be possible?',
        phrases: ['I would prefer to move.', 'Would it be possible to...', 'That would be very helpful.'],
      },
      {
        speaker: 'A',
        cue: 'Confirm the new key cards, grant late checkout, and offer help with luggage.',
        sampleLine: 'Absolutely—I have reassigned you to Room 812 with a complimentary 1 PM checkout. Would you like a bellhop to help bring your luggage up?',
        phrases: ['Here is your new key.', 'Complimentary late checkout.', 'Anything else I can arrange?'],
      },
      {
        speaker: 'B',
        cue: 'Express genuine appreciation for the quick resolution and close politely.',
        sampleLine: 'I can manage the bags myself, thanks. I really appreciate how quickly you sorted this out. Good night!',
        phrases: ['I really appreciate that.', 'Thanks for resolving this quickly.', 'Have a restful evening.'],
      },
    ],
  },
];
