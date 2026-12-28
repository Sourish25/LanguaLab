import { WORD_OF_THE_DAY_BANK, type WordOfTheDayEntry } from './wordOfTheDay';

export type PhoneticsDifficulty = 'easy' | 'medium' | 'hard';
export type IpaGroup = 'vowels' | 'diphthongs' | 'consonants';
export type PhoneticsQuizFocus =
  | 'mixed'
  | 'silent-letters'
  | 'uk-us'
  | 'ipa-match'
  | 'stress-syllables';

export interface PhoneticsWordEntry {
  word: string;
  partOfSpeech: string;
  ukIpa: string;
  usIpa: string;
  ukGuide: string;
  usGuide: string;
  syllables: string[];
  stressIndex: number;
  silentLetters?: string[];
  tip: string;
  example: string;
  difficulty: PhoneticsDifficulty;
  source: 'spotlight' | 'wotd' | 'custom';
}

export interface IpaSoundCard {
  id: string;
  symbol: string;
  label: string;
  group: IpaGroup;
  howToSay: string;
  contrast: string;
  examples: string[];
}

export interface PhoneticsQuizItem {
  id: string;
  focus: Exclude<PhoneticsQuizFocus, 'mixed'>;
  difficulty: PhoneticsDifficulty;
  word: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  tip?: string;
}

