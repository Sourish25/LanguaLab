import type { WritingAiCorrection, WritingErrorCategory } from '../types/domain';
import { toCanonicalEnglishToken, UK_TO_US_SPELLING } from './ukUsVariants';

// Broad offline core lexicon of everyday, academic, technology, essay, email,
// report, and application words (augmented automatically with UK_TO_US_SPELLING
// and morphological prefix/suffix stemming).
const CORE_WORDS_RAW = `
a an the i me my mine myself we us our ours ourselves you your yours yourself yourselves
he him his himself she her hers herself it its itself they them their theirs themselves
this that these those who whom whose which what whatever whoever whichever
and or but nor so yet for because since although though while whereas if unless until till
when whenever where wherever whether as than once before after during while since
in on at by to from of with without about above across after against along among around
before behind below beneath beside between beyond by down during except inside into near
off onto out outside over past through throughout toward towards under underneath up upon within
am is are was were be been being have has had having do does did doing done
can could will would shall should may might must ought need dare used
not no yes never always often sometimes usually rarely seldom ever already still yet just only
all any both each every few many more most much neither none other another several some such own same
very too also even just only soon now then here there how why where when
well better best bad worse worst good great high low new old big small large tiny huge
zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen
sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety
hundred thousand million billion first second third fourth fifth sixth seventh eighth ninth tenth

abandon ability able abroad absence absent absolute abstract abuse academic accept acceptable
access accident accommodate accompany accomplish according account accuracy accurate achieve
achievement acknowledge acquire across act action active activity actor actual adapt add addition
additional address adequate adjust administration admire admit adopt adult advance advantage
adventure advertise advertisement advice advise affair affect afford afraid afternoon again
against age agency agenda agent aggressive agree agreement ahead aid aim air airport alarm
album alert alike alive allow allowance almost alone along alongside aloud already alter
alternative altogether always amaze amazing ambition ambitious among amount analyse analysis
analyst analyze ancient anger angle angry animal anniversary announce announcement annoy annual
answer anxiety anxious any anybody anyone anything anyway anywhere apart apartment apologize
apology app apparent appeal appear appearance appetite applaud apple application apply appoint
appointment appreciate appreciation approach appropriate approval approve approximately area
argue argument arise arm army around arrange arrangement arrest arrival arrive arrow art article
artificial artist aside ask asleep aspect aspire assault assemble assess assessment asset assign
assignment assist assistance assistant associate association assume assumption assure astronaut
atmosphere attach attachment attack attempt attend attendance attention attitude attract
attraction attractive attribute audience audio aunt author authority automatic automatically
autumn availability available avenue average avoid awake award aware awareness away awful

baby back background backup backward bacteria badge bag bake bakery balance ball band bank bar
bare barely barrier base basic basically basis basket bath battery battle beach beam bean bear
beard beat beautiful beauty become bed bedroom beef beer begin beginning behalf behave behavior
behaviour behind belief believe bell belong below belt bench bend beneath benefit beneficial
beside besides best bet better between beyond bicycle bid bike bill bind biology bird birth
birthday bit bite bitter black blade blame blank blanket blind block blog blood blow blue board
boat body boil bold bomb bond bone bonus book bookshelf boom boot border boring born borrow
boss both bother bottle bottom bound boundary bowl box boy bracket brain branch brand brave
bread break breakfast breath breathe brick bridge brief briefly bright brilliant bring broad
broadcast broken brother brown brush bubble bucket budget build building bullet bump bunch
burn burnout burst bus business busy button buy buyer

cabin cabinet cable cafe cage cake calculate calculation calendar call calm camera camp campaign
campus cancel cancer candidate candy cap capable capacity capital captain capture car carbon
card care career careful carefully careless carpet carry cart case cash cast castle casual cat
catalog catch category cause caution cautious cave cease ceiling celebrate celebration cell
center central century ceremony certain certainly certainty chain chair challenge chamber
champion chance change channel chaos chapter character characteristic charity charm chart chase
chat cheap check cheek cheese chemical chemistry chest chicken chief child childhood children
chin choice choose chop chronic church circle circuit circumstance cite citizen city civic civil
claim clarify clarity class classic classical classroom clause clean clear clearly clerk clever
client climate climb clinic clock close closely closer closest closet cloth clothes clothing
cloud club clue coach coal coast coat code coffee coin coincide cold collapse colleague collect
collection collective college color colour column combine comfort comfortable command comment
commerce commercial commission commit commitment committee common commonly communicate
communication community commute commuter company compare comparison compete competition
competitive complain complaint complete completely complex complexity component compose
composition compound comprehensive compress compromise computer concentrate concentration
concept concern conclude conclusion concrete condition conduct confer conference confidence
confident confirm conflict confront confuse confusion connect connection conscience conscious
consensus consequence consequently conservative consider considerable consideration consist
consistent consistently constant constantly construct construction consult consultation consume
consumer contact contain container contemporary content contest context continue continuous
continuously contract contrast contribute contribution control convenient conversation convert
convince cook cookie cool cooperate cooperation coordinate coordination copy core corner
correct correction correctly correlate correspond cost cottage cotton couch could council
counsel count counter counterpart country county couple courage course court courtyard cousin
cover coverage cow crack craft crash crazy create creation creative creativity creator creature
credit crew crime criminal crisis crisp criteria criterion critic critical criticism criticize
crop cross crowd crowded crown crucial cruel cruise crush cry crystal cue cultural culture cup
cupboard cure curiosity curious curl currency current currently curriculum curtain curve custom
customer cut cycle cyclist

dad daily damage damp dance danger dangerous dare dark darkness data database date daughter
dawn day daylight deadline deadly deal dealer dear debate debt decade decay decent decide
decision decisive deck declare decline decorate decrease dedicate deep deeply defeat defect
defend defense defend defensive deficit define definite definitely definition degree delay
deliberate deliberately delicate delicious delight deliver delivery demand democracy democratic
demonstrate demonstration dense density deny depart department departure depend dependent
depress depression depth derive describe description desert deserve design designate designer
desire desk desktop desperate despite destination destroy detail detailed detect determination
determine develop developer development device devote dialogue diary dictionary die diet differ
difference different differently difficult difficulty dig digital dignity dimension dining dinner
direct direction directly director directory dirt dirty disadvantage disagree disappear
disappoint disappointment disaster discipline disclose discount discourage discover discovery
discuss discussion disease dish disk dismiss display dispute disrupt disruption distance distant
distinct distinction distinguish distract distraction distribute distribution district disturb
dive diverse diversity divide division do doctor document documentary dog dollar domain domestic
dominate donate donation door dose dot double doubt down download draft drag drain drama
dramatic draw drawer drawing dream dress drift drill drink drive driver drop drought drown
drug drum dry due dull dump durable duration during dust duty dying

each eager ear early earn earth ease easily east easy eat echo ecology economic economics
economist economy ecosystem edge edit edition editor editorial educate education educational
educator effect effective effectively effectiveness efficiency efficient efficiently effort egg
either elaborate elastic elderly elect election electric electrical electricity electronic
electronics element elementary elephant elevator eligible eliminate elite else elsewhere email
embarrass embed embrace emerge emergency emotion emotional emphasis emphasize employ employee
employer employment empty enable enclose encourage encouragement end endless endure enemy
energy enforce engage engagement engine engineer engineering enhance enjoy enjoyable enormous
enough enquiry ensure enter enterprise entertain entertainment enthusiasm entire entirely
entity entrance entry envelope environment environmental episode equal equally equipment equip
equity equivalent era error escape especially essay essential essentially establish estate
estimate ethic ethical ethics ethnic evaluate evaluation even evening event eventually ever
every everybody everyday everyone everything everywhere evidence evident evil evolve exact
exactly exam examination examine example exceed excellent except exception excess excessive
exchange excite excitement exciting exclude excuse execute exercise exhaust exhibit exist
existence existing exit expand expansion expect expectation expense expensive experience
experiment expert explain explanation explicit explore explosion export expose exposure express
expression extend extension extensive extent external extra extraordinary extreme extremely eye

fabric face facility fact factor factory faculty fade fail failure faint fair fairly faith fall
false fame familiar family famous fan fancy far farm farmer fashion fast fat fatal fate father
fault favor favorable favorite favour favourable favourite fear feature federal fee feed feedback
feel feeling fellow female fence ferry festival fetch fever few fiber fiction field fierce
fifteen fifth fifty fight figure file fill film filter final finally finance financial find
finding fine finger finish fire firm firmly first fish fit fix fixed flag flash flat flavor
flavour flaw fleet flesh flexible flexibility flight flip float flood floor flow flower flu
fluent fluency fluid fly focus fog fold folder follow follower following fond food fool foot
football force forecast forehead foreign forest forever forget forgive fork form formal formally
format formation former formerly formula forth fortunate fortunately fortune forum forward
foster found foundation founder fountain fraction fragile fragment frame framework frank free
freedom freeze frequency frequent frequently fresh friction friend friendly friendship frighten
from front frontier frost frozen fruit frustrate frustration fuel fulfill full fully fun
function fund fundamental funny furniture further furthermore future

gadget gain gallery game gang gap garage garden gas gate gather gear gender general generally
generate generation generous gentle genuinely geography get giant gift girl give glad glance
glass glimpse global globe glow glue go goal god gold golden good goods gorgeous govern
government grab grace grade gradual gradually graduate grain grand grant graph grasp grass
grateful grave gray great greatly green greet greeting grey grief grill grip grocery gross
ground group grow growth guarantee guard guess guest guidance guide guideline guilty guitar
guy gym

habit hair half hall hallway hand handful handle hang happen happiness happy harbor harbour
hard harder hardly harm harmful harmony harsh harvest hat hate haul have hazard head headache
headline headquarters heal health healthy hear hearing heart heat heavy heavily heel height
hello help helpful helpless hence her here heritage hero hesitate hidden hide high highlight
highly highway hike hill hint hire historic historical history hit hobby hold hole holiday
hollow home homework honest honestly honesty honey honor honour hood hook hope hopeful horror
horse hospital host hostage hot hotel hour hourly house household housing how however huge human
humidity humor humour hunger hungry hunt hurry hurt husband hygiene hypothesis

ice icon idea ideal ideally identical identify identity idiot if ignore ill illness illustrate
illustration image imagination imagine immediate immediately immense impact implement
implementation implication imply import importance important importantly impose impossible
impress impression impressive improve improvement impulse in incentive incident include including
income incorporate increase increasingly incredible indeed independence independent independently
index indicate indicator indirect individual indoor induce industry inevitable inevitably
infant infect infection infer inflation influence inform informal information ingredient
inherent inhibit initial initially initiative inject injure injury inner innocent innovation
innovative input inquiry insect insert inside insight insist inspect inspection inspire
inspiration install instance instant instead instinct institute institution instruct instruction
instructor instrument insurance integrate integrity intellect intellectual intelligence intelligent
intend intense intensity intensive intent intention intentional intentionally interact interaction
interest interesting interface interfere internal international internet interpret interpretation
interrupt interruption interval intervene interview intimate into introduce introduction invade
invent invention invest investigate investigation investment invisible invite invoke involve
iron irony irregular island isolate issue item itself

jacket jar jaw jazz jelly jet job join joint joke journal journalism journalist journey joy
judge judgment judicial juice jump junction junior junk jury just justice justify

keen keep key keyboard kick kid kill kilogram kilometer kilometre kind kindness king kingdom
kiss kit kitchen knee knife knock knot know knowledge lab label labor labour lack ladder lady
lake lamp land landing landscape lane language laptop large largely last late lately later
latest laugh laughter launch law lawn lawyer lay layer lazy lead leader leadership leading leaf
league lean leap learn learner learning least leather leave lecture left leg legal legend
legislate legislation legitimate leisure lemon lend length lens less lesson let letter level
liberty library license lid lie life lifestyle lift light lighting likely limb limit limitation
limited line link lion lip liquid list listen listener literacy literally literary literature
little live lively liver living load loan local locate location lock logic logical lonely long
look loop loose lose loss lost lot loud love lovely low lower loyal luck lucky luggage lunch
lung luxury

machine mad magazine magic mail main mainly maintain maintenance major majority make maker
male mall manage management manager mandatory manner manual manufacture many map marble march
margin marine mark market marketing marriage marry mask mass massive master mastery match mate
material math mathematics matter mature maximum may maybe mayor meal mean meaning meaningful
means meantime meanwhile measure measurement meat mechanic mechanism medal media medical
medicine medium meet meeting melody melt member membership memory mental mentally mention menu
merchant mere merely merge merit mess message metal meter method metric micro microphone
middle midnight might mild mile military milk mill million mind mine mineral minimal minimize
minimum minister minor minority minute miracle mirror miss mission mistake mix mixture mobile
mode model moderate modern modest modify module moist molecule moment momentum money monitor
monkey month monthly mood moon moral more moreover morning mortgage most mostly mother motion
motivate motivation motive motor mount mountain mouse mouth move movement movie much mud
multiple multiply muscle museum music musical musician must mutual mystery

nail name narrow nation national native natural naturally nature navigate near nearby nearly
neat necessarily necessary neck need negative neglect negotiate negotiation neighbor neighborhood
neighbour neighbourhood neither nerve nervous nest net network neutral never nevertheless new
newly news newsletter newspaper next nice night nine noise noisy nominate none nonsense noodle
noon nor norm normal normally north nose notable notably note notebook nothing notice
notification notifications notion noun novel now nowhere nuclear number numerous nurse nut

oak obey object objection objective obligation observe observation observer obtain obvious
obviously occasion occasionally occupy occur occurrence ocean odd odds of off offer office
officer official often oil ok okay old olympic once one ongoing online only onto open opening
operate operation operator opinion opponent opportunity oppose opposite opposition opt option
optional oral orange orbit order ordinary organ organic organization organize organized orient
orientation origin original originally other otherwise ought our ours ourselves out outcome
outdoor outer outline output outrage outside outstanding oven over overall overcome overflow
overhead overlook overnight overseas overview owe own owner ownership oxygen

pace pack package packet page pain painful paint painter painting pair palace pale palm pan
panel panic paper paragraph parallel parent park parking parliament part partial participate
participation particular particularly partly partner partnership party pass passage passenger
passion passionate passive password past patch path patience patient pattern pause pay payment
peace peaceful peak peer pen penalty pencil people pepper per perceive percent percentage
perception perfect perfectly perform performance perhaps period permanent permission permit
persist persistence persistent person personal personality personally perspective persuade
persuasion pet phase phenomenon philosophy phone photo photograph phrase physical physically
physician physics piano pick picture pie piece pile pill pilot pin pink pioneer pipe pitch pity
place plain plan plane planet planning plant plastic plate platform play player pleasant please
pleasure plenty plot plug plus pocket poem poet poetry point poison polar pole police policy
polite politely polish political politician politics poll pollute pollution pond pool poor
popular popularity population porch port portion portrait pose position positive positively
possess possession possibility possible possibly post postal poster postpone pot potato potential
potentially pound pour poverty powder power powerful practical practically practice practise
praise pray prayer preach precious precise precisely predict prediction prefer preference
preferred pregnant prejudice preliminary premier premise prepare preparation presence present
presentation preserve president press pressure presume pretend pretty prevent prevention
previous previously price pride primarily primary prime prince principal principle print prior
priority prison privacy private prize pro probable probably problem procedure proceed process
produce producer product production productive productivity profession professional professor
profile profit program programme progress prohibit project prominent promise promote promotion
prompt promptly pronounce pronunciation proof proper properly property proportion proposal
propose prospect protect protection protein protest proud prove provide provider province
provision psychology public publication publicly publish pull pulse pump punch punish punishment
pupil purchase pure purely purple purpose pursue push put puzzle

qualify quality quantity quarter queen query question quick quickly quiet quietly quit quite
quote

race racial radical radio rail rain rainbow raise rally random range rank rapid rapidly rare
rarely rat rate rather ratio rational raw reach react reaction read reader readily reading ready
real realistic reality realize realise really realm rear reason reasonable reasoning recall
receipt receive receiver recent recently reception recipe recipient recognize recognise recommend
recommendation record recover recovery recruit reduce reduction refer reference reflect
reflection reform refresh refrigerator refuse regard regarding regardless region regional
register regret regular regularly regulate regulation reinforce reject relate relation
relationship relative relatively relax relaxation release relevant reliable relief relieve
religion religious rely remain remaining remainder remark remarkable remember remind reminder
remote removal remove render renew rent repair repeat repeated repeatedly replace replacement
reply report reporter represent representation representative reputation request require requirement
rescue research researcher resemble resent reservation reserve reside resident residential
resign resist resistance resolve resort resource respect respectful respective respectively
respond response responsibility responsible rest restaurant restore restrain restrict restriction
result resume retain retention retire retreat reveal revenue reverse review revise revision
reward rhythm rice rich rid ride rider ridge right rigid ring riot rise risk rival river road
roar robot rock rocket rod role roll roof rooftop room root rope rose rough roughly round
route routine row royal rub rubber rude rug ruin rule ruler rumor run runner rural rush

sack sacred sad safe safely safety sail sailor sake salad salary sale salt same sample sand
sandwich satellite satisfaction satisfy sauce save saving say scale scan scare scarce scared
scary scene schedule scholar scholarship school science scientific scientist scope score screen
script scroll sculpture sea seal search season seat second secondary secret secretary section
sector secure security see seed seek seem segment seize seldom select selection self sell
semester seminar send senior sense sensible sensitive sentence sentiment separate separately
separation sequence series serious seriously serve server service session set setting settle
settlement seven several severe shade shadow shake shall shallow shame shape share sharp
sharply shed sheep sheet shelf shell shelter shift shine ship shirt shock shoe shoot shop
shopkeeper shopping shore short shortage shortly shot should shoulder shout show shower shut
shutter shy sick side sidewalk sigh sight sign signal signature significance significant
significantly silence silent silk silly silver similar similarly simple simplicity simply
simultaneous since sincerely sing single sink sir sister sit site situation six size sketch
skill skilled skin skip skirt sky slam slave sleep sleeve slice slide slight slightly slim slip
slope slow slowly small smart smartphone smell smile smoke smooth smoothly snake snap snow so
soap social society sock soft softly software soil solar sole solid solution solve some somebody
somehow someone something somewhat somewhere son song soon sophisticated sorry sort soul sound
soup source south space spare spark speak speaker special specialist specialize specialty
specific specifically speech speed spell spelling spend sphere spice spider spin spirit
spiritual spite split sponsor spoon sport spot spray spread spring square squeeze stability
stable stack staff stage stair staircase stake stamp stance stand standard star stare start
state statement station statistic status stay steady steadily steal steam steel steep steer stem
step stick sticky stiff still stimulate stir stock stomach stone stop storage store storm story
stove straight strain strand strange stranger strap strategic strategy stream street strength
strengthen stress stretch strict strictly strike string strip stroke strong strongly structure
structured struggle student studio study stuff stumble stupid style subject submit submission
subsequent substance substantial subtle suburb succeed success successful successfully such
sudden suddenly suffer sufficient sugar suggest suggestion suit suitable sum summarize summary
summer summit sun sunlight sunset sunshine super superb superior supermarket supervise
supervision supervisor supply support suppose suppress sure surely surface surge surgery
surprise surprising surround survey survive survival suspect suspend sustain sustainable
swallow swap swear sweat sweep sweet swell swift swim swing switch symbol sympathy symptom
sync syntax system

table tablet tackle tail take tale talent talk tall tank tap tape target task taste tax taxi
tea teach teacher team teamwork tear tech technical technique technology teenager telephone
television tell temperature temporary tempt temptation ten tend tendency tender tennis tense
tension tent term terminal terminology terrace terrible test text textbook texture thank thankful
thanks that theater theatre theme then theory therapy there thereby therefore thick thief thin
thing think thinking third thirst thirsty thirty this thorough thoroughly those though thought
thoughtful thousand threat threaten three throat through throughout throw thumb thus ticket
tide tidy tie tight tighten till timber time timeline timely timer timetable tiny tip tire
tired tissue title to toast today toe together toilet tolerance tolerate tomorrow tone tongue
tonight too tool tooth top topic total totally touch tough tour tourist tournament toward towards
towel tower town toxic trace track trade tradition traditional traffic tragedy trail train trainer
training trait transfer transform transformation transition translate translation transparent
transport trap trash travel traveler tray treasure treat treatment treaty tree tremendous trend
trial triangle tribe trick trigger trip triumph troop trophy trouble truck true truly trust
truth try tube tune tunnel turbine turn tutor tutorial twelve twenty twice twin twist two type
typical typically

ugly ultimate ultimately umbrella unable unaware uncertain uncertainty uncle uncomfortable
uncover under undergo undergraduate understand understanding undertake undo uneasy unexpected
unfair unfortunately uniform unify union unique unit unite unity universal universe university
unknown unless unlike unlikely unlock unnecessary unpleasant until unusual up update upgrade
upon upper upset urban urge urgent usage use used useful useless user usual usually utilize
utterly

vacation vacancy vacant vacuum valid validity valley valuable value van vanish variable variation
variety various vary vast vegetable vehicle vendor venture verb verbal version versus vertical
very vessel via vibrate vibration victim victory video view viewer village violate violence
violent virtual virtually virtue virus visible vision visit visitor visual vital vivid
vocabulary voice void volume voluntary volunteer vote voter vowel

wage wait waiting wake walk wall wallet wander want war warm warmth warn warning wash waste
watch water wave way we weak weakness wealth wealthy weapon wear weather web website wedding
week weekday weekend weekly weigh weight welcome welfare well west western wet whale what
whatever wheat wheel when whenever where whereas wherever whether which while whip whisper
white who whole whom whose why wide widely widespread width wife wild will willing win wind
window wine wing winter wipe wire wisdom wise wish wit with withdraw within without witness
woman women wonder wonderful wood wooden wool word work worker workforce workflow working
workout workshop world worldwide worry worse worsen worst worth worthwhile worthy would wound
wrap wrist write writer writing written wrong

yard year yearly yellow yes yesterday yet yield you young younger youth zero zone
`.trim();

