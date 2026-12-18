export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function validateWordLimitRange(minWords: number, maxWords: number): string | null {
  if (!Number.isFinite(minWords) || !Number.isFinite(maxWords)) {
    return 'Word limits must be valid numbers.';
  }
  const minInt = Math.floor(minWords);
  const maxInt = Math.floor(maxWords);
  if (minInt < 0) {
    return 'Minimum word limit cannot be negative.';
  }
  if (maxInt < 1) {
    return 'Maximum word limit must be at least 1 word.';
  }
  if (minInt > maxInt) {
    return 'Minimum word limit cannot exceed maximum word limit.';
  }
  return null;
}

export interface WordLimitCheckResult {
  valid: boolean;
  status: 'empty' | 'under' | 'within' | 'over';
  message: string;
}

export function checkWritingWordLimit(
  wordCount: number,
  minWords: number,
  maxWords: number,
): WordLimitCheckResult {
  if (wordCount === 0) {
    return {
      valid: false,
      status: 'empty',
      message:
        minWords > 0
          ? `Start writing to reach at least ${minWords} words (limit: ${minWords} to ${maxWords} words).`
          : `Write up to ${maxWords} words before submitting.`,
    };
  }
  if (wordCount < minWords) {
    const remaining = minWords - wordCount;
    return {
      valid: false,
      status: 'under',
      message: `Add ${remaining} more ${remaining === 1 ? 'word' : 'words'} to reach the ${minWords}-word minimum.`,
    };
  }
  if (wordCount > maxWords) {
    const excess = wordCount - maxWords;
    return {
      valid: false,
      status: 'over',
      message: `Reduce by ${excess} ${excess === 1 ? 'word' : 'words'} to stay within the ${maxWords}-word maximum.`,
    };
  }
  return {
    valid: true,
    status: 'within',
    message: `Within word limit (${wordCount} of ${minWords} to ${maxWords} words).`,
  };
}

// --- Writing Quality, Gibberish & Grammar Validation ---