export const PHONETICS_SPOTLIGHT_ENTRIES: readonly PhoneticsWordEntry[] = [
  {
    word: 'dictionary',
    partOfSpeech: 'noun',
    ukIpa: '/ˈdɪk.ʃən.ər.i/',
    usIpa: '/ˈdɪk.ʃə.ner.i/',
    ukGuide: 'DIK-shuh-nuh-ree',
    usGuide: 'DIK-shuh-ner-ee',
    syllables: ['dic', 'tio', 'nar', 'y'],
    stressIndex: 0,
    tip: 'British speakers often compress the third syllable ("dik-shun-ree"), while American speakers pronounce a clearer "ner" syllable.',
    example: 'Check the stress mark in the dictionary before giving your speech.',
    difficulty: 'easy',
    source: 'spotlight',
  },
  {
    word: 'schedule',
    partOfSpeech: 'noun / verb',
    ukIpa: '/ˈʃed.juːl/',
    usIpa: '/ˈskedʒ.uːl/',
    ukGuide: 'SHED-yool',
    usGuide: 'SKEJ-ool',
    syllables: ['sched', 'ule'],
    stressIndex: 0,
    tip: 'One of the best-known UK vs US contrasts: British uses a soft "sh" (/ʃ/), American uses a hard "sk" (/sk/).',
    example: 'Our morning workshop schedule starts at nine sharp.',
    difficulty: 'easy',
    source: 'spotlight',
  },
  {
    word: 'pronunciation',
    partOfSpeech: 'noun',
    ukIpa: '/prəˌnʌn.siˈeɪ.ʃən/',
    usIpa: '/prəˌnʌn.siˈeɪ.ʃən/',
    ukGuide: 'pruh-nun-see-AY-shun',
    usGuide: 'pruh-nun-see-AY-shun',
    syllables: ['pro', 'nun', 'ci', 'a', 'tion'],
    stressIndex: 3,
    tip: 'It is "pro-NUN-ci-a-tion", never "pro-NOUN-ci-a-tion". The verb is pronounce, but the noun drops the "o".',
    example: 'Consistent stress practice sharpens your pronunciation quickly.',
    difficulty: 'easy',
    source: 'spotlight',
  },
  {
    word: 'subtle',
    partOfSpeech: 'adjective',
    ukIpa: '/ˈsʌt.əl/',
    usIpa: '/ˈsʌt̬.əl/',
    ukGuide: 'SUT-ul',
    usGuide: 'SUT-ul',
    syllables: ['sub', 'tle'],
    stressIndex: 0,
    silentLetters: ['b'],
    tip: 'The letter "b" is completely silent. Go straight from the short /ʌ/ vowel to /t/.',
    example: 'There was a subtle pause before the speaker answered.',
    difficulty: 'easy',
    source: 'spotlight',
  },
  {
    word: 'debt',
    partOfSpeech: 'noun',
    ukIpa: '/det/',
    usIpa: '/det/',
    ukGuide: 'DET',
    usGuide: 'DET',
    syllables: ['debt'],
    stressIndex: 0,
    silentLetters: ['b'],
    tip: 'The "b" is silent, just like in "doubt" and "subtle". Rhymes with "net" and "set".',
    example: 'They cleared their library debt before the end of term.',
    difficulty: 'easy',
    source: 'spotlight',
  },
  {
    word: 'receipt',
    partOfSpeech: 'noun',
    ukIpa: '/rɪˈsiːt/',
    usIpa: '/rɪˈsiːt/',
    ukGuide: 'ri-SEET',
    usGuide: 'ri-SEET',
    syllables: ['re', 'ceipt'],
    stressIndex: 1,
    silentLetters: ['p'],
    tip: 'Never sound the "p" in receipt. Stress lands clearly on the second syllable ("SEET").',
    example: 'Please save the receipt for the audio equipment order.',
    difficulty: 'easy',
    source: 'spotlight',
  },
  {
    word: 'queue',
    partOfSpeech: 'noun / verb',
    ukIpa: '/kjuː/',
    usIpa: '/kjuː/',
    ukGuide: 'KYOO',
    usGuide: 'KYOO',
    syllables: ['queue'],
    stressIndex: 0,
    silentLetters: ['u', 'e', 'u', 'e'],
    tip: 'All four vowels after "q" are silent as a group; pronounce it identically to the letter name "Q".',
    example: 'Students formed a neat queue outside the language lab.',
    difficulty: 'easy',
    source: 'spotlight',
  },
  {
    word: 'island',
    partOfSpeech: 'noun',
    ukIpa: '/ˈaɪ.lənd/',
    usIpa: '/ˈaɪ.lənd/',
    ukGuide: 'EYE-lund',
    usGuide: 'EYE-lund',
    syllables: ['is', 'land'],
    stressIndex: 0,
    silentLetters: ['s'],
    tip: 'The letter "s" is completely silent. Start directly with the long diphthong /aɪ/.',
    example: 'The ferry reached the quiet island before dusk.',
    difficulty: 'easy',
    source: 'spotlight',
  },
  {
    word: 'plumber',
    partOfSpeech: 'noun',
    ukIpa: '/ˈplʌm.ər/',
    usIpa: '/ˈplʌm.ɚ/',
    ukGuide: 'PLUM-uh',
    usGuide: 'PLUM-er',
    syllables: ['plumb', 'er'],
    stressIndex: 0,
    silentLetters: ['b'],
    tip: 'The final "b" in "plumb" is silent. Notice the non-rhotic UK ending (/ə/) vs rhotic US ending (/ɚ/).',
    example: 'The plumber repaired the leaking pipe in an hour.',
    difficulty: 'easy',
    source: 'spotlight',
  },
  {
    word: 'salmon',
    partOfSpeech: 'noun',
    ukIpa: '/ˈsæm.ən/',
    usIpa: '/ˈsæm.ən/',
    ukGuide: 'SAM-un',
    usGuide: 'SAM-un',
    syllables: ['sal', 'mon'],
    stressIndex: 0,
    silentLetters: ['l'],
    tip: 'Do not pronounce the "l". Blend /s/ directly into /æm/ ("SAM-un").',
    example: 'Grilled salmon with herbs is served every Friday.',
    difficulty: 'easy',
    source: 'spotlight',
  },
  {
    word: 'colonel',
    partOfSpeech: 'noun',
    ukIpa: '/ˈkɜː.nəl/',
    usIpa: '/ˈkɝː.nəl/',
    ukGuide: 'KUR-nul',
    usGuide: 'KUR-nul',
    syllables: ['colo', 'nel'],
    stressIndex: 0,
    tip: 'Despite its spelling, it sounds identical to "kernel". Keep stress strong on the first syllable.',
    example: 'The colonel addressed the cadets during the assembly.',
    difficulty: 'medium',
    source: 'spotlight',
  },
  {
    word: 'comfortable',
    partOfSpeech: 'adjective',
    ukIpa: '/ˈkʌm.fə.tə.bəl/',
    usIpa: '/ˈkʌmf.tər.bəl/',
    ukGuide: 'KUMF-tuh-bul',
    usGuide: 'KUMF-ter-bul',
    syllables: ['com', 'fort', 'a', 'ble'],
    stressIndex: 0,
    tip: 'Most natural speakers use 3 syllables ("KUMF-tuh-bul"), never four heavy beats like "com-FOR-ta-ble".',
    example: 'Feel comfortable pausing briefly between key ideas.',
    difficulty: 'medium',
    source: 'spotlight',
  },
  {
    word: 'vegetable',
    partOfSpeech: 'noun',
    ukIpa: '/ˈvedʒ.tə.bəl/',
    usIpa: '/ˈvedʒ.tə.bəl/',
    ukGuide: 'VEJ-tuh-bul',
    usGuide: 'VEJ-tuh-bul',
    syllables: ['veg', 'e', 'ta', 'ble'],
    stressIndex: 0,
    tip: 'Drop the second "e" in natural speech so it flows smoothly as 3 syllables: "VEJ-tuh-bul".',
    example: 'A fresh vegetable soup makes an easy lunch.',
    difficulty: 'medium',
    source: 'spotlight',
  },
  {
    word: 'chocolate',
    partOfSpeech: 'noun',
    ukIpa: '/ˈtʃɒk.lət/',
    usIpa: '/ˈtʃɑːk.lət/',
    ukGuide: 'CHOK-lut',
    usGuide: 'CHAHK-lut',
    syllables: ['choc', 'o', 'late'],
    stressIndex: 0,
    tip: 'In natural English, chocolate has only 2 syllables ("CHOK-lut"), not 3. UK uses rounded /ɒ/; US uses open /ɑː/.',
    example: 'She ordered hot chocolate during the rainy break.',
    difficulty: 'medium',
    source: 'spotlight',
  },
  {
    word: 'wednesday',
    partOfSpeech: 'noun',
    ukIpa: '/ˈwenz.deɪ/',
    usIpa: '/ˈwenz.deɪ/',
    ukGuide: 'WENZ-day',
    usGuide: 'WENZ-day',
    syllables: ['Wednes', 'day'],
    stressIndex: 0,
    silentLetters: ['d'],
    tip: 'The first "d" is silent, reducing the word to two smooth beats: "WENZ-day".',
    example: 'Our speaking clinic meets every Wednesday afternoon.',
    difficulty: 'medium',
    source: 'spotlight',
  },
  {
    word: 'library',
    partOfSpeech: 'noun',
    ukIpa: '/ˈlaɪ.brər.i/',
    usIpa: '/ˈlaɪ.brer.i/',
    ukGuide: 'LYE-bruh-ree',
    usGuide: 'LYE-brer-ee',
    syllables: ['li', 'brar', 'y'],
    stressIndex: 0,
    tip: 'Keep the first "r" clear so it stays "LYE-brer-ee" rather than "LYE-ber-ee".',
    example: 'Borrow the phonetics workbook from the campus library.',
    difficulty: 'medium',
    source: 'spotlight',
  },
  {
    word: 'often',
    partOfSpeech: 'adverb',
    ukIpa: '/ˈɒf.ən/',
    usIpa: '/ˈɔːf.ən/',
    ukGuide: 'OF-un (or OF-tun)',
    usGuide: 'AWF-un (or AWF-tun)',
    syllables: ['of', 'ten'],
    stressIndex: 0,
    silentLetters: ['t'],
    tip: 'Both silent-"t" and sounded-"t" are accepted today, though silent-"t" is the most common neutral form.',
    example: 'Good speakers often review their own recordings.',
    difficulty: 'medium',
    source: 'spotlight',
  },
  {
    word: 'chaos',
    partOfSpeech: 'noun',
    ukIpa: '/ˈkeɪ.ɒs/',
    usIpa: '/ˈkeɪ.ɑːs/',
    ukGuide: 'KAY-os',
    usGuide: 'KAY-ahs',
    syllables: ['cha', 'os'],
    stressIndex: 0,
    tip: 'The "ch" is pronounced hard /k/ (from Greek), never /tʃ/ as in "chair".',
    example: 'Clear planning prevents chaos during live group debates.',
    difficulty: 'medium',
    source: 'spotlight',
  },
  {
    word: 'archive',
    partOfSpeech: 'noun / verb',
    ukIpa: '/ˈɑː.kaɪv/',
    usIpa: '/ˈɑːr.kaɪv/',
    ukGuide: 'AR-kyve',
    usGuide: 'AR-kyve',
    syllables: ['ar', 'chive'],
    stressIndex: 0,
    tip: 'Use hard /k/ for "ch" and a long /aɪ/ diphthong in the second syllable.',
    example: 'Your speaking recordings stay in the archive for 90 days.',
    difficulty: 'medium',
    source: 'spotlight',
  },
  {
    word: 'garage',
    partOfSpeech: 'noun',
    ukIpa: '/ˈɡær.ɑːʒ/',
    usIpa: '/ɡəˈrɑːʒ/',
    ukGuide: 'GAIR-ahzh',
    usGuide: 'guh-RAHZH',
    syllables: ['ga', 'rage'],
    stressIndex: 0,
    tip: 'British English usually stresses the first syllable ("GAIR-ahzh"); American English stresses the second ("guh-RAHZH").',
    example: 'Park the bicycles beside the north garage entrance.',
    difficulty: 'medium',
    source: 'spotlight',
  },
  {
    word: 'entrepreneur',
    partOfSpeech: 'noun',
    ukIpa: '/ˌɒn.trə.prəˈnɜːr/',
    usIpa: '/ˌɑːn.trə.prəˈnɝː/',
    ukGuide: 'on-truh-pruh-NUR',
    usGuide: 'ahn-truh-pruh-NUR',
    syllables: ['en', 'tre', 'pre', 'neur'],
    stressIndex: 3,
    tip: 'Notice the French origin: main stress always drops onto the final syllable "neur".',
    example: 'The young entrepreneur pitched her idea with calm clarity.',
    difficulty: 'hard',
    source: 'spotlight',
  },
  {
    word: 'epitome',
    partOfSpeech: 'noun',
    ukIpa: '/ɪˈpɪt.ə.mi/',
    usIpa: '/ɪˈpɪt̬.ə.mi/',
    ukGuide: 'ih-PIT-uh-mee',
    usGuide: 'ih-PIT-uh-mee',
    syllables: ['e', 'pit', 'o', 'me'],
    stressIndex: 1,
    tip: 'Never say "EP-ih-tohm". The final "e" is sounded as /i/, giving 4 syllables.',
    example: 'Her essay was the epitome of concise, persuasive writing.',
    difficulty: 'hard',
    source: 'spotlight',
  },
  {
    word: 'hyperbole',
    partOfSpeech: 'noun',
    ukIpa: '/haɪˈpɜː.bə.li/',
    usIpa: '/haɪˈpɝː.bə.li/',
    ukGuide: 'hy-PUR-buh-lee',
    usGuide: 'hy-PUR-buh-lee',
    syllables: ['hy', 'per', 'bo', 'le'],
    stressIndex: 1,
    tip: 'Just like "epitome", the final "e" is pronounced "lee". Avoid saying "HY-per-bowl".',
    example: 'Saying a lecture lasted a million years is pure hyperbole.',
    difficulty: 'hard',
    source: 'spotlight',
  },
  {
    word: 'genre',
    partOfSpeech: 'noun',
    ukIpa: '/ˈʒɒn.rə/',
    usIpa: '/ˈʒɑːn.rə/',
    ukGuide: 'ZHON-ruh',
    usGuide: 'ZHAHN-ruh',
    syllables: ['gen', 're'],
    stressIndex: 0,
    tip: 'Open with the soft voiced sound /ʒ/ (the middle sound in "measure" and "vision").',
    example: 'Science journalism is a demanding nonfiction genre.',
    difficulty: 'hard',
    source: 'spotlight',
  },
  {
    word: 'advertisement',
    partOfSpeech: 'noun',
    ukIpa: '/ədˈvɜː.tɪs.mənt/',
    usIpa: '/ˌæd.vɝːˈtaɪz.mənt/',
    ukGuide: 'ad-VUR-tis-munt',
    usGuide: 'ad-ver-TYZE-munt',
    syllables: ['ad', 'ver', 'tise', 'ment'],
    stressIndex: 1,
    tip: 'British stresses syllable #2 with short "-tis-"; American stresses syllable #3 with long "-TYZE-".',
    example: 'Read the advertisement critically before clicking any link.',
    difficulty: 'hard',
    source: 'spotlight',
  },
  {
    word: 'fatigue',
    partOfSpeech: 'noun',
    ukIpa: '/fəˈtiːɡ/',
    usIpa: '/fəˈtiːɡ/',
    ukGuide: 'fuh-TEEG',
    usGuide: 'fuh-TEEG',
    syllables: ['fa', 'tigue'],
    stressIndex: 1,
    silentLetters: ['u', 'e'],
    tip: 'The final "-gue" makes a single hard /ɡ/ sound. Keep vowel /iː/ long and clear.',
    example: 'Take short breaks between drills to avoid vocal fatigue.',
    difficulty: 'hard',
    source: 'spotlight',
  },
  {
    word: 'laboratory',
    partOfSpeech: 'noun',
    ukIpa: '/ləˈbɒr.ə.tər.i/',
    usIpa: '/ˈlæb.rə.tɔːr.i/',
    ukGuide: 'luh-BOR-uh-tree',
    usGuide: 'LAB-ruh-tor-ee',
    syllables: ['lab', 'o', 'ra', 'to', 'ry'],
    stressIndex: 1,
    tip: 'Notice the dramatic stress shift: UK hits syllable #2 ("BOR"), US hits syllable #1 ("LAB").',
    example: 'Head straight to the communication laboratory after lunch.',
    difficulty: 'hard',
    source: 'spotlight',
  },
  {
    word: 'knight',
    partOfSpeech: 'noun',
    ukIpa: '/naɪt/',
    usIpa: '/naɪt/',
    ukGuide: 'NYTE',
    usGuide: 'NYTE',
    syllables: ['knight'],
    stressIndex: 0,
    silentLetters: ['k', 'g', 'h'],
    tip: 'Pronounced identically to "night". Both initial "k" and middle "gh" stay silent.',
    example: 'The legend tells of a knight who valued honesty above gold.',
    difficulty: 'easy',
    source: 'spotlight',
  },
] as const;

