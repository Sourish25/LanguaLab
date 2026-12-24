import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playSound } from '../domain/soundFx';
import { formatDurationLabel, formatTimerClock } from '../domain/time';
import { toCanonicalEnglishToken } from '../domain/ukUsVariants';
import type { LiveArenaSessionRecord, UserSession } from '../types/domain';
import { ArrowLeftIcon, SoundOnIcon, SpeakingIcon, TimerIcon, TrophyIcon } from './Icons';

export type BlitzDifficulty = 'easy' | 'medium' | 'hard';
type BlitzDurationSec = 30 | 60 | 90;
type BlitzAccent = 'en-US' | 'en-GB';

interface BlitzWord {
  word: string;
  ipa: string;
  syllables: string;
}

const HIGH_SCORE_STORAGE_KEY = 'langualab:speed-pronunciation:best:v1';

const WORD_BANK: Record<BlitzDifficulty, readonly BlitzWord[]> = {
  easy: [
    { word: 'clarity', ipa: '/ˈklær.ɪ.ti/', syllables: 'CLAR-i-ty' },
    { word: 'listen', ipa: '/ˈlɪs.ən/', syllables: 'LIS-ten' },
    { word: 'honest', ipa: '/ˈɒn.ɪst/', syllables: 'HON-est' },
    { word: 'focus', ipa: '/ˈfəʊ.kəs/', syllables: 'FO-cus' },
    { word: 'answer', ipa: '/ˈɑːn.sər/', syllables: 'AN-swer' },
    { word: 'rhythm', ipa: '/ˈrɪð.əm/', syllables: 'RHY-thm' },
    { word: 'debate', ipa: '/dɪˈbeɪt/', syllables: 'de-BATE' },
    { word: 'fluency', ipa: '/ˈfluː.ən.si/', syllables: 'FLU-en-cy' },
    { word: 'campus', ipa: '/ˈkæm.pəs/', syllables: 'CAM-pus' },
    { word: 'mentor', ipa: '/ˈmen.tɔːr/', syllables: 'MEN-tor' },
    { word: 'purpose', ipa: '/ˈpɜː.pəs/', syllables: 'PUR-pose' },
    { word: 'balance', ipa: '/ˈbæl.əns/', syllables: 'BAL-ance' },
    { word: 'speech', ipa: '/spiːtʃ/', syllables: 'SPEECH' },
    { word: 'bridge', ipa: '/brɪdʒ/', syllables: 'BRIDGE' },
    { word: 'growth', ipa: '/ɡrəʊθ/', syllables: 'GROWTH' },
    { word: 'signal', ipa: '/ˈsɪɡ.nəl/', syllables: 'SIG-nal' },
    { word: 'method', ipa: '/ˈmeθ.əd/', syllables: 'METH-od' },
    { word: 'talent', ipa: '/ˈtæl.ənt/', syllables: 'TAL-ent' },
    { word: 'effort', ipa: '/ˈef.ət/', syllables: 'EF-fort' },
    { word: 'volume', ipa: '/ˈvɒl.juːm/', syllables: 'VOL-ume' },
    { word: 'accent', ipa: '/ˈæk.sənt/', syllables: 'AC-cent' },
    { word: 'subtle', ipa: '/ˈsʌt.əl/', syllables: 'SUB-tle' },
    { word: 'client', ipa: '/ˈklaɪ.ənt/', syllables: 'CLI-ent' },
    { word: 'review', ipa: '/rɪˈvjuː/', syllables: 're-VIEW' },
  ],
  medium: [
    { word: 'articulate', ipa: '/ɑːˈtɪk.jʊ.lət/', syllables: 'ar-TIC-u-late' },
    { word: 'resilience', ipa: '/rɪˈzɪl.jəns/', syllables: 're-SIL-ience' },
    { word: 'perspective', ipa: '/pəˈspek.tɪv/', syllables: 'per-SPEC-tive' },
    { word: 'confidence', ipa: '/ˈkɒn.fɪ.dəns/', syllables: 'CON-fi-dence' },
    { word: 'vocabulary', ipa: '/vəˈkæb.jʊ.lər.i/', syllables: 'vo-CAB-u-lar-y' },
    { word: 'synthesis', ipa: '/ˈsɪn.θə.sɪs/', syllables: 'SYN-the-sis' },
    { word: 'eloquent', ipa: '/ˈel.ə.kwənt/', syllables: 'EL-o-quent' },
    { word: 'strategy', ipa: '/ˈstræt.ə.dʒi/', syllables: 'STRAT-e-gy' },
    { word: 'leadership', ipa: '/ˈliː.də.ʃɪp/', syllables: 'LEAD-er-ship' },
    { word: 'empathy', ipa: '/ˈem.pə.θi/', syllables: 'EM-pa-thy' },
    { word: 'precision', ipa: '/prɪˈsɪʒ.ən/', syllables: 'pre-CI-sion' },
    { word: 'consensus', ipa: '/kənˈsen.səs/', syllables: 'con-SEN-sus' },
    { word: 'dialogue', ipa: '/ˈdaɪ.ə.lɒɡ/', syllables: 'DI-a-logue' },
    { word: 'rehearsal', ipa: '/rɪˈhɜː.səl/', syllables: 're-HEAR-sal' },
    { word: 'nuance', ipa: '/ˈnjuː.ɑːns/', syllables: 'NU-ance' },
    { word: 'critique', ipa: '/krɪˈtiːk/', syllables: 'cri-TIQUE' },
    { word: 'momentum', ipa: '/məˈmen.təm/', syllables: 'mo-MEN-tum' },
    { word: 'schedule', ipa: '/ˈʃed.juːl/', syllables: 'SCHED-ule' },
    { word: 'emphasis', ipa: '/ˈem.fə.sɪs/', syllables: 'EM-pha-sis' },
    { word: 'feedback', ipa: '/ˈfiːd.bæk/', syllables: 'FEED-back' },
    { word: 'colleague', ipa: '/ˈkɒl.iːɡ/', syllables: 'COL-league' },
    { word: 'coherent', ipa: '/kəʊˈhɪə.rənt/', syllables: 'co-HE-rent' },
    { word: 'initiative', ipa: '/ɪˈnɪʃ.ə.tɪv/', syllables: 'in-I-tia-tive' },
    { word: 'hypothesis', ipa: '/haɪˈpɒθ.ə.sɪs/', syllables: 'hy-POTH-e-sis' },
  ],
  hard: [
    { word: 'pronunciation', ipa: '/prəˌnʌn.siˈeɪ.ʃən/', syllables: 'pro-nun-ci-A-tion' },
    { word: 'entrepreneur', ipa: '/ˌɒn.trə.prəˈnɜːr/', syllables: 'on-tre-pre-NEUR' },
    { word: 'collaboration', ipa: '/kəˌlæb.əˈreɪ.ʃən/', syllables: 'col-lab-o-RA-tion' },
    { word: 'conscientious', ipa: '/ˌkɒn.ʃiˈen.ʃəs/', syllables: 'con-sci-EN-tious' },
    { word: 'perseverance', ipa: '/ˌpɜː.sɪˈvɪə.rəns/', syllables: 'per-se-VER-ance' },
    { word: 'mischievous', ipa: '/ˈmɪs.tʃɪ.vəs/', syllables: 'MIS-chie-vous' },
    { word: 'simultaneous', ipa: '/ˌsɪm.əlˈteɪ.ni.əs/', syllables: 'si-mul-TA-ne-ous' },
    { word: 'phenomenon', ipa: '/fɪˈnɒm.ɪ.nən/', syllables: 'phe-NOM-e-non' },
    { word: 'ambiguity', ipa: '/ˌæm.bɪˈɡjuː.ɪ.ti/', syllables: 'am-bi-GU-i-ty' },
    { word: 'articulation', ipa: '/ɑːˌtɪk.jʊˈleɪ.ʃən/', syllables: 'ar-tic-u-LA-tion' },
    { word: 'bureaucracy', ipa: '/bjʊəˈrɒk.rə.si/', syllables: 'bu-REAU-cra-cy' },
    { word: 'eloquence', ipa: '/ˈel.ə.kwəns/', syllables: 'EL-o-quence' },
    { word: 'hierarchy', ipa: '/ˈhaɪə.rɑː.ki/', syllables: 'HI-er-ar-chy' },
    { word: 'quintessential', ipa: '/ˌkwɪn.tɪˈsen.ʃəl/', syllables: 'quin-tes-SEN-tial' },
    { word: 'anachronism', ipa: '/əˈnæk.rə.nɪ.zəm/', syllables: 'a-NACH-ro-nism' },
    { word: 'idiosyncrasy', ipa: '/ˌɪd.i.əˈsɪŋ.krə.si/', syllables: 'id-i-o-SYN-cra-sy' },
    { word: 'ubiquitous', ipa: '/juːˈbɪk.wɪ.təs/', syllables: 'u-BIQ-ui-tous' },
    { word: 'unanimous', ipa: '/juːˈnæn.ɪ.məs/', syllables: 'u-NAN-i-mous' },
    { word: 'extemporaneous', ipa: '/ɪkˌstem.pəˈreɪ.ni.əs/', syllables: 'ex-tem-po-RA-ne-ous' },
    { word: 'magnanimous', ipa: '/mæɡˈnæn.ɪ.məs/', syllables: 'mag-NAN-i-mous' },
    { word: 'paradigm', ipa: '/ˈpær.ə.daɪm/', syllables: 'PAR-a-digm' },
    { word: 'ephemeral', ipa: '/ɪˈfem.ər.əl/', syllables: 'e-PHEM-er-al' },
    { word: 'pragmatic', ipa: '/præɡˈmæt.ɪk/', syllables: 'prag-MAT-ic' },
    { word: 'synergistic', ipa: '/ˌsɪn.əˈdʒɪs.tɪk/', syllables: 'syn-er-GIS-tic' },
  ],
};