const CORE_LEXICON = new Set<string>(
  CORE_WORDS_RAW.toLowerCase().split(/\s+/).filter(Boolean),
);

const SPOKEN_CHAT_EXTRA_WORDS = [
  'drank', 'drunk', 'sang', 'sung', 'swam', 'swum', 'wore', 'worn', 'woke', 'woken',
  'spoke', 'spoken', 'broke', 'broken', 'chose', 'chosen', 'drove', 'driven', 'flew', 'flown',
  'grew', 'grown', 'knew', 'known', 'forgot', 'forgotten', 'ate', 'eaten', 'slept', 'taught',
  'bought', 'caught', 'fought', 'thought', 'brought', 'sought', 'paid', 'said', 'sent', 'spent',
  'kept', 'meant', 'felt', 'left', 'met', 'sat', 'sold', 'told', 'held', 'built', 'began', 'begun',
  'fell', 'fallen', 'ran', 'won', 'went', 'came', 'gave', 'took', 'made', 'done', 'seen', 'been',
  'like', 'love', 'hate', 'liked', 'likes', 'loved', 'loves', 'rare', 'rarely', 'sure', 'cool',
  'nice', 'fine', 'glad', 'hurt', 'miss', 'missed', 'lost', 'late', 'fast', 'slow', 'busy', 'lazy',
  'easy', 'hard', 'real', 'true', 'free', 'full', 'kind', 'best', 'last', 'next', 'both', 'each',
  'same', 'talk', 'chat', 'call', 'text', 'send', 'wait', 'hope', 'wish', 'plan', 'stop', 'play',
  'read', 'cook', 'food', 'walk', 'home', 'trip', 'cafe', 'game', 'team', 'book', 'song', 'film',
  'show', 'hour', 'week', 'year', 'latte', 'slang', 'coder', 'bruh', 'someone', 'everyone', 'anyone', 'nobody', 'nothing', 'everything',
  'yeah', 'yep', 'nope', 'nah', 'hey', 'bye', 'wow', 'hmm', 'umm', 'uhh', 'erm', 'alright',
  'awesome', 'mom', 'mum', 'grandma', 'grandpa', 'roommate', 'roommates', 'flatmate', 'flatmates',
  'girlfriend', 'boyfriend', 'kinda', 'sorta', 'gonna', 'wanna', 'chai', 'pasta', 'curry', 'biryani',
  'dosa', 'tiffin', 'pizza', 'noodles', 'wifi', 'metro', 'snack', 'snacks', 'spicy', 'accent',
  'stutter', 'sleepy', 'hostel', 'waiter', 'chess', 'chef', 'chill', 'meme', 'memes', 'cricket',
  'badminton', 'netflix', 'anime', 'spotify', 'youtube', 'instagram', 'whatsapp', 'insta', 'tiktok',
  'reels', 'reel', 'chatgpt', 'gemini', 'laptops', 'phones', 'uni', 'viva', 'backlog', 'tensed',
  'burnt', 'workout', 'jog', 'playlist', 'lyrics', 'sketch', 'podcast', 'podcasts', 'documentary',
  'tournament', 'itinerary', 'suitcase', 'luggage', 'passport', 'visa', 'reschedule', 'headache',
  'fever', 'cough', 'anxious', 'procrastinate', 'procrastinating', 'burnout', 'stressed', 'stressful',
  'overwhelmed', 'exhausted', 'frustrated', 'disciplined', 'mindful', 'takeaway', 'neighbourhood',
  'favourites', 'favourite', 'organize', 'organise', 'prioritize', 'prioritise', 'summarize', 'summarise',
  'analyse', 'analyze', 'centre', 'programme', 'travelled', 'travelling', 'cancelled', 'cancelling',
  'auto', 'cab', 'cafe', 'cafes', 'hike', 'hiking', 'camping', 'guitar', 'piano', 'drums',
  'entrepreneur', 'colleague', 'colleagues', 'negotiation', 'hierarchy', 'conscience', 'colonel',
  'queue', 'archive', 'chaos', 'phenomenon', 'pronunciation', 'comfortable', 'vegetable', 'wednesday',
  'february', 'receipt', 'subtle', 'definitely', 'separate', 'necessary', 'specifically', 'perspective',
  'resilience', 'empathy', 'curriculum', 'consistency', 'spontaneous', 'symptom', 'discipline',
  'ielts', 'toefl', 'internship', 'resume', 'coding', 'developer', 'engineer', 'startup', 'founders',
  'deadline', 'deadlines', 'feedback', 'interview', 'interviews', 'presentation', 'presentations',
  'confidence', 'fluency', 'fluent', 'hesitate', 'hesitation', 'shy', 'bored', 'nervous', 'calm',
  'proud', 'motivated', 'upset', 'lonely', 'sad', 'angry', 'annoyed', 'stuck', 'ok', 'okay', 'idk',
  'btw', 'tbh', 'fomo', 'gym', 'yoga', 'cycling', 'swimming', 'soccer', 'basketball', 'tennis',
  'movie', 'movies', 'film', 'films', 'series', 'thriller', 'comedy', 'novel', 'author', 'director',
  'actor', 'oscar', 'oscars', 'concert', 'band', 'singer', 'rap', 'jazz', 'classical', 'pop', 'rock',
  'timetable', 'revision', 'revise', 'semester', 'assignment', 'assignments', 'grades', 'marks',
  'scholarship', 'rent', 'budget', 'savings', 'invest', 'investment', 'pollution', 'plastic',
  'recycle', 'recycling', 'volunteer', 'commute', 'traffic', 'monsoon', 'summer', 'winter', 'rain',
  'app', 'apps', 'online', 'offline', 'notification', 'notifications', 'scroll', 'scrolling',
  'automation', 'robot', 'robots', 'digital', 'screen', 'screens', 'smartphone', 'smartphones',
];