export const IPA_SOUND_CARDS: readonly IpaSoundCard[] = [
  // Vowels
  { id: 'v-i-short', symbol: 'ɪ', label: 'Short I', group: 'vowels', howToSay: 'Relax your tongue slightly lower than /iː/ and keep the sound crisp and brief.', contrast: 'ship vs sheep', examples: ['sit', 'rhythm', 'busy'] },
  { id: 'v-i-long', symbol: 'iː', label: 'Long EE', group: 'vowels', howToSay: 'Spread lips gently, lift the front of the tongue high, and hold the sound steady.', contrast: 'sheep vs ship', examples: ['receipt', 'clean', 'speech'] },
  { id: 'v-e', symbol: 'e', label: 'Short E', group: 'vowels', howToSay: 'Drop the jaw slightly more than /ɪ/ with lips relaxed and neutral.', contrast: 'bed vs bad', examples: ['debt', 'said', 'weather'] },
  { id: 'v-ae', symbol: 'æ', label: 'Flat A', group: 'vowels', howToSay: 'Open the jaw wide and pull tongue forward and low.', contrast: 'bad vs bed', examples: ['salmon', 'accent', 'clarity'] },
  { id: 'v-u-short', symbol: 'ʊ', label: 'Short OO', group: 'vowels', howToSay: 'Loosely round lips with the back of the tongue raised moderately.', contrast: 'full vs fool', examples: ['book', 'should', 'could'] },
  { id: 'v-u-long', symbol: 'uː', label: 'Long OO', group: 'vowels', howToSay: 'Round lips tightly forward and sustain a smooth back vowel.', contrast: 'fool vs full', examples: ['queue', 'route', 'fluency'] },
  { id: 'v-schwa', symbol: 'ə', label: 'Schwa', group: 'vowels', howToSay: 'The most common English sound. Keep jaw, tongue, and lips completely relaxed and quick.', contrast: 'unstressed "a" in about', examples: ['about', 'subtle', 'comfortable'] },
  { id: 'v-wedge', symbol: 'ʌ', label: 'Short U', group: 'vowels', howToSay: 'Slightly open jaw, tongue low-center, short punchy release.', contrast: 'cut vs cot', examples: ['subtle', 'plumber', 'tongue'] },
  { id: 'v-er', symbol: 'ɜː', label: 'Long ER', group: 'vowels', howToSay: 'Centralize the tongue; US speakers curl the tip softly upward for rhotic color.', contrast: 'bird vs bed', examples: ['colonel', 'learn', 'word'] },
  { id: 'v-ar', symbol: 'ɑː', label: 'Open AH', group: 'vowels', howToSay: 'Open the mouth generously with the tongue flat and back.', contrast: 'calm vs come', examples: ['archive', 'calm', 'father'] },
  { id: 'v-aw', symbol: 'ɔː', label: 'Long AW', group: 'vowels', howToSay: 'Round lips moderately with the tongue low-back.', contrast: 'caught vs cot', examples: ['thought', 'broad', 'pause'] },
  { id: 'v-o-uk', symbol: 'ɒ', label: 'UK Short O', group: 'vowels', howToSay: 'Common in British English; round lips gently while keeping the sound short.', contrast: 'hot (UK) vs hot (US /ɑː/)', examples: ['chaos', 'chocolate', 'often'] },

  // Diphthongs
  { id: 'd-ei', symbol: 'eɪ', label: 'AY Glide', group: 'diphthongs', howToSay: 'Start at /e/ and glide smoothly upward toward /ɪ/.', contrast: 'wait vs wet', examples: ['chaos', 'pronunciation', 'say'] },
  { id: 'd-ai', symbol: 'aɪ', label: 'EYE Glide', group: 'diphthongs', howToSay: 'Begin with open /a/ and finish cleanly near /ɪ/.', contrast: 'site vs sat', examples: ['island', 'archive', 'knight'] },
  { id: 'd-oi', symbol: 'ɔɪ', label: 'OY Glide', group: 'diphthongs', howToSay: 'Start rounded at /ɔː/ and glide forward to /ɪ/.', contrast: 'voice vs vice', examples: ['voice', 'choice', 'poise'] },
  { id: 'd-au', symbol: 'aʊ', label: 'OW Glide', group: 'diphthongs', howToSay: 'Open wide then round lips inward toward /ʊ/.', contrast: 'now vs no', examples: ['doubt', 'loud', 'sound'] },
  { id: 'd-ou', symbol: 'əʊ / oʊ', label: 'OH Glide', group: 'diphthongs', howToSay: 'UK glides from neutral /ə/ to /ʊ/; US starts slightly rounder at /o/.', contrast: 'boat vs bought', examples: ['focus', 'note', 'tone'] },
  { id: 'd-ia', symbol: 'ɪə', label: 'EAR Glide', group: 'diphthongs', howToSay: 'High front /ɪ/ dropping smoothly to relaxed schwa /ə/ (UK) or /r/ (US).', contrast: 'here vs her', examples: ['clear', 'career', 'idea'] },
  { id: 'd-ea', symbol: 'eə', label: 'AIR Glide', group: 'diphthongs', howToSay: 'Start at open /e/ and slide gently back to /ə/ (UK) or /r/ (US).', contrast: 'fair vs far', examples: ['pair', 'share', 'aware'] },

  // Consonants
  { id: 'c-th-u', symbol: 'θ', label: 'Soft TH', group: 'consonants', howToSay: 'Place tongue tip lightly between teeth and blow steady air with zero voice.', contrast: 'think vs sink', examples: ['think', 'myth', 'breath'] },
  { id: 'c-th-v', symbol: 'ð', label: 'Voiced TH', group: 'consonants', howToSay: 'Same tongue position as /θ/, but turn on vocal cord vibration.', contrast: 'they vs day', examples: ['rhythm', 'breathe', 'smooth'] },
  { id: 'c-sh', symbol: 'ʃ', label: 'SH Sound', group: 'consonants', howToSay: 'Push lips forward slightly and blow soft air over the mid-tongue.', contrast: 'she vs see', examples: ['schedule (UK)', 'nation', 'sharp'] },
  { id: 'c-zh', symbol: 'ʒ', label: 'ZH Sound', group: 'consonants', howToSay: 'Same mouth shape as /ʃ/, adding smooth vocal cord vibration.', contrast: 'vision vs mission', examples: ['genre', 'garage', 'measure'] },
  { id: 'c-ch', symbol: 'tʃ', label: 'CH Sound', group: 'consonants', howToSay: 'Brief tongue stop at /t/ released directly into /ʃ/.', contrast: 'chair vs share', examples: ['chocolate', 'speech', 'coach'] },
  { id: 'c-dg', symbol: 'dʒ', label: 'Soft J', group: 'consonants', howToSay: 'Voiced partner of /tʃ/: brief /d/ stop released into /ʒ/.', contrast: 'badge vs batch', examples: ['schedule (US)', 'vegetable', 'judge'] },
  { id: 'c-ng', symbol: 'ŋ', label: 'NG Sound', group: 'consonants', howToSay: 'Lift the back of the tongue to the soft palate so air flows through the nose.', contrast: 'sing vs sin', examples: ['speaking', 'length', 'rhythm'] },
  { id: 'c-v', symbol: 'v', label: 'Labiodental V', group: 'consonants', howToSay: 'Touch upper front teeth lightly to bottom lip and vibrate voice continuously.', contrast: 'vest vs west', examples: ['voice', 'verify', 'active'] },
  { id: 'c-w', symbol: 'w', label: 'Rounded W', group: 'consonants', howToSay: 'Round lips tightly without teeth touching, then glide quickly into the vowel.', contrast: 'west vs vest', examples: ['wednesday', 'word', 'warm'] },
  { id: 'c-r', symbol: 'r', label: 'English R', group: 'consonants', howToSay: 'Curl tongue tip gently upward near the roof without tapping it.', contrast: 'read vs lead', examples: ['receipt', 'library', 'clarity'] },
] as const;

