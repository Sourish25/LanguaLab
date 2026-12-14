import { describe, expect, it } from 'vitest';
import { SEED_QUESTIONS } from '../data/seedBank';
import {
  exportQuestionsToJson,
  parseTeacherUpload,
  SAMPLE_CSV_TEMPLATE,
} from '../domain/importer';

describe('Teacher Bulk Upload Parser (CSV & JSON)', () => {
  it('parses the bundled CSV template across all 4 skills and 3 difficulties', () => {
    const result = parseTeacherUpload('sample.csv', SAMPLE_CSV_TEMPLATE);
    expect(result.errors).toHaveLength(0);
    expect(result.validQuestions).toHaveLength(4);
    expect(result.validQuestions.map((q) => q.skill)).toEqual([
      'grammar',
      'vocabulary',
      'listening',
      'reading',
    ]);
    expect(result.validQuestions[2].youtube?.videoId).toBe('XakoA2D0Okw');
    expect(result.validQuestions[2].prompt).toContain('"myself"');
    expect(result.validQuestions[3].passage?.paragraphs).toHaveLength(2);
  });

  it('strips UTF-8 BOM and ignores blank correctIndex when correctOption is provided', () => {
    const bomCsvWithBlankIdx = [
      '\uFEFFskill,difficulty,prompt,optionA,optionB,optionC,optionD,correctIndex,correctOption',
      'grammar,easy,"Pick the plural verb for two subjects.",is,was,are,has,,C',
    ].join('\n');

    const csvRes = parseTeacherUpload('excel-utf8.csv', bomCsvWithBlankIdx);
    expect(csvRes.errors).toHaveLength(0);
    expect(csvRes.validQuestions).toHaveLength(1);
    expect(csvRes.validQuestions[0].correctIndex).toBe(2);

    const bomJson = '\uFEFF' + JSON.stringify([{
      skill: 'vocabulary',
      difficulty: 'medium',
      prompt: 'Choose the closest synonym for lucid.',
      options: ['clear', 'murky', 'brief', 'rigid'],
      correctIndex: 0,
    }]);
    const jsonRes = parseTeacherUpload('bom.json', bomJson);
    expect(jsonRes.errors).toHaveLength(0);
    expect(jsonRes.validQuestions).toHaveLength(1);
  });

  it('reports row-level validation errors without crashing on bad rows', () => {
    const dirtyCsv = [
      'skill,difficulty,prompt,optionA,optionB,optionC,optionD,correctOption,youtubeUrl',
      'listening,medium,"Valid listening question?",A1,B1,C1,D1,B,https://example.com/not-youtube',
      'reading,hard,"Reading without paragraphs",A1,B1,C1,D1,A,',
      'grammar,easy,"Valid row here?",Yes,No,Maybe,Later,A,',
    ].join('\n');

    const result = parseTeacherUpload('dirty.csv', dirtyCsv);
    expect(result.validQuestions).toHaveLength(1);
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0].reason).toContain('YouTube');
    expect(result.errors[1].reason).toContain('paragraph');
  });

  it('supports JSON export and round-trip re-import including listening cueNote', () => {
    const sample = [
      ...SEED_QUESTIONS.slice(0, 4),
      ...SEED_QUESTIONS.filter((q) => q.skill === 'listening').slice(0, 2),
    ];
    const jsonPayload = exportQuestionsToJson(sample);
    const reimported = parseTeacherUpload('export.json', jsonPayload);
    expect(reimported.errors).toHaveLength(0);
    expect(reimported.validQuestions).toHaveLength(6);
    expect(reimported.validQuestions[4].youtube?.cueNote).toBe(sample[4].youtube?.cueNote);
    expect(reimported.validQuestions[5].youtube?.cueNote).toBe(sample[5].youtube?.cueNote);
  });

  it('matches CSV headers and JSON keys case-insensitively and imports optional cueNote', () => {
    const mixedCaseCsv = [
      'Skill,Difficulty,Prompt,OptionA,OptionB,OptionC,OptionD,CorrectOption,Explanation,YouTubeUrl,VideoTitle,VideoChannel,CueNote',
      'listening,medium,"Which pronoun acts intensively in I myself checked it?",me,I,myself,mine,C,"Myself emphasizes the subject I.",https://youtu.be/XakoA2D0Okw,"Pronoun Guide","TED-Ed","Listen near 01:15 for intensive pronouns."',
      'grammar,easy,"Every teacher and student ___ ready.",are,is,were,be,B,"Every makes the compound subject singular.",,,,',
    ].join('\n');

    const csvRes = parseTeacherUpload('MixedCase.csv', mixedCaseCsv);
    expect(csvRes.errors).toHaveLength(0);
    expect(csvRes.validQuestions).toHaveLength(2);
    expect(csvRes.validQuestions[0].youtube?.videoId).toBe('XakoA2D0Okw');
    expect(csvRes.validQuestions[0].youtube?.channel).toBe('TED-Ed');
    expect(csvRes.validQuestions[0].youtube?.cueNote).toBe('Listen near 01:15 for intensive pronouns.');
    expect(csvRes.validQuestions[1].correctIndex).toBe(1);

    const mixedCaseJson = JSON.stringify({
      Questions: [
        {
          Skill: 'listening',
          Difficulty: 'hard',
          Prompt: 'How are the twelve verb tenses formed?',
          Options: ['Random roots', '3 times x 4 aspects', 'Only 2 modals', 'Passive imperatives'],
          CorrectOption: 'B',
          YouTubeUrl: 'https://www.youtube.com/watch?v=54prMaPn5Ls',
          CueNote: 'Focus on the 3x4 tense matrix.',
        },
        {
          Skill: 'listening',
          Difficulty: 'easy',
          Prompt: 'Why does word order matter in English?',
          Options: ['Changes meaning', 'Adds syllables', 'Replaces verbs', 'Removes nouns'],
          CorrectIndex: 0,
          YouTube: {
            URL: 'https://www.youtube.com/watch?v=eQxrdShOIk8',
            Title: 'What is Grammar',
            Channel: 'The English Class',
          },
        },
      ],
    });

    const jsonRes = parseTeacherUpload('mixed.json', mixedCaseJson);
    expect(jsonRes.errors).toHaveLength(0);
    expect(jsonRes.validQuestions).toHaveLength(2);
    expect(jsonRes.validQuestions[0].youtube?.cueNote).toBe('Focus on the 3x4 tense matrix.');
    expect(jsonRes.validQuestions[1].youtube?.cueNote).toBeUndefined();
  });

  it('rejects empty JSON question lists and merges hybrid/alias listening and reading fields', () => {
    const emptyArr = parseTeacherUpload('empty.json', '[]');
    expect(emptyArr.validQuestions).toHaveLength(0);
    expect(emptyArr.errors[0].reason).toContain('0 questions');

    const emptyObj = parseTeacherUpload('empty-obj.json', JSON.stringify({ Questions: [] }));
    expect(emptyObj.validQuestions).toHaveLength(0);
    expect(emptyObj.errors[0].reason).toContain('0 questions');

    const hybridJson = JSON.stringify([
      {
        Skill: 'listening',
        Difficulty: 'medium',
        Prompt: 'What does the speaker advise for nervous learners?',
        Options: ['Stop talking', 'Treat mistakes as feedback', 'Speak faster', 'Memorize lists'],
        CorrectOption: 'B',
        YouTube: { Title: 'BBC Clip', Channel: 'BBC Learning English' },
        YouTubeUrl: 'https://www.youtube.com/watch?v=YAsDeXcYyTg',
        CueNote: 'Focus on speaker mindset advice.',
      },
      {
        Skill: 'reading',
        Difficulty: 'easy',
        Prompt: 'What do urban street trees cool?',
        Options: ['Sidewalk asphalt', 'Subway tracks', 'Mountain snow', 'Deep oceans'],
        CorrectOption: 'A',
        Passage: { Title: 'Tree Shade' },
        PassageText: 'Canopies shade hot asphalt.||Roots slow stormwater.',
      },
    ]);
    const hybridRes = parseTeacherUpload('hybrid.json', hybridJson);
    expect(hybridRes.errors).toHaveLength(0);
    expect(hybridRes.validQuestions).toHaveLength(2);
    expect(hybridRes.validQuestions[0].youtube?.title).toBe('BBC Clip');
    expect(hybridRes.validQuestions[0].youtube?.cueNote).toBe('Focus on speaker mindset advice.');
    expect(hybridRes.validQuestions[1].passage?.title).toBe('Tree Shade');
    expect(hybridRes.validQuestions[1].passage?.paragraphs).toHaveLength(2);

    const aliasCsv = [
      '[note],Skill,Difficulty,Prompt,OptionA,OptionB,OptionC,OptionD,CorrectOption,YouTubeUrl,Title,Channel,Cue,Passage',
      'row1,listening,easy,"Why does grammar organize words?",Clear meaning,Less reading,Faster typing,No nouns,A,https://www.youtube.com/watch?v=eQxrdShOIk8,Grammar Intro,English Class,Watch opening minute,',
      'row2,reading,medium,"Why keep a daily log?",Slower fatigue,Stronger recall,Fewer pages,Less ink,B,,,,,"Paragraph one.||Paragraph two."',
    ].join('\n');
    const aliasRes = parseTeacherUpload('aliases.csv', aliasCsv);
    expect(aliasRes.errors).toHaveLength(0);
    expect(aliasRes.validQuestions).toHaveLength(2);
    expect(aliasRes.validQuestions[0].youtube?.title).toBe('Grammar Intro');
    expect(aliasRes.validQuestions[0].youtube?.channel).toBe('English Class');
    expect(aliasRes.validQuestions[0].youtube?.cueNote).toBe('Watch opening minute');
    expect(aliasRes.validQuestions[1].passage?.paragraphs).toHaveLength(2);
  });
});