const COMMON_ENGLISH_WORDS = new Set<string>([
  // Articles, pronouns, conjunctions, prepositions, auxiliaries, determiners
  'a', 'an', 'the', 'i', 'me', 'my', 'mine', 'myself', 'we', 'us', 'our', 'ours', 'ourselves',
  'you', 'your', 'yours', 'yourself', 'yourselves', 'he', 'him', 'his', 'himself',
  'she', 'her', 'hers', 'herself', 'it', 'its', 'itself', 'they', 'them', 'their', 'theirs', 'themselves',
  'this', 'that', 'these', 'those', 'who', 'whom', 'whose', 'which', 'what', 'whatever', 'whoever',
  'and', 'or', 'but', 'nor', 'so', 'yet', 'for', 'because', 'since', 'although', 'though', 'while',
  'whereas', 'if', 'unless', 'until', 'when', 'whenever', 'where', 'wherever', 'whether', 'as', 'than',
  'in', 'on', 'at', 'by', 'to', 'from', 'of', 'with', 'without', 'about', 'above', 'across', 'after',
  'against', 'along', 'among', 'around', 'before', 'behind', 'below', 'beneath', 'beside', 'between',
  'beyond', 'during', 'except', 'inside', 'into', 'near', 'off', 'onto', 'out', 'outside', 'over',
  'past', 'through', 'throughout', 'toward', 'towards', 'under', 'underneath', 'up', 'upon', 'within',
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'having',
  'do', 'does', 'did', 'doing', 'done', 'can', 'could', 'will', 'would', 'shall', 'should', 'may',
  'might', 'must', 'ought', 'need', 'dare', 'used',
  'not', 'no', 'yes', 'never', 'always', 'often', 'sometimes', 'usually', 'rarely', 'seldom',
  'all', 'any', 'both', 'each', 'every', 'few', 'many', 'more', 'most', 'much', 'neither', 'none',
  'other', 'another', 'several', 'some', 'such', 'own', 'same', 'very', 'too', 'also', 'even',
  'just', 'only', 'still', 'already', 'soon', 'now', 'then', 'here', 'there', 'how', 'why',
  'well', 'better', 'best', 'bad', 'worse', 'worst', 'good', 'great', 'high', 'low', 'new', 'old',
  // Numbers
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
  'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety', 'hundred', 'thousand', 'million',
  'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
  // Common academic, study, technology, reading, writing, everyday verbs/nouns/adjectives
  'able', 'academic', 'accept', 'access', 'achieve', 'act', 'action', 'active', 'activity', 'actual',
  'add', 'address', 'adult', 'advance', 'advantage', 'advice', 'affect', 'afford', 'agree', 'aid',
  'aim', 'air', 'allow', 'almost', 'alone', 'already', 'amount', 'analyze', 'answer', 'anyone',
  'anything', 'appear', 'apply', 'approach', 'area', 'argue', 'argument', 'art', 'article', 'ask',
  'aspect', 'assign', 'assignment', 'assist', 'attention', 'attitude', 'audience', 'author', 'available',
  'avoid', 'aware', 'away', 'back', 'balance', 'base', 'basic', 'basis', 'become', 'begin',
  'behavior', 'behaviour', 'believe', 'benefit', 'big', 'biology', 'block', 'body', 'book', 'brain',
  'break', 'brief', 'bright', 'bring', 'broad', 'build', 'busy', 'buy', 'call', 'calm',
  'camera', 'campus', 'care', 'career', 'careful', 'carry', 'case', 'cause', 'center', 'central',
  'century', 'certain', 'challenge', 'chance', 'change', 'chapter', 'character', 'check', 'child', 'children',
  'choice', 'choose', 'city', 'claim', 'clarity', 'class', 'classroom', 'clean', 'clear', 'close',
  'coach', 'code', 'coffee', 'cold', 'college', 'color', 'combine', 'come', 'comfort', 'comment',
  'common', 'communicate', 'communication', 'community', 'company', 'compare', 'complete', 'complex',
  'computer', 'concentrate', 'concentration', 'concept', 'concern', 'conclude', 'conclusion', 'condition',
  'confidence', 'confident', 'confirm', 'connect', 'connection', 'consider', 'consistent', 'constant',
  'contain', 'content', 'context', 'continue', 'contrast', 'control', 'convert', 'copy', 'core',
  'correct', 'cost', 'count', 'country', 'course', 'cover', 'create', 'creative', 'critical',
  'culture', 'current', 'curriculum', 'custom', 'cut', 'daily', 'damage', 'data', 'date', 'day',
  'deal', 'debate', 'decide', 'decision', 'deep', 'define', 'degree', 'delay', 'deliver', 'demand',
  'demonstrate', 'depend', 'describe', 'design', 'desk', 'detail', 'determine', 'develop', 'device',
  'difference', 'different', 'difficult', 'digital', 'direct', 'discipline', 'discover', 'discuss',
  'discussion', 'display', 'distance', 'distract', 'distraction', 'diverse', 'divide', 'document',
  'double', 'doubt', 'down', 'draw', 'dream', 'drive', 'drop', 'due', 'duty', 'early', 'earn',
  'earth', 'easy', 'eat', 'ecology', 'economy', 'educate', 'education', 'effect', 'effective',
  'efficient', 'effort', 'either', 'electric', 'electricity', 'element', 'else', 'email', 'emotion',
  'employ', 'enable', 'encourage', 'end', 'energy', 'engage', 'english', 'enjoy', 'enough',
  'ensure', 'enter', 'environment', 'equal', 'error', 'especially', 'essay', 'essential', 'establish',
  'evaluate', 'evening', 'event', 'ever', 'everyone', 'everything', 'evidence', 'exact', 'exam',
  'example', 'excellent', 'excess', 'exchange', 'exercise', 'exist', 'expand', 'expect', 'experience',
  'expert', 'explain', 'explanation', 'explore', 'express', 'extend', 'extra', 'eye', 'face',
  'fact', 'factor', 'fail', 'fair', 'fall', 'false', 'family', 'famous', 'far', 'fast',
  'father', 'feature', 'feedback', 'feel', 'feeling', 'field', 'figure', 'file', 'fill', 'final',
  'find', 'fine', 'finish', 'fire', 'firm', 'fit', 'fix', 'flexibility', 'flexible', 'fluency',
  'fluent', 'focus', 'follow', 'food', 'force', 'forget', 'form', 'formal', 'format', 'former',
  'forward', 'found', 'foundation', 'free', 'freedom', 'fresh', 'friend', 'full', 'fun', 'function',
  'fund', 'future', 'gain', 'game', 'garden', 'gather', 'general', 'generate', 'get', 'give',
  'global', 'go', 'goal', 'grade', 'grammar', 'grant', 'green', 'ground', 'group', 'grow',
  'growth', 'guess', 'guide', 'habit', 'hand', 'handle', 'happen', 'happy', 'hard', 'harm',
  'head', 'health', 'healthy', 'hear', 'heart', 'heat', 'heavy', 'help', 'helpful', 'high',
  'history', 'hold', 'home', 'homework', 'honest', 'hope', 'hour', 'house', 'human', 'idea',
  'identify', 'ignore', 'image', 'imagine', 'immediate', 'impact', 'implement', 'important', 'improve',
  'improvement', 'include', 'increase', 'independent', 'index', 'indicate', 'individual', 'industry',
  'influence', 'inform', 'information', 'initial', 'input', 'inside', 'insight', 'inspire', 'instead',
  'institute', 'instruct', 'instruction', 'instructor', 'integrate', 'integrity', 'intelligent', 'intend',
  'interest', 'interesting', 'internal', 'internet', 'interpret', 'introduce', 'invest', 'involve',
  'issue', 'item', 'job', 'join', 'journal', 'journey', 'joy', 'judge', 'keep', 'key',
  'keyboard', 'kid', 'kind', 'know', 'knowledge', 'lab', 'label', 'lack', 'land', 'language',
  'large', 'last', 'late', 'later', 'laugh', 'law', 'lead', 'leader', 'learn', 'learner',
  'learning', 'least', 'leave', 'lecture', 'left', 'less', 'lesson', 'let', 'letter', 'level',
  'library', 'life', 'light', 'like', 'likely', 'limit', 'line', 'link', 'list', 'listen',
  'listener', 'literacy', 'little', 'live', 'local', 'lock', 'logic', 'long', 'look', 'lose',
  'loss', 'lot', 'loud', 'love', 'machine', 'main', 'maintain', 'major', 'make', 'manage',
  'manner', 'manual', 'map', 'mark', 'market', 'master', 'mastery', 'match', 'material', 'math',
  'matter', 'mean', 'meaning', 'meaningful', 'measure', 'media', 'medical', 'meet', 'member', 'memory',
  'mental', 'mention', 'message', 'method', 'middle', 'mind', 'minimal', 'minimum', 'minute', 'miss',
  'mistake', 'mix', 'mobile', 'mode', 'model', 'modern', 'moment', 'money', 'monitor', 'month',
  'moral', 'morning', 'mother', 'motivate', 'motivation', 'move', 'much', 'multiple', 'music',
  'name', 'narrow', 'nation', 'natural', 'nature', 'near', 'necessary', 'negative', 'network', 'new',
  'news', 'next', 'nice', 'night', 'noise', 'normal', 'note', 'nothing', 'notice', 'notification',
  'notifications', 'noun', 'novel', 'number', 'object', 'objective', 'observe', 'obtain', 'obvious',
  'occur', 'offer', 'office', 'official', 'often', 'old', 'once', 'online', 'open', 'operate',
  'opinion', 'opportunity', 'oppose', 'opposite', 'option', 'oral', 'order', 'organize', 'original',
  'outcome', 'outdoor', 'outline', 'output', 'outside', 'overall', 'overcome', 'pace', 'page',
  'pain', 'pair', 'panel', 'paper', 'paragraph', 'parent', 'part', 'participate', 'particular',
  'partner', 'pass', 'passage', 'past', 'path', 'patient', 'pattern', 'pause', 'pay', 'peace',
  'peer', 'pen', 'people', 'percent', 'perfect', 'perform', 'performance', 'perhaps', 'period',
  'permanent', 'permission', 'person', 'personal', 'perspective', 'phone', 'phrase', 'physical', 'pick',
  'picture', 'piece', 'place', 'plan', 'planet', 'plant', 'play', 'please', 'plenty', 'plus',
  'point', 'policy', 'polite', 'pollute', 'pollution', 'pool', 'poor', 'popular', 'population', 'position',
  'positive', 'possible', 'post', 'potential', 'power', 'practical', 'practice', 'praise', 'prefer',
  'prepare', 'present', 'preserve', 'pressure', 'prevent', 'previous', 'price', 'primary', 'print',
  'prior', 'priority', 'private', 'pro', 'problem', 'process', 'produce', 'product', 'productive',
  'profession', 'professional', 'professor', 'profile', 'program', 'progress', 'project', 'promise',
  'promote', 'prompt', 'pronounce', 'pronunciation', 'proof', 'proper', 'propose', 'protect', 'prove',
  'provide', 'public', 'publish', 'pull', 'pure', 'purpose', 'push', 'put', 'quality', 'question',
  'quick', 'quiet', 'quite', 'quote', 'race', 'raise', 'range', 'rapid', 'rate', 'rather',
  'reach', 'react', 'read', 'reader', 'ready', 'real', 'realize', 'really', 'reason', 'recall',
  'receive', 'recent', 'recognize', 'recommend', 'record', 'recover', 'reduce', 'refer', 'reference',
  'reflect', 'reform', 'refuse', 'regard', 'region', 'register', 'regular', 'relate', 'relation',
  'relative', 'relax', 'release', 'relevant', 'reliable', 'relief', 'rely', 'remain', 'remember',
  'remind', 'remote', 'remove', 'repeat', 'replace', 'reply', 'report', 'represent', 'request',
  'require', 'research', 'resolve', 'resource', 'respect', 'respond', 'response', 'responsible',
  'rest', 'result', 'retain', 'retention', 'return', 'reveal', 'review', 'revise', 'reward', 'rhythm',
  'rich', 'right', 'rise', 'risk', 'road', 'role', 'rooftop', 'room', 'root', 'rough', 'round',
  'routine', 'rule', 'run', 'safe', 'safety', 'same', 'sample', 'save', 'say', 'scale',
  'schedule', 'school', 'science', 'scientific', 'score', 'screen', 'search', 'season', 'seat',
  'second', 'secret', 'section', 'secure', 'see', 'seek', 'seem', 'select', 'self', 'sell',
  'send', 'sense', 'sentence', 'separate', 'series', 'serious', 'serve', 'service', 'session',
  'set', 'settle', 'several', 'severe', 'shape', 'share', 'sharp', 'sharpen', 'shift', 'short',
  'show', 'shut', 'side', 'sign', 'signal', 'silent', 'similar', 'simple', 'simply', 'single',
  'sit', 'site', 'situation', 'size', 'skill', 'sleep', 'slight', 'slow', 'small', 'smart',
  'smartphone', 'smile', 'smooth', 'social', 'society', 'soft', 'software', 'solar', 'solid', 'solution',
  'solve', 'somebody', 'someone', 'something', 'somewhere', 'song', 'soon', 'sort', 'sound', 'source',
  'south', 'space', 'speak', 'speaker', 'special', 'specific', 'speech', 'speed', 'spell', 'spend',
  'spirit', 'sport', 'spot', 'spread', 'spring', 'stable', 'staff', 'stage', 'stand', 'standard',
  'star', 'start', 'state', 'statement', 'station', 'stay', 'steady', 'step', 'stick', 'still',
  'stop', 'store', 'story', 'strategy', 'stream', 'street', 'strength', 'stress', 'strict', 'strong',
  'structure', 'struggle', 'student', 'students', 'study', 'stuff', 'style', 'subject', 'submit',
  'succeed', 'success', 'successful', 'suffer', 'suggest', 'summary', 'summer', 'sun', 'sunlight',
  'supply', 'support', 'suppose', 'sure', 'surface', 'survive', 'sustain', 'switch', 'symbol',
  'system', 'table', 'tablet', 'take', 'talent', 'talk', 'tall', 'target', 'task', 'taste',
  'teach', 'teacher', 'team', 'tech', 'technical', 'technique', 'technology', 'tell', 'tend', 'tense',
  'term', 'test', 'text', 'thank', 'theme', 'theory', 'therefore', 'thing', 'think', 'thought',
  'threat', 'throw', 'thus', 'time', 'tiny', 'tip', 'title', 'today', 'together', 'tomorrow',
  'tone', 'tool', 'top', 'topic', 'total', 'touch', 'tough', 'town', 'track', 'trade',
  'tradition', 'traditional', 'traffic', 'train', 'training', 'transfer', 'transform', 'translate',
  'travel', 'treat', 'tree', 'trend', 'trial', 'trick', 'trip', 'trouble', 'true', 'trust',
  'truth', 'try', 'turn', 'twice', 'type', 'typical', 'unable', 'understand', 'uniform', 'unique',
  'unit', 'unite', 'universe', 'university', 'unknown', 'update', 'upgrade', 'urban', 'urge',
  'usage', 'use', 'useful', 'user', 'usual', 'valid', 'value', 'various', 'vary', 'verb',
  'verify', 'version', 'video', 'view', 'virtual', 'visit', 'visual', 'vital', 'vocabulary', 'voice',
  'volume', 'vote', 'wait', 'wake', 'walk', 'wall', 'want', 'war', 'warm', 'warn',
  'warning', 'waste', 'watch', 'water', 'way', 'weak', 'wealth', 'wear', 'weather', 'web',
  'website', 'week', 'weekend', 'weight', 'welcome', 'west', 'wide', 'wife', 'wild', 'win',
  'wind', 'window', 'winter', 'wise', 'wish', 'woman', 'women', 'wonder', 'word', 'work',
  'worker', 'world', 'worry', 'worth', 'write', 'writer', 'writing', 'wrong', 'year', 'yellow',
  'yesterday', 'young', 'youth', 'zone',
  'ate', 'bag', 'bed', 'boy', 'bus', 'cat', 'cup', 'dad', 'dog', 'dry', 'ear', 'eco',
  'fly', 'ice', 'leg', 'lie', 'mom', 'pet', 'raw', 'sad', 'sea', 'sky', 'son', 'tea',
  'tie', 'toy', 'wet',
  // Common irregular/derived forms & contractions
  'children', 'men', 'women', 'people', 'feet', 'teeth', 'mice', 'geese',
  'went', 'gone', 'saw', 'seen', 'did', 'done', 'made', 'took', 'taken', 'gave', 'given',
  'came', 'got', 'gotten', 'knew', 'known', 'thought', 'felt', 'found', 'told', 'said',
  'wrote', 'written', 'read', 'spoke', 'spoken', 'taught', 'learned', 'learnt', 'built', 'kept',
  'left', 'held', 'brought', 'bought', 'caught', 'fought', 'sought', 'began', 'begun', 'ran',
  'sat', 'stood', 'lost', 'won', 'paid', 'sent', 'spent', 'understood', 'driven', 'drove',
  'broken', 'broke', 'chosen', 'chose', 'grown', 'grew', 'shown', 'drawn', 'drew', 'fell', 'fallen',
  'better', 'best', 'worse', 'worst', 'less', 'least', 'more', 'most', 'further', 'furthest',
  'im', 'ive', 'id', 'ill', 'dont', 'doesnt', 'didnt', 'cant', 'couldnt', 'wont', 'wouldnt',
  'shouldnt', 'mustnt', 'isnt', 'arent', 'wasnt', 'werent', 'hasnt', 'havent', 'hadnt',
  'youre', 'youve', 'youll', 'youd', 'theyre', 'theyve', 'theyll', 'theyd',
  'were', 'weve', 'wed', 'hes', 'hell', 'hed', 'shes', 'shell', 'shed', 'its', 'itll',
  'thats', 'whats', 'whos', 'theres', 'heres', 'lets',
  // Additional everyday, academic, nature, and essay vocabulary
  'favorite', 'favourite', 'hobby', 'paint', 'landscape', 'sketch', 'portrait', 'museum',
  'fruit', 'vegetable', 'whole', 'grain', 'energetic', 'afternoon', 'breakfast', 'lunch', 'dinner',
  'holiday', 'vacation', 'knight', 'knock', 'knee', 'knife', 'psychology', 'rhetoric', 'fascinate',
  'turbine', 'atmosphere', 'renew', 'biography', 'newspaper', 'magazine', 'poetry', 'imagine',
  'imagination', 'empathy', 'vivid', 'delicious', 'hospital', 'doctor', 'nurse', 'engineer',
  'scientist', 'artist', 'musician', 'summarize', 'analyse', 'animal', 'ocean', 'forest', 'river',
  'mountain', 'desert', 'insect', 'bird', 'fish', 'flower', 'seed', 'soil', 'rain', 'cloud',
  'storm', 'snow', 'temperature', 'autumn', 'recycle', 'climate', 'teamwork', 'curiosity',
  'patience', 'disadvantage', 'honest', 'burnout',
]);