export const PHONETICS_QUIZ_BANK: readonly PhoneticsQuizItem[] = [
  {
    id: 'pq-sl-1',
    focus: 'silent-letters',
    difficulty: 'easy',
    word: 'subtle',
    prompt: 'Which letter is completely silent in "subtle"?',
    options: ['s', 'b', 't', 'l'],
    correctIndex: 1,
    explanation: 'In "subtle" (/ˈsʌt.əl/), the letter "b" is silent. Say "SUT-ul".',
  },
  {
    id: 'pq-sl-2',
    focus: 'silent-letters',
    difficulty: 'easy',
    word: 'receipt',
    prompt: 'Which letter is silent in "receipt"?',
    options: ['r', 'c', 'p', 't'],
    correctIndex: 2,
    explanation: 'The "p" is silent in "receipt" (/rɪˈsiːt/). Stress falls on the second syllable.',
  },
  {
    id: 'pq-sl-3',
    focus: 'silent-letters',
    difficulty: 'easy',
    word: 'island',
    prompt: 'Which letter should NOT be pronounced in "island"?',
    options: ['i', 's', 'l', 'd'],
    correctIndex: 1,
    explanation: 'The "s" is silent in "island" (/ˈaɪ.lənd/). Start directly with "EYE".',
  },
  {
    id: 'pq-sl-4',
    focus: 'silent-letters',
    difficulty: 'easy',
    word: 'salmon',
    prompt: 'Pick the silent letter inside "salmon".',
    options: ['s', 'a', 'l', 'm'],
    correctIndex: 2,
    explanation: 'Do not sound the "l" in "salmon" (/ˈsæm.ən/). Say "SAM-un".',
  },
  {
    id: 'pq-sl-5',
    focus: 'silent-letters',
    difficulty: 'medium',
    word: 'wednesday',
    prompt: 'Which silent letter disappears in natural pronunciation of "Wednesday"?',
    options: ['First d', 'n', 's', 'Second d'],
    correctIndex: 0,
    explanation: 'The first "d" is silent, reducing "Wednesday" to /ˈwenz.deɪ/ ("WENZ-day").',
  },
  {
    id: 'pq-sl-6',
    focus: 'silent-letters',
    difficulty: 'hard',
    word: 'fatigue',
    prompt: 'In "fatigue" (/fəˈtiːɡ/), which ending letters stay silent after the /ɡ/ sound?',
    options: ['i-g', 't-i', 'u-e', 'f-a'],
    correctIndex: 2,
    explanation: 'The trailing "ue" is silent; "-gue" simply signals a hard /ɡ/ sound.',
  },
  {
    id: 'pq-ukus-1',
    focus: 'uk-us',
    difficulty: 'easy',
    word: 'schedule',
    prompt: 'How does the opening sound of "schedule" differ between British and American English?',
    options: [
      'UK uses /ʃ/ ("sh"), US uses /sk/',
      'UK uses /k/, US uses /s/',
      'UK uses /tʃ/, US uses /dʒ/',
      'Both drop the first syllable',
    ],
    correctIndex: 0,
    explanation: 'British says /ˈʃed.juːl/ ("SHED-yool") while American says /ˈskedʒ.uːl/ ("SKEJ-ool"). Both are accepted on CLSL.',
  },
  {
    id: 'pq-ukus-2',
    focus: 'uk-us',
    difficulty: 'medium',
    word: 'garage',
    prompt: 'Where does the primary stress fall in British vs American "garage"?',
    options: [
      'UK: 1st syllable · US: 2nd syllable',
      'UK: 2nd syllable · US: 1st syllable',
      'Both stress the 2nd syllable only',
      'Both stress the 1st syllable only',
    ],
    correctIndex: 0,
    explanation: 'UK typically says /ˈɡær.ɑːʒ/ (GAIR-ahzh), whereas US says /ɡəˈrɑːʒ/ (guh-RAHZH).',
  },
  {
    id: 'pq-ukus-3',
    focus: 'uk-us',
    difficulty: 'hard',
    word: 'advertisement',
    prompt: 'Which pattern matches standard UK vs US pronunciation of "advertisement"?',
    options: [
      'UK stresses "-VER-" (/ədˈvɜː.tɪs.mənt/), US stresses "-TISE-" (/ˌæd.vɝːˈtaɪz.mənt/)',
      'Both drop the "-ment" ending',
      'UK uses long /aɪ/, US uses short /ɪ/',
      'UK stresses "AD-", US stresses "-MENT"',
    ],
    correctIndex: 0,
    explanation: 'British hits syllable #2 ("ad-VUR-tis-munt"), while American hits syllable #3 ("ad-ver-TYZE-munt").',
  },
  {
    id: 'pq-ukus-4',
    focus: 'uk-us',
    difficulty: 'hard',
    word: 'laboratory',
    prompt: 'Which syllable carries primary stress in American English "laboratory"?',
    options: ['1st (LAB)', '2nd (BO)', '3rd (RA)', '4th (TO)'],
    correctIndex: 0,
    explanation: 'US English stresses the 1st syllable ("LAB-ruh-tor-ee"), while UK English stresses the 2nd ("luh-BOR-uh-tree").',
  },
  {
    id: 'pq-ipa-1',
    focus: 'ipa-match',
    difficulty: 'easy',
    word: 'genre',
    prompt: 'Which word starts with the voiced sound /ʒ/ (the middle sound in "vision")?',
    options: ['chair', 'genre', 'sharp', 'think'],
    correctIndex: 1,
    explanation: '"Genre" (/ˈʒɒn.rə/) starts with /ʒ/, the voiced partner of /ʃ/.',
  },
  {
    id: 'pq-ipa-2',
    focus: 'ipa-match',
    difficulty: 'medium',
    word: 'colonel',
    prompt: 'Which English word matches the IPA transcription /ˈkɜː.nəl/ (UK) / /ˈkɝː.nəl/ (US)?',
    options: ['colonial', 'colonel', 'canal', 'council'],
    correctIndex: 1,
    explanation: 'Although spelled "colonel", it sounds identical to "kernel".',
  },
  {
    id: 'pq-ipa-3',
    focus: 'ipa-match',
    difficulty: 'medium',
    word: 'chaos',
    prompt: 'Which initial consonant sound begins the word "chaos"?',
    options: ['/tʃ/ as in chair', '/ʃ/ as in shell', '/k/ as in key', '/s/ as in sea'],
    correctIndex: 2,
    explanation: 'Because "chaos" comes from Greek, its "ch" represents hard /k/ (/ˈkeɪ.ɒs/).',
  },
  {
    id: 'pq-ipa-4',
    focus: 'ipa-match',
    difficulty: 'easy',
    word: 'think',
    prompt: 'Which IPA symbol represents the unvoiced "th" sound in "think" and "myth"?',
    options: ['/ð/', '/θ/', '/ʃ/', '/ŋ/'],
    correctIndex: 1,
    explanation: '/θ/ is unvoiced (air only, as in "think"). /ð/ is voiced (vocal cords vibrate, as in "they").',
  },
  {
    id: 'pq-st-1',
    focus: 'stress-syllables',
    difficulty: 'easy',
    word: 'pronunciation',
    prompt: 'Which syllable receives primary stress in "pronunciation"?',
    options: ['pro (1st)', 'nun (2nd)', 'ci (3rd)', 'a (4th)'],
    correctIndex: 3,
    explanation: 'Say "pruh-nun-see-AY-shun". Primary stress always falls on the fourth syllable "a".',
  },
  {
    id: 'pq-st-2',
    focus: 'stress-syllables',
    difficulty: 'medium',
    word: 'comfortable',
    prompt: 'How many syllables are typically spoken in natural "comfortable"?',
    options: ['2 syllables', '3 syllables', '4 heavy syllables', '5 syllables'],
    correctIndex: 1,
    explanation: 'Natural UK/US speech compresses it to 3 beats: "KUMF-tuh-bul".',
  },
  {
    id: 'pq-st-3',
    focus: 'stress-syllables',
    difficulty: 'hard',
    word: 'epitome',
    prompt: 'How is the final letter "e" pronounced in "epitome" (/ɪˈpɪt.ə.mi/)?',
    options: ['Silent', 'Like "oh"', 'Like "ee" (/i/)', 'Like "ay"'],
    correctIndex: 2,
    explanation: 'From Greek, the final "e" sounds like "ee", giving 4 syllables: "ih-PIT-uh-mee".',
  },
  {
    id: 'pq-st-4',
    focus: 'stress-syllables',
    difficulty: 'hard',
    word: 'entrepreneur',
    prompt: 'Which syllable carries the main stress in "entrepreneur"?',
    options: ['en (1st)', 'tre (2nd)', 'pre (3rd)', 'neur (4th)'],
    correctIndex: 3,
    explanation: 'Stress falls on the final syllable: "on-truh-pruh-NUR".',
  },
] as const;