for (const extra of SPOKEN_CHAT_EXTRA_WORDS) {
  CORE_LEXICON.add(extra);
}

for (const [uk, us] of Object.entries(UK_TO_US_SPELLING)) {
  CORE_LEXICON.add(uk.toLowerCase());
  CORE_LEXICON.add(us.toLowerCase());
}

const VALID_SHORT = new Set([
  'a', 'i', 'am', 'an', 'as', 'at', 'be', 'by', 'do', 'go', 'he', 'if', 'in', 'is', 'it',
  'me', 'my', 'no', 'of', 'oh', 'ok', 'on', 'or', 'so', 'to', 'up', 'us', 'we',
  'mr', 'ms', 'dr', 'vs', 'tv', 'pc', 'uk', 'ai', 'pm', 'id', 'eg', 'ie', 'st', 'rd', 'nd', 'th',
]);

const PREFIXES = ['un', 're', 'dis', 'mis', 'pre', 'non', 'over', 'under', 'sub', 'inter', 'anti', 'auto', 'multi', 'semi', 'in', 'im', 'ir', 'il'];
const SUFFIXES = [
  'ization', 'isation', 'ational', 'fulness', 'ousness', 'iveness', 'ability', 'ibility',
  'ations', 'aments', 'ements', 'ments', 'nesses', 'ities', 'ingly', 'fully', 'lessly',
  'ation', 'ition', 'sion', 'tion', 'ment', 'ness', 'able', 'ible', 'less', 'ious', 'eous',
  'ally', 'ings', 'ers', 'est', 'ies', 'ied', 'ing', 'ion', 'ity', 'ive', 'ous', 'ize', 'ise',
  'ful', 'ial', 'ant', 'ent', 'ary', 'ory', 'ist', 'ism', 'ed', 'er', 'es', 'ly', 'al', 'ic', 'en', 's',
];