const VALID_SHORT_WORDS = new Set([
  'a', 'i', 'am', 'an', 'as', 'at', 'be', 'by', 'do', 'go', 'he', 'if', 'in', 'is', 'it',
  'me', 'my', 'no', 'of', 'oh', 'ok', 'on', 'or', 'ox', 'so', 'to', 'up', 'us', 'we',
  'mr', 'ms', 'dr', 'vs', 'tv', 'pc', 'uk', 'ai', 'pm', 'am', 'id',
]);

const ENGLISH_PREFIXES = ['un', 're', 'dis', 'mis', 'pre', 'non', 'over', 'under', 'sub', 'inter', 'anti', 'auto', 'multi', 'semi'];
const ENGLISH_SUFFIXES = [
  'ization', 'isation', 'ational', 'fulness', 'ousness', 'iveness', 'ability', 'ibility',
  'ations', 'aments', 'ements', 'ments', 'nesses', 'ities', 'ingly', 'fully', 'lessly',
  'ation', 'ition', 'ments', 'ment', 'ness', 'able', 'ible', 'less', 'ious', 'eous',
  'ally', 'ings', 'ers', 'est', 'ies', 'ied', 'ing', 'ion', 'ity', 'ive', 'ous',
  'ize', 'ise', 'ful', 'ial', 'ant', 'ent', 'ary', 'ory', 'ist', 'ism',
  'ed', 'er', 'es', 'ly', 'al', 'ic', 'en', 's',
];