export function getCambridgePronunciationUrl(word: string): string {
  const slug = word
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-');
  return `https://dictionary.cambridge.org/pronunciation/english/${encodeURIComponent(slug || 'dictionary')}`;
}

function wotdToPhoneticsEntry(entry: WordOfTheDayEntry): PhoneticsWordEntry {
  const parts = entry.syllables.split('·').map((s) => s.trim()).filter(Boolean);
  const pronChunks = entry.pronunciation.split(/[\s-]+/).map((s) => s.trim()).filter(Boolean);
  const stressIdx = pronChunks.findIndex((chunk) => {
    const letters = chunk.replace(/[^A-Za-z]/g, '');
    return letters.length > 0 && letters === letters.toUpperCase();
  });
  const clampedStress = stressIdx === -1 ? 0 : Math.min(stressIdx, Math.max(0, parts.length - 1));
  const ukIpa = entry.phonetic;
  // Subtle authentic US display variant when UK trailing /r/ or /ɒ/ appears
  const usIpa = entry.phonetic
    .replace(/ɒ/g, 'ɑː')
    .replace(/ɜːr/g, 'ɝː')
    .replace(/ər\//g, 'ɚ/');
  return {
    word: entry.word.toLowerCase(),
    partOfSpeech: entry.partOfSpeech,
    ukIpa,
    usIpa,
    ukGuide: entry.pronunciation,
    usGuide: entry.pronunciation,
    syllables: parts.length > 0 ? parts : [entry.word],
    stressIndex: clampedStress,
    tip: entry.meaning,
    example: entry.example,
    difficulty: entry.syllableCount >= 4 ? 'hard' : entry.syllableCount === 3 ? 'medium' : 'easy',
    source: 'wotd',
  };
}

export function lookupPhoneticsEntry(rawQuery: string): PhoneticsWordEntry {
  const clean = rawQuery.trim().toLowerCase();
  if (!clean) return PHONETICS_SPOTLIGHT_ENTRIES[0];

  const exactSpot = PHONETICS_SPOTLIGHT_ENTRIES.find((e) => e.word.toLowerCase() === clean);
  if (exactSpot) return exactSpot;

  const exactWotd = WORD_OF_THE_DAY_BANK.find((e) => e.word.toLowerCase() === clean);
  if (exactWotd) return wotdToPhoneticsEntry(exactWotd);

  const prefixSpot = PHONETICS_SPOTLIGHT_ENTRIES.find((e) => e.word.toLowerCase().startsWith(clean));
  if (prefixSpot) return prefixSpot;

  const prefixWotd = WORD_OF_THE_DAY_BANK.find((e) => e.word.toLowerCase().startsWith(clean));
  if (prefixWotd) return wotdToPhoneticsEntry(prefixWotd);

  return {
    word: rawQuery.trim(),
    partOfSpeech: 'custom lookup',
    ukIpa: 'Tap Listen (UK) or Open Cambridge',
    usIpa: 'Tap Listen (US) or Open Cambridge',
    ukGuide: 'Live UK speech synthesis',
    usGuide: 'Live US speech synthesis',
    syllables: [rawQuery.trim()],
    stressIndex: 0,
    tip: 'This word is outside CLSL’s built-in 648-word IPA index. Listen using UK/US voices below, practice speaking it aloud, or open the Cambridge Dictionary reference link for full IPA.',
    example: rawQuery.trim(),
    difficulty: 'medium',
    source: 'custom',
  };
}

function shuffleArr<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildLearnPhoneticsQuiz(options: {
  focus: PhoneticsQuizFocus;
  difficulty: 'all' | PhoneticsDifficulty;
  count?: number;
}): PhoneticsQuizItem[] {
  const count = options.count ?? 6;
  const curated = PHONETICS_QUIZ_BANK.filter((item) => {
    if (options.focus !== 'mixed' && item.focus !== options.focus) return false;
    if (options.difficulty !== 'all' && item.difficulty !== options.difficulty) return false;
    return true;
  });

  const selected: PhoneticsQuizItem[] = shuffleArr(curated).slice(0, count);

  // Fill remaining slots dynamically from WORD_OF_THE_DAY_BANK when mixed or stress/ipa focused
  if (
    selected.length < count &&
    (options.focus === 'mixed' || options.focus === 'stress-syllables' || options.focus === 'ipa-match')
  ) {
    const multi = WORD_OF_THE_DAY_BANK.filter((w) => w.syllableCount >= 2);
    const pool = shuffleArr(multi);
    for (let i = 0; i < pool.length && selected.length < count; i += 1) {
      const w = pool[i];
      const parts = w.syllables.split('·').map((s) => s.trim()).filter(Boolean);
      const pronChunks = w.pronunciation.split(/[\s-]+/).map((s) => s.trim()).filter(Boolean);
      const sIdx = Math.max(
        0,
        Math.min(
          parts.length - 1,
          pronChunks.findIndex((c) => {
            const l = c.replace(/[^A-Za-z]/g, '');
            return l.length > 0 && l === l.toUpperCase();
          }),
        ),
      );
      if (options.focus === 'ipa-match') {
        const wrong = shuffleArr(multi.filter((x) => x.phonetic !== w.phonetic))
          .slice(0, 3)
          .map((x) => x.phonetic);
        const opts = shuffleArr([w.phonetic, ...wrong]);
        selected.push({
          id: `dyn-ipa-${w.word}-${i}`,
          focus: 'ipa-match',
          difficulty: w.syllableCount >= 4 ? 'hard' : 'medium',
          word: w.word,
          prompt: `Which IPA transcription matches "${w.word}"?`,
          options: opts,
          correctIndex: opts.indexOf(w.phonetic),
          explanation: `"${w.word}" is pronounced ${w.pronunciation} (${w.phonetic}).`,
        });
      } else {
        const correctLabel = `${parts[sIdx]} (syllable #${sIdx + 1})`;
        const baseOpts = parts.slice(0, 4).map((p, idx) => `${p} (syllable #${idx + 1})`);
        const fillers = ['al', 'tion', 'ment', 'er'];
        while (baseOpts.length < 4) {
          baseOpts.push(`${fillers[baseOpts.length % fillers.length]} (syllable #${baseOpts.length + 1})`);
        }
        if (!baseOpts.includes(correctLabel)) baseOpts[0] = correctLabel;
        const opts = shuffleArr(baseOpts);
        selected.push({
          id: `dyn-st-${w.word}-${i}`,
          focus: 'stress-syllables',
          difficulty: w.syllableCount >= 4 ? 'hard' : 'medium',
          word: w.word,
          prompt: `Which syllable gets the primary stress in "${w.syllables}"?`,
          options: opts,
          correctIndex: opts.indexOf(correctLabel),
          explanation: `Primary stress in "${w.word}" falls on "${parts[sIdx]}" (${w.pronunciation}).`,
        });
      }
    }
  }

  return selected;
}