// Bucket lexicon by first letter for fast fuzzy spell lookup.
const LEXICON_BY_FIRST = new Map<string, string[]>();
for (const word of CORE_LEXICON) {
  if (word.length < 3) continue;
  const key = word[0];
  let bucket = LEXICON_BY_FIRST.get(key);
  if (!bucket) {
    bucket = [];
    LEXICON_BY_FIRST.set(key, bucket);
  }
  bucket.push(word);
}

const COMMON_TYPOS: Record<string, string> = {
  teh: 'the',
  hte: 'the',
  adn: 'and',
  breif: 'brief',
  moentum: 'momentum',
  mommentum: 'momentum',
  uusing: 'using',
  recieve: 'receive',
  recieved: 'received',
  beleive: 'believe',
  beleived: 'believed',
  seperate: 'separate',
  seperately: 'separately',
  definately: 'definitely',
  definatly: 'definitely',
  occured: 'occurred',
  occuring: 'occurring',
  untill: 'until',
  wich: 'which',
  thier: 'their',
  becuase: 'because',
  beacuse: 'because',
  becasue: 'because',
  alot: 'a lot',
  enviroment: 'environment',
  enviromental: 'environmental',
  goverment: 'government',
  accomodate: 'accommodate',
  neccessary: 'necessary',
  necesary: 'necessary',
  tommorow: 'tomorrow',
  tomorow: 'tomorrow',
  writting: 'writing',
  acheive: 'achieve',
  acheivement: 'achievement',
  succesful: 'successful',
  sucessful: 'successful',
  begining: 'beginning',
  knowlege: 'knowledge',
  strenght: 'strength',
  studing: 'studying',
  imporant: 'important',
  responsiblity: 'responsibility',
  experiance: 'experience',
  grammer: 'grammar',
  langauge: 'language',
  diffrent: 'different',
  freind: 'friend',
  freinds: 'friends',
  concetration: 'concentration',
  concentraion: 'concentration',
  notifcation: 'notification',
  notifcations: 'notifications',
  distracton: 'distraction',
  informaiton: 'information',
  informaton: 'information',
  studnet: 'student',
  studnets: 'students',
  learniing: 'learning',
  prodcutivity: 'productivity',
  productivty: 'productivity',
  shcedule: 'schedule',
  schdule: 'schedule',
  structred: 'structured',
  devcies: 'devices',
  remeber: 'remember',
  throught: 'through',
  sentance: 'sentence',
  essasy: 'essay',
  pargraph: 'paragraph',
  appliaction: 'application',
  repotr: 'report',
  emial: 'email',
  artilce: 'article',
  practisee: 'practise',
  immediatly: 'immediately',
  completly: 'completely',
  effecive: 'effective',
  effectivly: 'effectively',
};