function matchesStemWithSuffix(cand: string): boolean {
  if (COMMON_ENGLISH_WORDS.has(cand)) return true;
  for (const suf of ENGLISH_SUFFIXES) {
    if (cand.length > suf.length + 2 && cand.endsWith(suf)) {
      const stem = cand.slice(0, -suf.length);
      if (COMMON_ENGLISH_WORDS.has(stem)) return true;
      if (COMMON_ENGLISH_WORDS.has(`${stem}e`)) return true;
      if ((suf === 'ies' || suf === 'ied' || suf === 'ier' || suf === 'iest') && COMMON_ENGLISH_WORDS.has(`${stem}y`)) {
        return true;
      }
      // Doubled final consonant: running -> run, stopped -> stop
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
        if (COMMON_ENGLISH_WORDS.has(stem.slice(0, -1))) return true;
      }
      // -y -> -i before suffix (e.g. happily -> happy, happiness -> happy)
      if (stem.endsWith('i') && COMMON_ENGLISH_WORDS.has(`${stem.slice(0, -1)}y`)) {
        return true;
      }
      // -ation -> -ate (e.g. concentration -> concentrate)
      if ((suf === 'ation' || suf === 'ations') && COMMON_ENGLISH_WORDS.has(`${stem}ate`)) {
        return true;
      }
      // Second-pass derivational stem (e.g. strengthens -> strengthen -> strength, universities -> university)
      if (suf === 's' || suf === 'es' || suf === 'ed' || suf === 'ing' || suf === 'ly') {
        for (const innerSuf of ENGLISH_SUFFIXES) {
          if (stem.length > innerSuf.length + 2 && stem.endsWith(innerSuf)) {
            const innerStem = stem.slice(0, -innerSuf.length);
            if (COMMON_ENGLISH_WORDS.has(innerStem) || COMMON_ENGLISH_WORDS.has(`${innerStem}e`)) {
              return true;
            }
          }
        }
      }
    }
  }
  return false;
}