const BASE_POINTS: Record<BlitzDifficulty, number> = {
  easy: 100,
  medium: 150,
  hard: 200,
};

interface SpeechRecLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex?: number; results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechCtor(): (new () => SpeechRecLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecLike;
    webkitSpeechRecognition?: new () => SpeechRecLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function getTileFallDurationMs(
  difficulty: BlitzDifficulty,
  currentStreak: number,
): number {
  const base = difficulty === 'easy' ? 3800 : difficulty === 'medium' ? 3000 : 2400;
  const speedup = Math.floor(currentStreak / 3) * 180;
  return Math.max(1500, base - speedup);
}

function normalizeToken(raw: string): string {
  return toCanonicalEnglishToken(raw.toLowerCase().replace(/[^a-z]/g, ''));
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

export function doesSpokenMatchTarget(spoken: string, target: string): boolean {
  const cleanTarget = normalizeToken(target);
  if (!cleanTarget) return false;
  const tokens = spoken
    .toLowerCase()
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);
  if (tokens.includes(cleanTarget)) return true;
  const maxDist = cleanTarget.length >= 9 ? 2 : cleanTarget.length >= 5 ? 1 : 0;
  if (maxDist > 0) {
    return tokens.some((tok) => Math.abs(tok.length - cleanTarget.length) <= maxDist && levenshtein(tok, cleanTarget) <= maxDist);
  }
  return false;
}

function shuffleWords(items: readonly BlitzWord[]): BlitzWord[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function loadHighScore(studentKey: string): number {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    return typeof map[studentKey] === 'number' ? map[studentKey] : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(studentKey: string, score: number): void {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    if (score > (map[studentKey] ?? 0)) {
      map[studentKey] = score;
      window.localStorage.setItem(HIGH_SCORE_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore storage quota errors.
  }
}

interface WordAttemptLog {
  word: string;
  matched: boolean;
  points: number;
  reactionMs: number;
}

export interface SpeedPronunciationGameProps {
  session: UserSession;
  onRecordSession?: (record: LiveArenaSessionRecord) => void;
  onBack?: () => void;
}

export function SpeedPronunciationGame({
  session,
  onRecordSession,
  onBack,
}: SpeedPronunciationGameProps) {
  const studentKey = session.accessId ?? session.displayName;
  const [difficulty, setDifficulty] = useState<BlitzDifficulty>('easy');
  const [durationSec, setDurationSec] = useState<BlitzDurationSec>(60);
  const [accent, setAccent] = useState<BlitzAccent>('en-US');
  const [phase, setPhase] = useState<'setup' | 'playing' | 'summary'>('setup');
  const [deck, setDeck] = useState<BlitzWord[]>(() => shuffleWords(WORD_BANK.easy));
  const [wordIdx, setWordIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [highScore, setHighScore] = useState(() => loadHighScore(studentKey));
  const [isNewBest, setIsNewBest] = useState(false);
  const [remainingMs, setRemainingMs] = useState(60_000);
  const [tileLane, setTileLane] = useState<0 | 1 | 2 | 3>(1);
  const [tileProgress, setTileProgress] = useState(0);
  const [lastFeedback, setLastFeedback] = useState<{ kind: 'hit' | 'skip'; text: string } | null>(null);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [typedDraft, setTypedDraft] = useState('');
  const [isMicActive, setIsMicActive] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<WordAttemptLog[]>([]);

  const phaseRef = useRef(phase);
  const endTimeRef = useRef(0);
  const startTimeRef = useRef(0);
  const wordShownAtRef = useRef(0);
  const wordLockedRef = useRef(false);
  const recRef = useRef<SpeechRecLike | null>(null);
  const recordedRef = useRef(false);
  const activeWordRef = useRef<BlitzWord>(deck[0]);
  const advanceRef = useRef<((matched: boolean, reason?: 'skip' | 'missed') => void)>(() => undefined);

  phaseRef.current = phase;
  const currentWord = deck[wordIdx % deck.length] ?? WORD_BANK.easy[0];
  activeWordRef.current = currentWord;

  const stopMic = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      // Ignore stop errors.
    }
    recRef.current = null;
    setIsMicActive(false);
  }, []);

  const finishGame = useCallback(
    (finalScore: number, finalHistory: WordAttemptLog[], finalBestStreak: number) => {
      if (recordedRef.current) return;
      recordedRef.current = true;
      stopMic();
      const prevBest = loadHighScore(studentKey);
      const brokeRecord = finalScore > prevBest && finalScore > 0;
      if (brokeRecord) {
        saveHighScore(studentKey, finalScore);
        setHighScore(finalScore);
      }
      setIsNewBest(brokeRecord);
      setPhase('summary');
      playSound(finalScore > 0 ? 'success' : 'click');

      if (onRecordSession) {
        const durationMs = Math.max(1000, Date.now() - startTimeRef.current);
        const cleared = finalHistory.filter((item) => item.matched).length;
        onRecordSession({
          id: `spg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          section: 'roleplay',
          title: `Speed Pronunciation (${difficulty.toUpperCase()})`,
          detailLabel: `Score ${finalScore} · ${cleared} words · ${finalBestStreak} streak`,
          studentId: session.accessId,
          studentName: session.displayName,
          opponentName: 'High-Score Blitz',
          opponentIsLivePeer: false,
          durationMs,
          turnsCompleted: cleared,
          wordsSpoken: cleared,
          completed: true,
          completedAt: new Date().toISOString(),
        });
      }
    },
    [difficulty, onRecordSession, session.accessId, session.displayName, stopMic, studentKey],
  );

  const scoreRef = useRef(score);
  const streakRef = useRef(streak);
  const bestStreakRef = useRef(bestStreak);
  const historyRef = useRef(history);
  scoreRef.current = score;
  streakRef.current = streak;
  bestStreakRef.current = bestStreak;
  historyRef.current = history;

  const pickNextLane = (prev: 0 | 1 | 2 | 3): 0 | 1 | 2 | 3 => {
    const options = ([0, 1, 2, 3] as const).filter((lane) => lane !== prev);
    return options[Math.floor(Math.random() * options.length)];
  };

  const getFallDurationMs = useCallback(
    (currentStreak: number) => getTileFallDurationMs(difficulty, currentStreak),
    [difficulty],
  );

  const advanceWord = useCallback(
    (matched: boolean, reason: 'skip' | 'missed' = 'skip') => {
      if (wordLockedRef.current || phaseRef.current !== 'playing') return;
      wordLockedRef.current = true;

      const target = activeWordRef.current;
      const reactionMs = Math.max(250, Date.now() - wordShownAtRef.current);
      if (matched) {
        const nextStreak = streakRef.current + 1;
        const multiplier = Math.min(4, 1 + Math.floor(nextStreak / 3));
        const fallMs = getTileFallDurationMs(difficulty, streakRef.current);
        const speedBonus = Math.max(0, Math.round(((fallMs - Math.min(fallMs, reactionMs)) / fallMs) * 100));
        const earned = (BASE_POINTS[difficulty] + speedBonus) * multiplier;
        const nextScore = scoreRef.current + earned;
        const nextBest = Math.max(bestStreakRef.current, nextStreak);
        const nextHistory: WordAttemptLog[] = [
          ...historyRef.current,
          { word: target.word, matched: true, points: earned, reactionMs },
        ];
        scoreRef.current = nextScore;
        streakRef.current = nextStreak;
        bestStreakRef.current = nextBest;
        historyRef.current = nextHistory;
        setScore(nextScore);
        setStreak(nextStreak);
        setBestStreak(nextBest);
        setHistory(nextHistory);
        setLastFeedback({ kind: 'hit', text: `+${earned} pts${multiplier > 1 ? ` (x${multiplier})` : ''}` });
        playSound('success');
      } else {
        const nextHistory: WordAttemptLog[] = [
          ...historyRef.current,
          { word: target.word, matched: false, points: 0, reactionMs },
        ];
        streakRef.current = 0;
        historyRef.current = nextHistory;
        setStreak(0);
        setHistory(nextHistory);
        setLastFeedback({
          kind: 'skip',
          text: reason === 'missed' ? `Missed "${target.word}"` : `Skipped "${target.word}"`,
        });
        playSound(reason === 'missed' ? 'error' : 'click');
      }

      setLiveTranscript('');
      setTypedDraft('');
      setTileLane((prev) => pickNextLane(prev));
      setTileProgress(0);
      setWordIdx((prev) => prev + 1);
      wordShownAtRef.current = Date.now();
      window.setTimeout(() => {
        wordLockedRef.current = false;
      }, 180);
    },
    [difficulty],
  );

  advanceRef.current = advanceWord;

  const startMic = useCallback(() => {
    const SpeechCtor = getSpeechCtor();
    if (!SpeechCtor) {
      setMicNotice('Live microphone speech recognition is unavailable in this browser. Type each word and press Enter to score.');
      return;
    }
    try {
      stopMic();
      const rec = new SpeechCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = accent;
      rec.onresult = (event) => {
        if (phaseRef.current !== 'playing') return;
        const startIdx = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
        let combined = '';
        for (let i = startIdx; i < event.results.length; i += 1) {
          combined += ` ${event.results[i]?.[0]?.transcript ?? ''}`;
        }
        const cleaned = combined.trim();
        setLiveTranscript(cleaned);
        if (doesSpokenMatchTarget(cleaned, activeWordRef.current.word)) {
          advanceRef.current(true);
        }
      };
      rec.onerror = () => {
        setIsMicActive(false);
        setMicNotice('Microphone blocked or unavailable. You can still type the word below and press Enter.');
      };
      rec.onend = () => {
        if (phaseRef.current === 'playing' && recRef.current === rec) {
          try {
            rec.start();
          } catch {
            setIsMicActive(false);
          }
        }
      };
      rec.start();
      recRef.current = rec;
      setIsMicActive(true);
      setMicNotice(null);
    } catch {
      setIsMicActive(false);
      setMicNotice('Could not start microphone. Type each word below and press Enter to play.');
    }
  }, [accent, stopMic]);

  useEffect(() => {
    return () => {
      stopMic();
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // Ignore synthesis cancel errors.
      }
    };
  }, [stopMic]);

  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const id = window.setInterval(() => {
      const now = Date.now();
      const left = Math.max(0, endTimeRef.current - now);
      setRemainingMs(left);
      if (left <= 0) {
        window.clearInterval(id);
        finishGame(scoreRef.current, historyRef.current, bestStreakRef.current);
        return;
      }
      const fallMs = getFallDurationMs(streakRef.current);
      const elapsedOnWord = Math.max(0, now - wordShownAtRef.current);
      const progress = Math.min(1, elapsedOnWord / fallMs);
      setTileProgress(progress);
      if (progress >= 1 && !wordLockedRef.current) {
        advanceRef.current(false, 'missed');
      }
    }, 40);
    return () => window.clearInterval(id);
  }, [finishGame, getFallDurationMs, phase]);

  const handleStartGame = () => {
    playSound('start');
    const freshDeck = shuffleWords(WORD_BANK[difficulty]);
    setDeck(freshDeck);
    setWordIdx(0);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setIsNewBest(false);
    setHistory([]);
    setLastFeedback(null);
    setTileLane(Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3);
    setTileProgress(0);
    setLiveTranscript('');
    setTypedDraft('');
    setMicNotice(null);
    scoreRef.current = 0;
    streakRef.current = 0;
    bestStreakRef.current = 0;
    historyRef.current = [];
    recordedRef.current = false;
    wordLockedRef.current = false;
    const now = Date.now();
    startTimeRef.current = now;
    wordShownAtRef.current = now;
    endTimeRef.current = now + durationSec * 1000;
    setRemainingMs(durationSec * 1000);
    setPhase('playing');
    startMic();
  };

  const handleHearWord = () => {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(currentWord.word);
      utterance.lang = accent;
      utterance.rate = 0.92;
      window.speechSynthesis.speak(utterance);
      playSound('click');
    } catch {
      // Ignore synthesis errors.
    }
  };

  const handleTypedSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (doesSpokenMatchTarget(typedDraft, currentWord.word)) {
      advanceWord(true);
    } else {
      playSound('error');
      setLastFeedback({ kind: 'skip', text: `Try saying "${currentWord.word}" again` });
    }
  };

  const clearedCount = useMemo(
    () => history.filter((item) => item.matched).length,
    [history],
  );
  const multiplier = Math.min(4, 1 + Math.floor(streak / 3));

  if (phase === 'setup') {
    return (
      <section className="panel-card stack-md" aria-label="Speed Pronunciation game setup">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <span className="status-tag status-tag-passed" style={{ marginBottom: '6px' }}>
              Speaking Game · High Score Blitz
            </span>
            <h2 style={{ fontSize: '1.35rem', margin: 0 }}>Speed Pronunciation Challenge</h2>
            <p className="muted-copy" style={{ fontSize: '0.86rem', marginTop: '4px' }}>
              Word tiles fall fast down 4 lanes like musical tiles. Both British and American pronunciations are accepted.
            </p>
          </div>
          {onBack && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
              <ArrowLeftIcon size={16} />
              <span>Back to Speaking</span>
            </button>
          )}
        </div>

        <div className="responsive-two-col">
          <div className="field-group">
            <label htmlFor="blitz-difficulty">Word Difficulty</label>
            <div id="blitz-difficulty" className="row-wrap" style={{ gap: '8px' }} role="radiogroup" aria-label="Word difficulty">
              {(['easy', 'medium', 'hard'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  role="radio"
                  aria-checked={difficulty === tier}
                  className={`btn btn-sm ${difficulty === tier ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    playSound('select');
                    setDifficulty(tier);
                  }}
                >
                  {tier === 'easy'
                    ? 'Foundational (100 pts)'
                    : tier === 'medium'
                      ? 'Independent (150 pts)'
                      : 'Proficient (200 pts)'}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="blitz-duration">Round Time</label>
            <div id="blitz-duration" className="row-wrap" style={{ gap: '8px' }} role="radiogroup" aria-label="Round duration">
              {([30, 60, 90] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  role="radio"
                  aria-checked={durationSec === sec}
                  className={`btn btn-sm ${durationSec === sec ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    playSound('select');
                    setDurationSec(sec);
                  }}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
            <span className="status-tag status-tag-neutral">
              <TrophyIcon size={14} /> Personal Best: {highScore} pts
            </span>
            <div className="row-wrap" style={{ gap: '4px' }} role="radiogroup" aria-label="Voice accent">
              {(['en-US', 'en-GB'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  role="radio"
                  aria-checked={accent === code}
                  className={`btn btn-sm ${accent === code ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    playSound('select');
                    setAccent(code);
                  }}
                >
                  {code === 'en-US' ? 'US Voice' : 'UK Voice'}
                </button>
              ))}
            </div>
            <span className="meta-label">UK &amp; US accepted</span>
          </div>
          <button type="button" className="btn btn-primary" onClick={handleStartGame}>
            <SpeakingIcon size={16} />
            <span>Start Pronunciation Game</span>
          </button>
        </div>
      </section>
    );
  }

  if (phase === 'playing') {
    return (
      <section className="panel-card stack-md" aria-label="Speed Pronunciation active game">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <span className="status-tag status-tag-passed">Score: {score}</span>
            <span className="status-tag status-tag-neutral">Streak: {streak} (x{multiplier})</span>
            <span className="status-tag status-tag-neutral">Best: {highScore}</span>
          </div>
          <span className="question-timer-pill is-live">
            <TimerIcon size={15} />
            <span>{formatTimerClock(remainingMs)}</span>
          </span>
        </div>

        {/* 4-Lane Musical Tiles Stage */}
        <div
          aria-label="Falling pronunciation tiles stage"
          style={{
            position: 'relative',
            height: '360px',
            borderRadius: 'var(--radius-tile)',
            border: `1px solid ${lastFeedback?.kind === 'hit' ? 'var(--accent-lime)' : 'var(--border-control)'}`,
            background: 'var(--bg-card)',
            overflow: 'hidden',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          }}
        >
          {[0, 1, 2, 3].map((lane) => (
            <div
              key={lane}
              style={{
                borderRight: lane < 3 ? '1px solid var(--border-subtle)' : 'none',
                position: 'relative',
              }}
            />
          ))}

          {/* Target Hit Zone Line */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: '28px',
              height: '3px',
              background: tileProgress >= 0.78 ? 'var(--accent-orange)' : 'var(--accent-lime)',
            }}
          />

          {/* Falling Word Tile */}
          <div
            data-testid="falling-word-tile"
            style={{
              position: 'absolute',
              left: `${tileLane * 25}%`,
              width: '25%',
              top: `calc(${Math.min(100, Math.round(tileProgress * 100))}% * 0.72 + 8px)`,
              padding: '0 8px',
              boxSizing: 'border-box',
              transition: 'top 40ms linear',
              zIndex: 2,
            }}
          >
            <div
              style={{
                background: tileProgress >= 0.78 ? 'var(--accent-orange)' : 'var(--accent-lime)',
                color: 'var(--text-on-accent)',
                borderRadius: 'var(--radius-control)',
                padding: '14px 10px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                gap: '4px',
              }}
            >
              <strong
                data-testid="blitz-target-word"
                style={{
                  fontSize: 'clamp(1rem, 2.2vw, 1.45rem)',
                  fontWeight: 800,
                  lineHeight: 1.15,
                  wordBreak: 'break-word',
                }}
              >
                {currentWord.word}
              </strong>
              <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', opacity: 0.85 }}>
                {currentWord.syllables}
              </span>
            </div>
          </div>

          {/* Feedback chip centered near bottom */}
          {lastFeedback && (
            <span
              role="status"
              className={`status-tag ${lastFeedback.kind === 'hit' ? 'status-tag-passed' : 'status-tag-blocked'}`}
              style={{
                position: 'absolute',
                left: '50%',
                bottom: '40px',
                transform: 'translateX(-50%)',
                zIndex: 3,
              }}
            >
              {lastFeedback.text}
            </span>
          )}
        </div>

        <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
            <span className="status-tag status-tag-neutral">{currentWord.ipa}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleHearWord}>
              <SoundOnIcon size={14} />
              <span>Hear Word</span>
            </button>
            <span className="status-tag status-tag-passed">UK &amp; US Accepted</span>
          </div>
          <span className="meta-label">
            Tile timer: {Math.max(0, Math.round((1 - tileProgress) * (getFallDurationMs(streak) / 1000) * 10) / 10)}s
          </span>
        </div>

        <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
          <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
            {isMicActive
              ? `Listening live${liveTranscript ? `: "${liveTranscript}"` : '...'}`
              : 'Microphone paused'}
          </span>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={isMicActive ? stopMic : startMic}
            >
              {isMicActive ? 'Pause Mic' : 'Enable Mic'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => advanceWord(false)}
            >
              Skip Word
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => finishGame(scoreRef.current, historyRef.current, bestStreakRef.current)}
            >
              Finish Early
            </button>
          </div>
        </div>

        {micNotice && (
          <p className="muted-copy" style={{ fontSize: '0.82rem', margin: 0 }}>
            {micNotice}
          </p>
        )}

        <form onSubmit={handleTypedSubmit} className="row-wrap" style={{ gap: '8px' }}>
          <label htmlFor="blitz-type-input" className="visually-hidden">
            Type the word if microphone is unavailable
          </label>
          <input
            id="blitz-type-input"
            type="text"
            className="field-control"
            style={{ flex: 1, minWidth: '180px' }}
            value={typedDraft}
            onChange={(e) => setTypedDraft(e.target.value)}
            placeholder="No mic? Type the word and press Enter"
            autoComplete="off"
          />
          <button type="submit" className="btn btn-primary btn-sm">
            Check Word
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="panel-card stack-md" aria-label="Speed Pronunciation game summary">
      <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span className="status-tag status-tag-passed">
            {isNewBest ? 'New Personal Best!' : 'Round Complete'}
          </span>
          <h2 style={{ fontSize: '1.45rem', margin: '6px 0 0' }}>
            Final Score: {score} pts
          </h2>
          <p className="muted-copy" style={{ fontSize: '0.88rem', marginTop: '4px' }}>
            {clearedCount} words cleared · Best streak: {bestStreak} · High score: {highScore} pts · Time: {formatDurationLabel(durationSec * 1000)}
          </p>
        </div>
        <div className="row-wrap" style={{ gap: '8px' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleStartGame}>
            Play Again
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPhase('setup')}>
            Change Settings
          </button>
          {onBack && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
              Back to Speaking
            </button>
          )}
        </div>
      </div>

      {history.length > 0 && (
        <div className="row-wrap" style={{ gap: '6px' }}>
          {history.map((item, idx) => (
            <span
              key={`${item.word}-${idx}`}
              className={`status-tag ${item.matched ? 'status-tag-passed' : 'status-tag-neutral'}`}
            >
              {item.word} {item.matched ? `+${item.points}` : '(skipped)'}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