const PAST_TO_PRESENT_3S: Record<string, string> = {
  allowed: 'allows',
  helped: 'helps',
  showed: 'shows',
  made: 'makes',
  took: 'takes',
  created: 'creates',
  improved: 'improves',
  reduced: 'reduces',
  increased: 'increases',
  gave: 'gives',
  kept: 'keeps',
  built: 'builds',
  prevented: 'prevents',
  encouraged: 'encourages',
  required: 'requires',
  provided: 'provides',
  supported: 'supports',
  caused: 'causes',
  forced: 'forces',
  learned: 'learns',
  studied: 'studies',
  used: 'uses',
  stayed: 'stays',
  started: 'starts',
  stopped: 'stops',
  worked: 'works',
  became: 'becomes',
  needed: 'needs',
  wanted: 'wants',
  moved: 'moves',
  changed: 'changes',
  remembered: 'remembers',
  forgot: 'forgets',
  achieved: 'achieves',
  developed: 'develops',
  maintained: 'maintains',
  protected: 'protects',
  strengthened: 'strengthens',
  enabled: 'enables',
  boosted: 'boosts',
  offered: 'offers',
  delivered: 'delivers',
  produced: 'produces',
  saved: 'saves',
  gained: 'gains',
};

const ADJ_TO_ADV_PAIRS: Record<string, string> = {
  intentional: 'intentionally',
  quick: 'quickly',
  slow: 'slowly',
  careful: 'carefully',
  clear: 'clearly',
  quiet: 'quietly',
  proper: 'properly',
  correct: 'correctly',
  effective: 'effectively',
  efficient: 'efficiently',
  frequent: 'frequently',
  regular: 'regularly',
  immediate: 'immediately',
  constant: 'constantly',
  calm: 'calmly',
  polite: 'politely',
  honest: 'honestly',
  safe: 'safely',
  easy: 'easily',
  heavy: 'heavily',
  happy: 'happily',
  serious: 'seriously',
  sudden: 'suddenly',
  recent: 'recently',
  direct: 'directly',
  natural: 'naturally',
  patient: 'patiently',
  smooth: 'smoothly',
  strong: 'strongly',
  bad: 'badly',
  successful: 'successfully',
  confident: 'confidently',
  consistent: 'consistently',
  accurate: 'accurately',
  active: 'actively',
  deliberate: 'deliberately',
  purposeful: 'purposefully',
  independent: 'independently',
  responsible: 'responsibly',
  complete: 'completely',
  total: 'totally',
  extreme: 'extremely',
  significant: 'significantly',
  particular: 'particularly',
  specific: 'specifically',
  basic: 'basically',
  gradual: 'gradually',
  silent: 'silently',
  steady: 'steadily',
  fluent: 'fluently',
};

const LINKING_VERBS = new Set([
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am',
  'seem', 'seems', 'seemed', 'appear', 'appears', 'appeared',
  'feel', 'feels', 'felt', 'become', 'becomes', 'became',
  'remain', 'remains', 'remained', 'stay', 'stays', 'stayed',
  'look', 'looks', 'looked', 'sound', 'sounds', 'sounded',
  'make', 'makes', 'made', 'keep', 'keeps', 'kept',
  'find', 'finds', 'found', 'consider', 'considers', 'considered',
  'prove', 'proves', 'proved', 'grow', 'grows', 'grew',
]);

const PRESENT_INDICATORS_RE = /\b(disrupt|disrupts|forces|force|makes|make|helps|help|builds|build|improves|improve|reduces|reduce|increases|increase|creates|create|allows|allow|supports|support|prevents|prevent|enables|enable|encourages|encourage|requires|require|provides|provide|stays|stay|keeps|keep|learns|learn|studies|study|uses|use|is|are|can|should|may|must)\b/gi;
const PAST_TIME_MARKER_RE = /\b(yesterday|last\s+(?:week|month|year|night|monday|tuesday|wednesday|thursday|friday|saturday|sunday|semester|term)|ago|previously|earlier|in\s+(?:19|20)\d{2}|once\s+upon|used\s+to|historically)\b/i;

const FORMAL_SECTIONS = new Set(['Essay Writing', 'Report Writing', 'Application Writing']);

function sanitize(raw: string): string {
  return raw.replace(/\u2014/g, '-').replace(/\s+/g, ' ').trim();
}

function matchesWithAffixes(cand: string): boolean {
  if (CORE_LEXICON.has(cand)) return true;
  for (const suf of SUFFIXES) {
    if (cand.length > suf.length + 2 && cand.endsWith(suf)) {
      const stem = cand.slice(0, -suf.length);
      if (CORE_LEXICON.has(stem)) return true;
      if (CORE_LEXICON.has(`${stem}e`)) return true;
      if ((suf === 'ies' || suf === 'ied' || suf === 'ier' || suf === 'iest') && CORE_LEXICON.has(`${stem}y`)) {
        return true;
      }
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
        if (CORE_LEXICON.has(stem.slice(0, -1))) return true;
      }
      if (stem.endsWith('i') && CORE_LEXICON.has(`${stem.slice(0, -1)}y`)) return true;
      if ((suf === 'ation' || suf === 'ations') && CORE_LEXICON.has(`${stem}ate`)) return true;
      if (suf === 's' || suf === 'es' || suf === 'ed' || suf === 'ing' || suf === 'ly') {
        for (const innerSuf of SUFFIXES) {
          if (stem.length > innerSuf.length + 2 && stem.endsWith(innerSuf)) {
            const innerStem = stem.slice(0, -innerSuf.length);
            if (CORE_LEXICON.has(innerStem) || CORE_LEXICON.has(`${innerStem}e`)) {
              return true;
            }
          }
        }
      }
    }
  }
  return false;
}