function isKnownEnglishWord(rawLower: string): boolean {
  const clean = rawLower.replace(/['’]/g, '');
  if (!clean) return false;
  if (COMMON_ENGLISH_WORDS.has(clean)) return true;

  const candidates = [clean];
  for (const pre of ENGLISH_PREFIXES) {
    if (clean.length > pre.length + 2 && clean.startsWith(pre)) {
      candidates.push(clean.slice(pre.length));
    }
  }

  for (const cand of candidates) {
    if (matchesStemWithSuffix(cand)) return true;
  }

  return false;
}

const IMPOSSIBLE_ONSET_RE = /^(?:[bcdfghjklmnpqrstvwxz]{4,}|(?:bg|bk|bm|bn|bp|bt|bv|bx|bz|cd|cf|cg|cj|ck|cm|cn|cp|cq|cs|ct|cv|cx|db|dc|df|dg|dh|dj|dk|dl|dm|dn|dp|dq|ds|dt|dv|dx|dz|fb|fc|fd|fg|fh|fj|fk|fm|fn|fp|fq|fs|ft|fv|fx|fz|gb|gc|gd|gf|gg|gj|gk|gm|gp|gq|gs|gt|gv|gx|gz|hb|hc|hd|hf|hg|hh|hj|hk|hl|hm|hn|hp|hq|hr|hs|ht|hv|hx|hz|jb|jc|jd|jf|jg|jh|jj|jk|jl|jm|jn|jp|jq|jr|js|jt|jv|jw|jx|jz|kb|kc|kd|kf|kg|kj|kk|km|kp|kq|ks|kt|kv|kx|kz|lb|lc|ld|lf|lg|lh|lj|lk|ll|lm|ln|lp|lq|lr|ls|lt|lv|lx|lz|mb|md|mf|mg|mh|mj|mk|ml|mm|mp|mq|mr|ms|mt|mv|mx|mz|nb|nc|nd|nf|ng|nh|nj|nk|nl|nm|nn|np|nq|nr|ns|nt|nv|nx|nz|pb|pc|pd|pf|pg|pj|pk|pm|pp|pq|pv|px|pz|qb|qc|qd|qf|qg|qh|qj|qk|ql|qm|qn|qp|qq|qr|qs|qt|qv|qw|qx|qy|qz|rb|rc|rd|rf|rg|rj|rk|rl|rm|rn|rp|rq|rr|rs|rt|rv|rx|rz|sb|sd|sf|sg|sj|sr|ss|sv|sx|sz|tb|tc|td|tf|tg|tj|tk|tl|tm|tn|tp|tq|tt|tv|tx|tz|vb|vc|vd|vf|vg|vh|vj|vk|vl|vm|vn|vp|vq|vr|vs|vt|vv|vx|vz|wb|wc|wd|wf|wg|wj|wk|wl|wm|wn|wp|wq|ws|wt|wv|wx|wz|xb|xc|xd|xf|xg|xh|xj|xk|xl|xm|xn|xp|xq|xr|xs|xt|xv|xw|xx|xz|zb|zc|zd|zf|zg|zh|zj|zk|zl|zm|zn|zp|zq|zr|zs|zt|zv|zw|zx|zz))/;
const KEYBOARD_MASH_RE = /(?:asdf|sdfg|dfgh|fghj|ghjk|hjkl|qwer|wert|erty|rtyu|tyui|yuio|uiop|zxcv|xcvb|cvbn|vbnm|jgio|oiej|erhj|knjr|qrio|goer|ljog|ggga|aggga)/;
const WEIRD_VOWEL_TRIO_RE = /(?:oie|oei|aei|uoa|eoi|iau|uoi|aoe)/;

function isGibberishSingleToken(lower: string): boolean {
  // Pure numbers or valid ordinals (e.g., 20, 1st, 2nd, 3rd, 10th) are not gibberish
  if (/^\d+(?:st|nd|rd|th)?$/.test(lower)) return false;

  // Mixed digits + letters (e.g. ol3hg, li45h, oirgio24hjgoiggm) except tiny whitelist like 24h / 3d / b1 / b2 / c1 / c2
  if (/[a-z]/.test(lower) && /\d/.test(lower)) {
    if (!/^(?:24h|3d|2d|[abc][12])$/.test(lower)) {
      return true;
    }
  }

  // Only inspect pure alphabetic / apostrophe tokens from here
  const alpha = lower.replace(/['’]/g, '');
  if (!alpha) return true;
  if (/[^a-z]/.test(alpha)) return true;

  // Known valid English words are never gibberish
  if (isKnownEnglishWord(alpha)) return false;

  // 1-letter tokens other than 'a' and 'i' (like g, n, h, s)
  if (alpha.length === 1) {
    return alpha !== 'a' && alpha !== 'i';
  }

  // 2-letter tokens must be in valid short words
  if (alpha.length === 2) {
    if (VALID_SHORT_WORDS.has(alpha)) return false;
    // Unrecognized 2-letter fragments like gs, gr, sa, er, ga, etc.
    return true;
  }

  // 3+ identical characters in a row (e.g. aggga, gggg, sooo)
  if (/(.)\1\1/.test(alpha)) return true;

  // Must contain at least one vowel (including y)
  if (!/[aeiouy]/.test(alpha)) return true;

  // Long consonant runs (5+ consonants not ending in ths/ghts, or 6+ consonants)
  if (/[bcdfghjklmnpqrstvwxz]{6,}/.test(alpha)) return true;
  if (/[bcdfghjklmnpqrstvwxz]{5,}/.test(alpha) && !/(?:ths|ghts)$/.test(alpha)) return true;

  // Impossible English word starts or weird vowel clusters or keyboard mash
  if (IMPOSSIBLE_ONSET_RE.test(alpha)) return true;
  if (WEIRD_VOWEL_TRIO_RE.test(alpha)) return true;
  if (KEYBOARD_MASH_RE.test(alpha)) return true;

  // Long words (>=10 chars) that aren't recognized and have too few vowels or odd structure
  if (alpha.length >= 10) {
    const vowelCount = (alpha.match(/[aeiouy]/g) ?? []).length;
    if (vowelCount / alpha.length < 0.22) return true;
  }

  return false;
}

function isGibberishToken(rawToken: string): boolean {
  const cleaned = rawToken.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '');
  if (!cleaned) return false;
  const lower = cleaned.toLowerCase();

  if (lower.includes('-')) {
    const parts = lower.split(/-+/).filter(Boolean);
    if (parts.length === 0) return true;
    return parts.some((part) => isGibberishSingleToken(part));
  }

  return isGibberishSingleToken(lower);
}

function isRecognizedEnglishToken(rawToken: string): boolean {
  const lower = rawToken.toLowerCase();
  if (/^\d+(?:st|nd|rd|th)?$/.test(lower)) return true;
  if (lower.includes('-')) {
    const parts = lower.split(/-+/).filter(Boolean);
    return (
      parts.length > 0 &&
      parts.every((p) => /^\d+(?:st|nd|rd|th)?$/.test(p) || isKnownEnglishWord(p))
    );
  }
  return isKnownEnglishWord(lower.replace(/['’]/g, ''));
}

export interface WritingValidationResult {
  valid: boolean;
  issues: string[];
  message: string;
}

export function validateWritingSubmission(
  text: string,
  minWords: number,
  maxWords: number,
  options?: { isBulkInsertion?: boolean },
): WritingValidationResult {
  const wordCount = countWords(text);
  const limitCheck = checkWritingWordLimit(wordCount, minWords, maxWords);
  if (!limitCheck.valid) {
    return {
      valid: false,
      issues: [limitCheck.message],
      message: limitCheck.message,
    };
  }

  const trimmed = text.trim();
  const rawTokens = trimmed.split(/\s+/).filter(Boolean);
  const symbolOnlyCount = rawTokens.filter((t) => !/[a-zA-Z0-9]/.test(t)).length;
  if (symbolOnlyCount >= 2) {
    return {
      valid: false,
      issues: ['Remove stray symbols or punctuation-only tokens from your response.'],
      message: 'Remove stray symbols or punctuation-only tokens from your response.',
    };
  }

  const alphaTokens = rawTokens
    .map((t) => t.replace(/^[^a-zA-Z0-9'’-]+|[^a-zA-Z0-9'’-]+$/g, ''))
    .filter(Boolean);

  const gibberishSamples: string[] = [];
  let gibberishCount = 0;
  let recognizedCount = 0;

  for (const tok of alphaTokens) {
    if (isGibberishToken(tok)) {
      gibberishCount += 1;
      if (gibberishSamples.length < 4 && !gibberishSamples.includes(tok)) {
        gibberishSamples.push(tok);
      }
    }
    if (isRecognizedEnglishToken(tok)) {
      recognizedCount += 1;
    }
  }

  const issues: string[] = [];
  const totalEvaluated = Math.max(1, alphaTokens.length);
  const recognizedRatio = recognizedCount / totalEvaluated;
  const gibberishRatio = gibberishCount / totalEvaluated;

  if (
    gibberishCount >= 2 ||
    gibberishRatio > 0.2 ||
    (totalEvaluated >= 5 && recognizedRatio < 0.45)
  ) {
    const sampleText =
      gibberishSamples.length > 0
        ? ` (e.g., ${gibberishSamples.map((s) => `"${s}"`).join(', ')})`
        : '';
    issues.push(
      `Your response contains unrecognized or gibberish text${sampleText}. Write clear, meaningful English sentences addressing the prompt.`,
    );
    return {
      valid: false,
      issues,
      message: issues[0],
    };
  }

  const normalizedWords = alphaTokens.map((t) => t.toLowerCase());
  const uniqueWordCount = new Set(normalizedWords).size;

  // Reject manually typed repetitive spam (while allowing bulk-inserted test strings to be caught by authorship guard)
  if (
    !options?.isBulkInsertion &&
    ((wordCount >= 5 && uniqueWordCount <= 2) ||
      (wordCount >= 12 && uniqueWordCount / wordCount < 0.35))
  ) {
    issues.push('Write complete, varied sentences instead of repeating the same words or phrases.');
    return {
      valid: false,
      issues,
      message: issues[0],
    };
  }

  // Basic grammar and mechanics checks on multi-word responses
  if (!options?.isBulkInsertion && wordCount >= 4) {
    // Sentence capitalization (first letter + start of subsequent sentences)
    const firstAlpha = trimmed.match(/[a-zA-Z]/)?.[0];
    if (firstAlpha && firstAlpha === firstAlpha.toLowerCase()) {
      issues.push('Start your response with a capital letter.');
    } else {
      const sentenceStartMatch = /(?:^|\s)([a-zA-Z]{2,})[.!?]\s+([a-z]{2,})/.exec(trimmed);
      if (sentenceStartMatch) {
        const prevWord = sentenceStartMatch[1].toLowerCase();
        if (!['mr', 'ms', 'mrs', 'dr', 'prof', 'etc', 'vs', 'fig', 'vol', 'no'].includes(prevWord)) {
          issues.push('Capitalize the first word of every sentence.');
        }
      }
    }

    // Sentence-ending punctuation
    if (!/[.!?]["'”’)]*$/.test(trimmed)) {
      issues.push('End your response with proper punctuation (., !, or ?).');
    }

    // Consecutive duplicate words (e.g., "the the")
    for (let i = 1; i < normalizedWords.length; i++) {
      if (normalizedWords[i] === normalizedWords[i - 1] && /^[a-z]+$/.test(normalizedWords[i])) {
        issues.push(`Remove the repeated word "${normalizedWords[i]} ${normalizedWords[i]}".`);
        break;
      }
    }

    // Standalone lowercase "i" and lowercase "i'm / i've / i'll / i'd"
    if (/(?:^|[\s("'])i(?:'m|'ve|'ll|'d)?(?=$|[\s.,!?;:"')])/ .test(trimmed)) {
      issues.push('Capitalize the pronoun "I".');
    }

    // High-confidence grammar checks
    if (/(?:^|\s)i\s+(?:is|are|has|goes|likes|wants|needs|studies|writes)\b/i.test(trimmed)) {
      issues.push('Check subject-verb agreement (use "I am", "I have", or base verbs after "I").');
    }
    if (/\b(?:they|we|you)\s+(?:is|was|has|goes|does)\b/i.test(trimmed)) {
      issues.push('Check subject-verb agreement with plural subjects ("they / we / you" pair with "are / were / have / do").');
    }
    if (/\b(?:he|she|it)\s+(?:are|have|don['’]?t|do\s+not)\b/i.test(trimmed)) {
      issues.push('Check subject-verb agreement with singular subjects ("he / she / it" pair with "is / has / does not").');
    }
    if (/\b(?:does|did)\s+not\s+(?:goes|went|makes|made|takes|took|comes|came|has|had|writes|wrote)\b/i.test(trimmed)) {
      issues.push('Use the base verb after "does not" or "did not" (for example, "did not go").');
    }
    if (/\b(?:should|could|would|must)\s+(?:is|are|was|were|goes|went|has|had)\b/i.test(trimmed)) {
      issues.push('Use the base verb after modal verbs such as "should", "could", "would", or "must".');
    }
    if (/\bmore\s+(?:better|worse|faster|slower|easier|harder|bigger|smaller)\b/i.test(trimmed)) {
      issues.push('Avoid double comparatives (use "better" instead of "more better").');
    }
    if (/\ba\s+(?:apple|orange|umbrella|elephant|idea|essay|exam|article|important|hour|honest|animal|opinion|example|issue|effort|office|email|error|ocean|opportunity|exercise|improvement|adult)\b/i.test(trimmed)) {
      issues.push('Use "an" before words that start with a vowel sound.');
    }
    if (/\ban\s+(?:book|student|teacher|phone|habit|focus|school|device|table|garden|system|university|user|uniform|unique|useful|unit|one)\b/i.test(trimmed)) {
      issues.push('Use "a" before words that start with a consonant sound.');
    }
  }

  if (issues.length > 0) {
    return {
      valid: false,
      issues,
      message: issues[0],
    };
  }

  return {
    valid: true,
    issues: [],
    message: 'Writing checks passed: valid English words, sentence mechanics, and word range.',
  };
}

// --- Speaking Number Normalization & Read-Aloud Evaluation ---

const CARDINAL_UNITS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const CARDINAL_TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const CARDINAL_SCALES: Record<string, number> = {
  hundred: 100,
  thousand: 1000,
  million: 1000000,
};

const ORDINAL_UNITS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
  eleventh: 11,
  twelfth: 12,
  thirteenth: 13,
  fourteenth: 14,
  fifteenth: 15,
  sixteenth: 16,
  seventeenth: 17,
  eighteenth: 18,
  nineteenth: 19,
};

const ORDINAL_TENS: Record<string, number> = {
  twentieth: 20,
  thirtieth: 30,
  fortieth: 40,
  fiftieth: 50,
  sixtieth: 60,
  seventieth: 70,
  eightieth: 80,
  ninetieth: 90,
};

const ORDINAL_SCALES: Record<string, number> = {
  hundredth: 100,
  thousandth: 1000,
  millionth: 1000000,
};

export function normalizeSpeechToken(token: string): string {
  const base = token
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/gi, '')
    .replace(/['’]/g, '');

  if (!base) return '';

  // Comma-formatted integers like "1,000" -> "1000", "07" -> "7"
  if (/^\d[\d,]*$/.test(base)) {
    const cleanNum = base.replace(/,/g, '');
    return String(Number(cleanNum));
  }

  // Ordinal digits like "1st", "2nd", "3rd", "21st" -> "ord:1"
  const ordDigit = /^(\d[\d,]*)(?:st|nd|rd|th)$/.exec(base);
  if (ordDigit) {
    return `ord:${Number(ordDigit[1].replace(/,/g, ''))}`;
  }

  if (base in CARDINAL_UNITS) return String(CARDINAL_UNITS[base]);
  if (base in CARDINAL_TENS) return String(CARDINAL_TENS[base]);
  if (base in ORDINAL_UNITS) return `ord:${ORDINAL_UNITS[base]}`;
  if (base in ORDINAL_TENS) return `ord:${ORDINAL_TENS[base]}`;

  return base;
}

function splitSpeechSubtokensRaw(rawToken: string): string[] {
  const parts = rawToken.split(/[-–—/]+/);
  const out: string[] = [];
  for (const part of parts) {
    const trimmedPct = part.trim().replace(/[.,!?;:"'”’)]+$/, '');
    const pctMatch = /^(\d[\d,]*(?:\.\d+)?)%$/.exec(trimmedPct);
    if (pctMatch) {
      out.push(pctMatch[1].toLowerCase(), 'percent');
      continue;
    }
    const clean = part
      .toLowerCase()
      .replace(/^[^a-z0-9']+|[^a-z0-9'.]+$/gi, '')
      .replace(/\.+$/, '')
      .replace(/['’]/g, '');
    if (clean) out.push(clean);
  }
  return out;
}

interface CanonicalTokenEntry {
  word: string;
  targetIndices: number[];
}

function isCardinalWord(tok: string): boolean {
  return tok in CARDINAL_UNITS || tok in CARDINAL_TENS || tok in CARDINAL_SCALES;
}

function isOrdinalWord(tok: string): boolean {
  return tok in ORDINAL_UNITS || tok in ORDINAL_TENS || tok in ORDINAL_SCALES;
}

function parseNumberPhrase(
  entries: Array<{ raw: string; targetIndex: number }>,
  startIdx: number,
): { canonical: string; consumed: number; targetIndices: number[] } | null {
  const first = entries[startIdx]?.raw;
  if (!first) return null;

  // Handle single numeric digits / ordinal digits immediately
  if (/^\d[\d,]*$/.test(first)) {
    return {
      canonical: String(Number(first.replace(/,/g, ''))),
      consumed: 1,
      targetIndices: [entries[startIdx].targetIndex],
    };
  }
  const ordDigit = /^(\d[\d,]*)(?:st|nd|rd|th)$/.exec(first);
  if (ordDigit) {
    return {
      canonical: `ord:${Number(ordDigit[1].replace(/,/g, ''))}`,
      consumed: 1,
      targetIndices: [entries[startIdx].targetIndex],
    };
  }

  // Single ordinal word
  if (first in ORDINAL_UNITS) {
    return {
      canonical: `ord:${ORDINAL_UNITS[first]}`,
      consumed: 1,
      targetIndices: [entries[startIdx].targetIndex],
    };
  }
  if (first in ORDINAL_TENS) {
    return {
      canonical: `ord:${ORDINAL_TENS[first]}`,
      consumed: 1,
      targetIndices: [entries[startIdx].targetIndex],
    };
  }
  if (first in ORDINAL_SCALES) {
    return {
      canonical: `ord:${ORDINAL_SCALES[first]}`,
      consumed: 1,
      targetIndices: [entries[startIdx].targetIndex],
    };
  }

  if (!isCardinalWord(first)) {
    return null;
  }

  let total = 0;
  let current = 0;
  let i = startIdx;
  let isOrd = false;
  let lastKind: 'unit' | 'teen' | 'ten' | 'scale' | null = null;
  const indices: number[] = [];

  while (i < entries.length) {
    const tok = entries[i].raw;

    // Allow optional "and" only right after a scale (e.g., "one hundred and twenty")
    if (tok === 'and' && lastKind === 'scale' && i + 1 < entries.length) {
      const peek = entries[i + 1].raw;
      if (isCardinalWord(peek) || isOrdinalWord(peek)) {
        indices.push(entries[i].targetIndex);
        i += 1;
        continue;
      }
      break;
    }

    if (tok in CARDINAL_UNITS) {
      const val = CARDINAL_UNITS[tok];
      // Two unit/teen numbers in a row (e.g. "one two") should stay separate tokens
      if (lastKind === 'unit' || lastKind === 'teen') break;
      // Tens + unit (e.g. "twenty one") combines; zero does not combine after tens
      if (lastKind === 'ten' && (val === 0 || val >= 10)) break;
      current += val;
      lastKind = val >= 10 ? 'teen' : 'unit';
      indices.push(entries[i].targetIndex);
      i += 1;
      continue;
    }

    if (tok in CARDINAL_TENS) {
      // Support 4-digit spoken years like "nineteen ninety five" -> 1995
      if (lastKind === 'teen' && total === 0 && current >= 11 && current <= 19) {
        let yearTail = CARDINAL_TENS[tok];
        indices.push(entries[i].targetIndex);
        i += 1;
        if (i < entries.length && entries[i].raw in CARDINAL_UNITS) {
          const u = CARDINAL_UNITS[entries[i].raw];
          if (u >= 1 && u <= 9) {
            yearTail += u;
            indices.push(entries[i].targetIndex);
            i += 1;
          }
        }
        return {
          canonical: String(current * 100 + yearTail),
          consumed: i - startIdx,
          targetIndices: Array.from(new Set(indices)),
        };
      }
      // Two tens in a row (e.g. "twenty thirty") stay separate
      if (lastKind === 'unit' || lastKind === 'teen' || lastKind === 'ten') break;
      current += CARDINAL_TENS[tok];
      lastKind = 'ten';
      indices.push(entries[i].targetIndex);
      i += 1;
      continue;
    }

    if (tok in CARDINAL_SCALES) {
      const scale = CARDINAL_SCALES[tok];
      const base = current === 0 ? 1 : current;
      if (scale === 100) {
        current = base * 100;
      } else {
        total += base * scale;
        current = 0;
      }
      lastKind = 'scale';
      indices.push(entries[i].targetIndex);
      i += 1;
      continue;
    }

    // Compound ordinals like "twenty first" or "one hundredth"
    if (tok in ORDINAL_UNITS) {
      const val = ORDINAL_UNITS[tok];
      if (lastKind === 'unit' || lastKind === 'teen') break;
      if (lastKind === 'ten' && val >= 10) break;
      current += val;
      isOrd = true;
      indices.push(entries[i].targetIndex);
      i += 1;
      break;
    }
    if (tok in ORDINAL_TENS) {
      if (lastKind === 'unit' || lastKind === 'teen' || lastKind === 'ten') break;
      current += ORDINAL_TENS[tok];
      isOrd = true;
      indices.push(entries[i].targetIndex);
      i += 1;
      break;
    }
    if (tok in ORDINAL_SCALES) {
      const scale = ORDINAL_SCALES[tok];
      const base = current === 0 ? 1 : current;
      if (scale === 100) {
        current = base * 100;
      } else {
        total += base * scale;
        current = 0;
      }
      isOrd = true;
      indices.push(entries[i].targetIndex);
      i += 1;
      break;
    }

    break;
  }

  const value = total + current;
  return {
    canonical: isOrd ? `ord:${value}` : String(value),
    consumed: i - startIdx,
    targetIndices: Array.from(new Set(indices)),
  };
}

function buildCanonicalSpeechSequence(text: string): CanonicalTokenEntry[] {
  const rawTokens = text.trim().split(/\s+/).filter(Boolean);
  const flat: Array<{ raw: string; targetIndex: number }> = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    const subs = splitSpeechSubtokensRaw(rawTokens[idx]);
    for (const sub of subs) {
      flat.push({ raw: sub, targetIndex: idx });
    }
  }

  const result: CanonicalTokenEntry[] = [];
  let i = 0;
  while (i < flat.length) {
    const decimalMatch = /^(\d[\d,]*)\.(\d+)$/.exec(flat[i].raw);
    if (decimalMatch) {
      const intCanonical = String(Number(decimalMatch[1].replace(/,/g, '')));
      const fracDigits = decimalMatch[2];
      const tIdx = flat[i].targetIndex;
      result.push({ word: intCanonical, targetIndices: [tIdx] });
      result.push({ word: 'point', targetIndices: [tIdx] });
      for (const ch of fracDigits) {
        result.push({ word: ch, targetIndices: [tIdx] });
      }
      i += 1;
      continue;
    }

    // After "point", consume fractional digit words individually so "three point five million" aligns with "3.5 million"
    const prevWord = result[result.length - 1]?.word;
    if (prevWord === 'point' && flat[i].raw in CARDINAL_UNITS) {
      while (i < flat.length && flat[i].raw in CARDINAL_UNITS && CARDINAL_UNITS[flat[i].raw] < 10) {
        result.push({
          word: String(CARDINAL_UNITS[flat[i].raw]),
          targetIndices: [flat[i].targetIndex],
        });
        i += 1;
      }
      continue;
    }

    const parsedNum = parseNumberPhrase(flat, i);
    if (parsedNum) {
      result.push({
        word: parsedNum.canonical,
        targetIndices: parsedNum.targetIndices,
      });
      i += parsedNum.consumed;
    } else {
      const norm = normalizeSpeechToken(flat[i].raw);
      if (norm) {
        result.push({
          word: norm,
          targetIndices: [flat[i].targetIndex],
        });
      }
      i += 1;
    }
  }

  return result;
}

export function tokenizeWordsForSpeech(text: string): string[] {
  return buildCanonicalSpeechSequence(text).map((entry) => entry.word);
}

export interface SpeakingEvaluation {
  targetWords: string[];
  spokenWords: string[];
  matchedTargetIndices: number[];
  matchedWordCount: number;
  accuracyPercent: number | null;
  wordsPerMinute: number | null;
}

/**
 * Evaluates spoken transcript against target paragraph using order-preserving LCS
 * with spoken/written number normalization so "7" matches "seven" and repeated
 * filler words cannot inflate word-match accuracy.
 */
export function evaluateSpeakingReadAloud(
  targetParagraph: string,
  spokenTranscript: string,
  durationMs: number,
): SpeakingEvaluation {
  const targetEntries = buildCanonicalSpeechSequence(targetParagraph);
  const targetWords = targetEntries.map((e) => e.word);
  const spokenWords = tokenizeWordsForSpeech(spokenTranscript);

  const wordsPerMinute =
    durationMs >= 1000 && spokenWords.length > 0
      ? Math.round(spokenWords.length / (durationMs / 60000))
      : null;

  if (targetWords.length === 0 || spokenWords.length === 0) {
    return {
      targetWords,
      spokenWords,
      matchedTargetIndices: [],
      matchedWordCount: 0,
      accuracyPercent: null,
      wordsPerMinute,
    };
  }

  const n = targetWords.length;
  const m = spokenWords.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (targetWords[i - 1] === spokenWords[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = dp[i - 1][j] >= dp[i][j - 1] ? dp[i - 1][j] : dp[i][j - 1];
      }
    }
  }

  const matchedPositions: number[] = [];
  let matchedCount = 0;
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (targetWords[i - 1] === spokenWords[j - 1]) {
      matchedCount += 1;
      for (const tIdx of targetEntries[i - 1].targetIndices) {
        matchedPositions.push(tIdx);
      }
      i -= 1;
      j -= 1;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  matchedPositions.sort((a, b) => a - b);

  const matchedTargetIndices = Array.from(new Set(matchedPositions));
  const accuracyPercent = Math.round((matchedCount / targetWords.length) * 100);

  return {
    targetWords,
    spokenWords,
    matchedTargetIndices,
    matchedWordCount: matchedCount,
    accuracyPercent,
    wordsPerMinute,
  };
}