export function isKnownSpellWord(rawLower: string): boolean {
  const clean = rawLower.replace(/['’]/g, '');
  if (!clean) return true;
  if (clean.length <= 2) return VALID_SHORT.has(clean);
  if (CORE_LEXICON.has(clean)) return true;
  const canonical = toCanonicalEnglishToken(clean);
  if (CORE_LEXICON.has(canonical)) return true;
  if (matchesWithAffixes(clean)) return true;
  for (const pre of PREFIXES) {
    if (clean.length > pre.length + 2 && clean.startsWith(pre)) {
      if (matchesWithAffixes(clean.slice(pre.length))) return true;
    }
  }
  return false;
}

function damerauLevenshtein(a: string, b: string, maxDist = 2): number {
  const al = a.length;
  const bl = b.length;
  if (Math.abs(al - bl) > maxDist) return maxDist + 1;
  const dp: number[][] = Array.from({ length: al + 1 }, () => new Array<number>(bl + 1).fill(0));
  for (let i = 0; i <= al; i += 1) dp[i][0] = i;
  for (let j = 0; j <= bl; j += 1) dp[0][j] = j;
  for (let i = 1; i <= al; i += 1) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= bl; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[al][bl];
}

function suggestSpellingCorrection(wordLower: string): { suggestion: string; reason: string } | null {
  if (wordLower in COMMON_TYPOS) {
    const fix = COMMON_TYPOS[wordLower];
    if (wordLower.length >= 2 && wordLower[0] === wordLower[1] && wordLower.slice(1) === fix) {
      return {
        suggestion: fix,
        reason: `Spelling error: remove the extra doubled "${wordLower[0]}" at the start of "${wordLower}".`,
      };
    }
    if (hasAdjacentTransposition(wordLower, fix)) {
      return {
        suggestion: fix,
        reason: `Spelling error: two letters are swapped in "${wordLower}" (correct spelling is "${fix}").`,
      };
    }
    return {
      suggestion: fix,
      reason: `Spelling error: "${wordLower}" is misspelled. Write "${fix}" instead.`,
    };
  }

  // Doubled initial letter check (e.g., "tthis", "ffocus", "sschool")
  if (wordLower.length >= 4 && wordLower[0] === wordLower[1]) {
    const trimmed = wordLower.slice(1);
    if (isKnownSpellWord(trimmed)) {
      return {
        suggestion: trimmed,
        reason: `Spelling error: remove the extra doubled "${wordLower[0]}" at the start of "${wordLower}".`,
      };
    }
  }

  if (wordLower.length < 4) return null;

  // Check distance-1 candidates within same first letter bucket (or adjacent bucket if first 2 letters transposed)
  const first = wordLower[0];
  const pools: string[][] = [LEXICON_BY_FIRST.get(first) ?? []];
  if (wordLower.length >= 4 && wordLower[1] !== first) {
    pools.push(LEXICON_BY_FIRST.get(wordLower[1]) ?? []);
  }

  let bestWord = '';
  let bestDist = 3;
  let bestScore = -999;

  for (const pool of pools) {
    for (const cand of pool) {
      if (Math.abs(cand.length - wordLower.length) > 1) continue;
      const dist = damerauLevenshtein(wordLower, cand, 1);
      if (dist > 1) continue;
      const score =
        (cand[0] === wordLower[0] ? 10 : 0) +
        (cand[cand.length - 1] === wordLower[wordLower.length - 1] ? 4 : 0) -
        dist * 5 -
        Math.abs(cand.length - wordLower.length);
      if (dist < bestDist || (dist === bestDist && score > bestScore)) {
        bestDist = dist;
        bestScore = score;
        bestWord = cand;
      }
    }
  }

  if (!bestWord || bestDist > 1) return null;
  if (hasAdjacentTransposition(wordLower, bestWord)) {
    return {
      suggestion: bestWord,
      reason: `Spelling error: two adjacent letters are swapped in "${wordLower}". Correct spelling is "${bestWord}".`,
    };
  }
  if (bestWord.length > wordLower.length) {
    return {
      suggestion: bestWord,
      reason: `Spelling error: a letter is missing in "${wordLower}". Correct spelling is "${bestWord}".`,
    };
  }
  if (bestWord.length < wordLower.length) {
    return {
      suggestion: bestWord,
      reason: `Spelling error: there is an extra letter in "${wordLower}". Correct spelling is "${bestWord}".`,
    };
  }
  return {
    suggestion: bestWord,
    reason: `Spelling error: "${wordLower}" is misspelled. Did you mean "${bestWord}"?`,
  };
}

function hasAdjacentTransposition(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = -1;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      if (diff === -1) diff = i;
      else return diff === i - 1 && a[diff] === b[i] && a[i] === b[diff] && a.slice(i + 1) === b.slice(i + 1);
    }
  }
  return false;
}

export function extractContainingSentence(text: string, offset: number, length: number): string {
  let start = offset;
  while (start > 0 && !/[.!?\n]/.test(text[start - 1])) start -= 1;
  let end = offset + Math.max(1, length);
  while (end < text.length && !/[.!?\n]/.test(text[end])) end += 1;
  if (end < text.length && /[.!?]/.test(text[end])) end += 1;
  return sanitize(text.slice(start, end)).slice(0, 260);
}

function preservesCase(original: string, replacement: string): string {
  if (!original || !replacement) return replacement;
  if (original === original.toUpperCase() && original.length > 1) return replacement.toUpperCase();
  if (original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function overlapsExisting(
  offset: number,
  length: number,
  existing: readonly WritingAiCorrection[],
): boolean {
  const end = offset + length;
  return existing.some((item) => {
    if (item.offset === undefined || item.length === undefined) return false;
    return offset < item.offset + item.length && end > item.offset;
  });
}

export function detectDetailedWritingIssues(
  text: string,
  section?: string,
  options?: { mode?: 'writing' | 'chat' },
): WritingAiCorrection[] {
  const isChatMode = options?.mode === 'chat';
  const corrections: WritingAiCorrection[] = [];
  const seenKey = new Set<string>();
  const push = (opts: {
    original: string;
    suggestion: string;
    reason: string;
    category: WritingErrorCategory;
    offset: number;
    length: number;
  }) => {
    const cleanOrig = sanitize(opts.original);
    const cleanSugg = sanitize(opts.suggestion);
    if (!cleanOrig || !cleanSugg || cleanOrig === cleanSugg) return;
    if (overlapsExisting(opts.offset, opts.length, corrections)) return;
    const key = `${opts.offset}:${cleanOrig.toLowerCase()}->${cleanSugg.toLowerCase()}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    corrections.push({
      original: cleanOrig,
      suggestion: cleanSugg,
      reason: sanitize(opts.reason),
      category: opts.category,
      offset: opts.offset,
      length: opts.length,
      sentence: extractContainingSentence(text, opts.offset, opts.length),
    });
  };

  if (!text.trim()) return corrections;

  // 1. High-precision multi-word grammar & confused-word rules first (so offsets claim priority)
  const patternRules: Array<{
    re: RegExp;
    category: WritingErrorCategory;
    build: (m: RegExpExecArray) => { suggestion: string; reason: string } | null;
  }> = [
    {
      re: /\b([A-Za-z]+)\s+\1\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: m[1],
        reason: `Repeated word: "${m[0]}" repeats "${m[1]}" twice in a row. Keep it once.`,
      }),
    },
    {
      re: /\b(they|we|you)\s+(is|was|has|goes|does)\b/gi,
      category: 'Grammar',
      build: (m) => {
        const before = text.slice(0, m.index);
        if (m.index > 0 && !/(?:^|[.!?,\n;:]|\b(?:and|but|so|or|because|if|when|while|though|although|that|since|whether))\s+$/i.test(before)) {
          return null;
        }
        const swap: Record<string, string> = { is: 'are', was: 'were', has: 'have', goes: 'go', does: 'do' };
        const fix = swap[m[2].toLowerCase()];
        if (!fix) return null;
        return {
          suggestion: `${m[1]} ${fix}`,
          reason: `Subject-verb agreement: plural subject "${m[1]}" pairs with "${fix}", not "${m[2]}".`,
        };
      },
    },
    {
      re: /\b(he|she|it)\s+(are|have|don['’]?t|do\s+not)\b/gi,
      category: 'Grammar',
      build: (m) => {
        const before = text.slice(Math.max(0, m.index - 22), m.index).toLowerCase();
        if (/\b(?:does|doesn['’]?t|did|didn['’]?t|do|can|could|will|would|shall|should|may|might|must|let|lets|letting|make|makes|making|made|help|helps|helped|saw|see|watch|watched|hear|heard|feel|felt)\s+$/.test(before)) {
          return null;
        }
        const lower = m[2].toLowerCase();
        const fix =
          lower === 'are' ? 'is' : lower === 'have' ? 'has' : lower.includes('not') ? 'does not' : "doesn't";
        return {
          suggestion: `${m[1]} ${fix}`,
          reason: `Subject-verb agreement: singular subject "${m[1]}" pairs with "${fix}", not "${m[2]}".`,
        };
      },
    },
    {
      re: /(?:^|[\s,.!?])(I)\s+(is|are|has|goes)\b/g,
      category: 'Grammar',
      build: (m) => {
        const swap: Record<string, string> = { is: 'am', are: 'am', has: 'have', goes: 'go' };
        return {
          suggestion: `I ${swap[m[2].toLowerCase()]}`,
          reason: `Subject-verb agreement: use "I ${swap[m[2].toLowerCase()]}" instead of "I ${m[2]}".`,
        };
      },
    },
    {
      re: /\b(a)\s+(apple|orange|umbrella|elephant|idea|essay|exam|article|important|hour|honest|animal|opinion|example|issue|effort|office|email|error|ocean|opportunity|exercise|improvement|adult|interval|alert)\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: `${m[1][0] === 'A' ? 'An' : 'an'} ${m[2]}`,
        reason: `Article error: use "an" before "${m[2]}" because it begins with a vowel sound.`,
      }),
    },
    {
      re: /\b(an)\s+(book|student|teacher|phone|habit|focus|school|device|table|garden|system|university|user|uniform|unique|useful|unit|one|brief)\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: `${m[1][0] === 'A' ? 'A' : 'a'} ${m[2]}`,
        reason: `Article error: use "a" before "${m[2]}" because it begins with a consonant sound.`,
      }),
    },
    {
      re: /\bmore\s+(better|worse|faster|slower|easier|harder|bigger|smaller)\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: m[1],
        reason: `Double comparative: "${m[1]}" already compares two things, so drop "more".`,
      }),
    },
    {
      re: /\b(does|did)\s+not\s+(goes|went|makes|made|takes|took|comes|came|has|had|writes|wrote)\b/gi,
      category: 'Grammar',
      build: (m) => {
        const base: Record<string, string> = {
          goes: 'go', went: 'go', makes: 'make', made: 'make', takes: 'take', took: 'take',
          comes: 'come', came: 'come', has: 'have', had: 'have', writes: 'write', wrote: 'write',
        };
        return {
          suggestion: `${m[1]} not ${base[m[2].toLowerCase()]}`,
          reason: `Verb form error: after "${m[1]} not", always use the base verb "${base[m[2].toLowerCase()]}".`,
        };
      },
    },
    {
      re: /\b(should|could|would|must)\s+(is|are|was|were|goes|went|has|had)\b/gi,
      category: 'Grammar',
      build: (m) => {
        const base: Record<string, string> = {
          is: 'be', are: 'be', was: 'be', were: 'be', goes: 'go', went: 'go', has: 'have', had: 'have',
        };
        return {
          suggestion: `${m[1]} ${base[m[2].toLowerCase()]}`,
          reason: `Modal verb error: use the base verb "${base[m[2].toLowerCase()]}" after "${m[1]}".`,
        };
      },
    },
    {
      re: /\b(should|could|would|must)\s+of\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: `${m[1]} have`,
        reason: `Word choice error: write "${m[1]} have" (not "${m[1]} of").`,
      }),
    },
    {
      re: /\b(better|worse|more|less|harder|easier|faster|slower|stronger|higher|lower)\s+then\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: `${m[1]} than`,
        reason: `Confused words: use "than" for comparisons, not "then" (which refers to time).`,
      }),
    },
    {
      re: /\b(their)\s+(is|are|was|were)\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: `${m[1][0] === 'T' ? 'There' : 'there'} ${m[2]}`,
        reason: `Confused words: use "there ${m[2]}" to state existence, not possessive "their".`,
      }),
    },
    {
      re: /\b(it's)\s+(own|main|key|primary|role|purpose|value|effect|impact)\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: `${m[1][0] === 'I' ? 'Its' : 'its'} ${m[2]}`,
        reason: `Possessive pronoun error: use "its" (without apostrophe) for ownership; "it's" means "it is".`,
      }),
    },
  ];

  for (const rule of patternRules) {
    let m: RegExpExecArray | null;
    rule.re.lastIndex = 0;
    while ((m = rule.re.exec(text)) !== null) {
      let matchOffset = m.index;
      let matchText = m[0];
      // Trim leading separator captured by lookbehind-free patterns like (?:^|[\s,.!?])(I)
      if (/^[\s,.!?]/.test(matchText)) {
        matchOffset += 1;
        matchText = matchText.slice(1);
      }
      const built = rule.build(m);
      if (!built) continue;
      push({
        original: matchText,
        suggestion: built.suggestion,
        reason: built.reason,
        category: rule.category,
        offset: matchOffset,
        length: matchText.length,
      });
    }
  }

  // 2. Standalone lowercase pronoun "i" / "i'm" / "i've" / "i'll" / "i'd" (skip in casual chat mode)
  if (!isChatMode) {
    const iRe = /(?:^|[\s("'])(i(?:'m|'ve|'ll|'d)?)(?=$|[\s.,!?;:"')])/g;
    let im: RegExpExecArray | null;
    while ((im = iRe.exec(text)) !== null) {
      const leadOffset = im[0].length - im[1].length;
      const offset = im.index + leadOffset;
      push({
        original: im[1],
        suggestion: `I${im[1].slice(1)}`,
        reason: 'Capitalization error: always capitalize the pronoun "I".',
        category: 'Capitalization',
        offset,
        length: im[1].length,
      });
    }
  }

  // 3. Dictionary-backed Spelling check (catches breif -> brief, moentum -> momentum, uusing -> using, etc.)
  const wordRe = /\b[A-Za-z][A-Za-z'’]*\b/g;
  let wm: RegExpExecArray | null;
  while ((wm = wordRe.exec(text)) !== null) {
    const raw = wm[0];
    const offset = wm.index;
    const lower = raw.toLowerCase();
    // Skip contractions, acronyms (all caps), and pure 1-2 char tokens already handled
    if (raw.includes("'") || raw.includes('’')) continue;
    if (raw.length <= 2) continue;
    if (raw === raw.toUpperCase() && raw.length <= 5) continue;

    // Skip mid-sentence capitalized proper nouns unless explicitly listed in COMMON_TYPOS
    const prevChar = offset > 0 ? text[offset - 1] : '';
    const isSentenceStart = offset === 0 || /[.!?\n]/.test(text.slice(Math.max(0, offset - 3), offset));
    const isProperCandidate =
      !isSentenceStart && raw[0] === raw[0].toUpperCase() && raw[0] !== raw[0].toLowerCase() && !(lower in COMMON_TYPOS);
    if (isProperCandidate && prevChar === ' ') continue;

    if (isKnownSpellWord(lower)) continue;

    const spell = suggestSpellingCorrection(lower);
    if (spell) {
      push({
        original: raw,
        suggestion: preservesCase(raw, spell.suggestion),
        reason: spell.reason,
        category: 'Spelling',
        offset,
        length: raw.length,
      });
    }
  }

  // 4. Paragraph-level Tense Consistency check (essay/writing mode only; speech mixes tenses naturally)
  const presentHits = (text.match(PRESENT_INDICATORS_RE) ?? []).length;
  const pastVerbRe = new RegExp(`\\b(${Object.keys(PAST_TO_PRESENT_3S).join('|')})\\b`, 'gi');
  if (!isChatMode && presentHits >= 3 && !PAST_TIME_MARKER_RE.test(text)) {
    const sentenceMatches = [...text.matchAll(/[^.!?\n]+[.!?]?/g)];
    for (const sMatch of sentenceMatches) {
      const sText = sMatch[0];
      const sStart = sMatch.index ?? 0;
      if (PAST_TIME_MARKER_RE.test(sText)) continue;
      pastVerbRe.lastIndex = 0;
      let pm: RegExpExecArray | null;
      while ((pm = pastVerbRe.exec(sText)) !== null) {
        const verb = pm[0];
        const verbLower = verb.toLowerCase();
        const absOffset = sStart + pm.index;
        const before = text.slice(Math.max(0, absOffset - 22), absOffset).toLowerCase();
        const after = text.slice(absOffset + verb.length, absOffset + verb.length + 12).toLowerCase();
        // Skip passive/perfect participles ("is allowed", "has allowed", "was forced", "are structured")
        if (/\b(?:is|are|was|were|be|been|being|has|have|had|get|gets|got|remain|remains|seem|seems)\s+(?:often\s+|easily\s+|usually\s+|always\s+|also\s+)?$/.test(before)) {
          continue;
        }
        // Skip past-participle adjectives immediately before a noun phrase ("reduced cost", "scheduled breaks", "used devices")
        if (verbLower === 'used' && /\s+to\b/.test(after)) continue;
        if (/\b(?:a|an|the|their|our|your|his|her|short|new|more|many|some|most|two|three|well)\s+$/.test(before)) {
          continue;
        }
        // Skip if sentence has a clear past auxiliary earlier ("did", "had", "was", "were")
        if (/\b(?:did|was|were|had)\b/i.test(sText.slice(0, pm.index))) continue;

        const presentForm = PAST_TO_PRESENT_3S[verbLower];
        if (!presentForm) continue;
        push({
          original: verb,
          suggestion: preservesCase(verb, presentForm),
          reason: `Tense shift error: this paragraph stays in the present tense, so "${verb}" (past tense) breaks consistency. Use "${presentForm}" to match the rest of your response.`,
          category: 'Tense',
          offset: absOffset,
          length: verb.length,
        });
      }
    }
  }

  // 5. Adjective-in-Adverb-Slot / Word-Form check (writing mode only; avoids false flags on spoken contractions/idioms)
  const adjList = Object.keys(ADJ_TO_ADV_PAIRS).join('|');
  const advSlotRe = new RegExp(
    `\\b(${adjList})\\b(?=\\s*(?:[,.;:!?]|without\\b|while\\b|when\\b|before\\b|after\\b|because\\b|since\\b|although\\b|though\\b|during\\b|by\\b|into\\b|across\\b|toward\\b|towards\\b|rather\\b|instead\\b|$))`,
    'gi',
  );
  let am: RegExpExecArray | null;
  while (!isChatMode && (am = advSlotRe.exec(text)) !== null) {
    const word = am[0];
    const lower = word.toLowerCase();
    const offset = am.index;
    const beforeSlice = text.slice(Math.max(0, offset - 36), offset).toLowerCase().trimEnd();
    const prevWords = beforeSlice.split(/\s+/).filter(Boolean);
    const prev1 = prevWords[prevWords.length - 1] ?? '';
    const prev2 = prevWords[prevWords.length - 2] ?? '';
    const prev3 = prevWords[prevWords.length - 3] ?? '';
    // Do NOT flag predicate adjectives after linking/causative verbs ("is intentional", "stay focused", "makes learning effective")
    if (
      LINKING_VERBS.has(prev1) ||
      LINKING_VERBS.has(prev2) ||
      LINKING_VERBS.has(prev3) ||
      /^(?:very|more|most|quite|really|so|too|rather|extremely|fairly|relatively|somewhat|not|less|least)$/.test(prev1) &&
        (LINKING_VERBS.has(prev2) || LINKING_VERBS.has(prev3))
    ) {
      continue;
    }
    // Skip determiners ("something intentional", "nothing wrong", "anything new") or "and <adj>" lists
    if (/^(?:something|nothing|anything|everything|and|or|to|be|become|been|as)$/.test(prev1)) {
      continue;
    }
    // Require a clear action/object lead-in rather than sentence start
    if (prevWords.length < 2) continue;

    const adv = ADJ_TO_ADV_PAIRS[lower];
    if (!adv) continue;
    push({
      original: word,
      suggestion: preservesCase(word, adv),
      reason: `Word form error: "${word}" is an adjective, but here it describes how an action is performed. Use the adverb "${adv}".`,
      category: 'Word Form',
      offset,
      length: word.length,
    });
  }

  // 6. Capitalization & punctuation basics
  const firstLetter = text.search(/[a-zA-Z]/);
  if (firstLetter >= 0 && text[firstLetter] === text[firstLetter].toLowerCase()) {
    push({
      original: text.slice(firstLetter, Math.min(text.length, firstLetter + 16)),
      suggestion: text[firstLetter].toUpperCase() + text.slice(firstLetter + 1, Math.min(text.length, firstLetter + 16)),
      reason: 'Capitalization error: begin your opening sentence with a capital letter.',
      category: 'Capitalization',
      offset: firstLetter,
      length: Math.min(text.length - firstLetter, 16),
    });
  }

  const trimmedEnd = text.trimEnd();
  const wordTotal = trimmedEnd.split(/\s+/).filter(Boolean).length;
  if (wordTotal >= 4 && !/[.!?]["'”’)]*$/.test(trimmedEnd)) {
    let tailStart = trimmedEnd.length - Math.min(14, trimmedEnd.length);
    while (tailStart < trimmedEnd.length && /\s/.test(trimmedEnd[tailStart])) {
      tailStart += 1;
    }
    const tailLen = trimmedEnd.length - tailStart;
    const tail = trimmedEnd.slice(tailStart);
    push({
      original: tail,
      suggestion: `${tail}.`,
      reason: 'Punctuation error: end your final sentence with a period, question mark, or exclamation mark.',
      category: 'Punctuation',
      offset: tailStart,
      length: tailLen,
    });
  }

  // Missing space after comma or period ("hello,world")
  const noSpacePunct = /([,;:])([A-Za-z])/g;
  let pm2: RegExpExecArray | null;
  while ((pm2 = noSpacePunct.exec(text)) !== null) {
    push({
      original: pm2[0],
      suggestion: `${pm2[1]} ${pm2[2]}`,
      reason: `Punctuation spacing: add a single space after "${pm2[1]}".`,
      category: 'Punctuation',
      offset: pm2.index,
      length: pm2[0].length,
    });
  }

  // 7. Formal tone contractions for formal writing sections
  if (section && FORMAL_SECTIONS.has(section)) {
    const contractionMap: Record<string, string> = {
      "don't": 'do not',
      "doesn't": 'does not',
      "didn't": 'did not',
      "can't": 'cannot',
      "won't": 'will not',
      "isn't": 'is not',
      "aren't": 'are not',
      "wasn't": 'was not',
      "weren't": 'were not',
      "it's": 'it is',
      "that's": 'that is',
      "there's": 'there is',
      "i'm": 'I am',
      "you're": 'you are',
      "they're": 'they are',
      "we're": 'we are',
    };
    const cRe = /\b(don't|doesn't|didn't|can't|won't|isn't|aren't|wasn't|weren't|it's|that's|there's|i'm|you're|they're|we're)\b/gi;
    let cm: RegExpExecArray | null;
    while ((cm = cRe.exec(text)) !== null) {
      const expanded = contractionMap[cm[1].toLowerCase()];
      if (expanded) {
        push({
          original: cm[1],
          suggestion: expanded,
          reason: `Style note: avoid informal contraction "${cm[1]}" in ${section}; write "${expanded}".`,
          category: 'Style',
          offset: cm.index,
          length: cm[1].length,
        });
      }
    }
  }

  // Sort strictly by where each mistake appears in the student's response
  return corrections.sort((a, b) => (a.offset ?? 0) - (b.offset ?? 0));
}
