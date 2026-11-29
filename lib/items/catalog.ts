import type {
  CatalogItem,
  CompletionContent,
  NamingContent,
  PerLang,
  RepetitionContent,
  WarmupContent,
} from "@/lib/types";

/**
 * Seed catalog. Translations were supplied in the spec and are still marked
 * needsNativeReview until a native speaker signs off. Where a word was not
 * known with confidence, that language is left out on purpose.
 */

/** First syllable cue, e.g. "kaavali" -> "kaa…", "chappal" -> "cha…". */
export function firstSyllable(word: string): string {
  const w = word.toLowerCase();
  const m = w.match(/^([^aeiou]*)([aeiou]+)/);
  return (m ? m[0] : w.slice(0, 2)) + "…";
}

type NamingRow = {
  id: string;
  emoji: string;
  category: string;
  difficulty: number;
  en: string;
  enPrompt: string;
  hiPrompt: string;
  enCue: string;
  hiCue: string;
  accepted: PerLang<string[]>;
  related: string[];
};

function naming(r: NamingRow): CatalogItem {
  const modelAnswer: PerLang<string> = {};
  const phonemicCue: PerLang<string> = {};
  for (const [lang, list] of Object.entries(r.accepted) as [keyof PerLang<string>, string[]][]) {
    const first = list[0];
    modelAnswer[lang] = first;
    phonemicCue[lang] = firstSyllable(first);
  }
  const content: NamingContent = {
    prompt: {
      en: `What is this? ${r.enPrompt}`,
      hi: `Yeh kya hai? ${r.hiPrompt}`,
      kn: "Idu yenu?",
      mr: "He kaay aahe?",
    },
    semanticCue: { en: r.enCue, hi: r.hiCue },
    phonemicCue,
    modelAnswer,
    accepted: r.accepted,
    related: r.related,
  };
  return {
    id: r.id,
    type: "naming",
    category: r.category,
    difficulty: r.difficulty,
    englishName: r.en,
    imageEmoji: r.emoji,
    content,
    needsNativeReview: true,
  };
}

const NAMING_ROWS: NamingRow[] = [
  {
    id: "tawa", emoji: "🍳", category: "kitchen", difficulty: 2, en: "tawa",
    enPrompt: "We make rotis on it.", hiPrompt: "Is par roti banate hain.",
    enCue: "It is flat and hot, in the kitchen.", hiCue: "Yeh chapta aur garam hota hai, rasoi mein.",
    accepted: { hi: ["tawa", "tava", "तवा"], kn: ["kaavali", "kavali", "ಕಾವಲಿ"], mr: ["tava", "तवा"], en: ["tawa", "pan", "griddle"] },
    related: ["roti", "chapati", "kadai", "stove", "chulha"],
  },
  {
    id: "comb", emoji: "🪮", category: "personal", difficulty: 2, en: "comb",
    enPrompt: "We use it on our hair.", hiPrompt: "Isse baal sanvaarte hain.",
    enCue: "It has many thin teeth.", hiCue: "Ismein bahut saare patle daant hote hain.",
    accepted: { hi: ["kangha", "कंघा"], kn: ["baachanige", "ಬಾಚಣಿಗೆ"], mr: ["kangva", "कंगवा"], en: ["comb"] },
    related: ["hair", "baal", "brush", "kudalu"],
  },
  {
    id: "slipper", emoji: "🩴", category: "personal", difficulty: 1, en: "slipper",
    enPrompt: "We wear it on our feet.", hiPrompt: "Ise pairon mein pehente hain.",
    enCue: "We leave it at the door.", hiCue: "Ise darwaze par utaarte hain.",
    accepted: { hi: ["chappal", "चप्पल"], kn: ["chappali", "ಚಪ್ಪಲಿ"], mr: ["chappal", "चप्पल"], en: ["slipper", "chappal"] },
    related: ["shoe", "joota", "sandal"],
  },
  {
    id: "water", emoji: "💧", category: "food", difficulty: 1, en: "water",
    enPrompt: "We drink it when we are thirsty.", hiPrompt: "Ise pyaas lagne par peete hain.",
    enCue: "It comes from the tap.", hiCue: "Yeh nal se aata hai.",
    accepted: { hi: ["paani", "पानी"], kn: ["neeru", "ನೀರು"], mr: ["paani", "पाणी"], en: ["water"] },
    related: ["glass", "bottle", "nal", "tap"],
  },
  {
    id: "key", emoji: "🔑", category: "home", difficulty: 1, en: "key",
    enPrompt: "We open a lock with it.", hiPrompt: "Isse taala kholte hain.",
    enCue: "It is small and made of metal.", hiCue: "Yeh chhoti hoti hai, dhaatu ki.",
    accepted: { hi: ["chaabi", "चाबी"], kn: ["keeli", "ಕೀಲಿ"], mr: ["chaavi", "चावी"], en: ["key"] },
    related: ["lock", "taala", "door"],
  },
  {
    id: "spoon", emoji: "🥄", category: "kitchen", difficulty: 1, en: "spoon",
    enPrompt: "We eat with it.", hiPrompt: "Isse khaana khaate hain.",
    enCue: "We stir tea with it.", hiCue: "Isse chai hilaate hain.",
    accepted: { hi: ["chammach", "चम्मच"], kn: ["chamacha", "ಚಮಚ"], mr: ["chamcha", "चमचा"], en: ["spoon"] },
    related: ["plate", "thali", "fork", "bowl", "katori"],
  },
  {
    id: "umbrella", emoji: "☂️", category: "personal", difficulty: 3, en: "umbrella",
    enPrompt: "We carry it in the rain.", hiPrompt: "Ise baarish mein lete hain.",
    enCue: "We open it over our head.", hiCue: "Ise sar ke upar kholte hain.",
    accepted: { hi: ["chhaata", "छाता"], kn: ["kode", "ಕೊಡೆ", "chatri"], mr: ["chhatri", "छत्री"], en: ["umbrella"] },
    related: ["rain", "baarish", "paus"],
  },
  {
    id: "banana", emoji: "🍌", category: "food", difficulty: 2, en: "banana",
    enPrompt: "It is a yellow fruit.", hiPrompt: "Yeh ek peela phal hai.",
    enCue: "We peel it before eating.", hiCue: "Ise chheel kar khaate hain.",
    accepted: { hi: ["kela", "केला"], kn: ["baalehannu", "ಬಾಳೆಹಣ್ಣು"], mr: ["keli", "केळी"], en: ["banana"] },
    related: ["fruit", "phal", "hannu", "mango"],
  },
  {
    id: "clock", emoji: "🕰️", category: "home", difficulty: 2, en: "clock",
    enPrompt: "We see the time on it.", hiPrompt: "Isse samay dekhte hain.",
    enCue: "It goes tick tick on the wall.", hiCue: "Yeh deewar par tik tik karti hai.",
    accepted: { hi: ["ghadi", "घड़ी"], kn: ["gadiyaara", "ಗಡಿಯಾರ"], mr: ["ghadyaal", "घड्याळ"], en: ["clock", "watch"] },
    related: ["time", "samay", "alarm"],
  },
  {
    id: "chair", emoji: "🪑", category: "home", difficulty: 1, en: "chair",
    enPrompt: "We sit on it.", hiPrompt: "Is par baithte hain.",
    enCue: "It has four legs.", hiCue: "Iske chaar pair hote hain.",
    accepted: { hi: ["kursi", "कुर्सी"], kn: ["kurchi", "ಕುರ್ಚಿ"], mr: ["khurchi", "खुर्ची"], en: ["chair"] },
    related: ["table", "stool", "sofa", "bench"],
  },
  {
    id: "milk", emoji: "🥛", category: "food", difficulty: 1, en: "milk",
    enPrompt: "The cow gives us this.", hiPrompt: "Yeh gaay deti hai.",
    enCue: "It is white. We drink it.", hiCue: "Yeh safed hota hai, hum peete hain.",
    accepted: { hi: ["doodh", "दूध"], kn: ["haalu", "ಹಾಲು"], mr: ["doodh", "दूध"], en: ["milk"] },
    related: ["cow", "gaay", "curd", "dahi"],
  },
  {
    id: "sugar", emoji: "🍚", category: "food", difficulty: 3, en: "sugar",
    enPrompt: "We put it in tea.", hiPrompt: "Ise chai mein daalte hain.",
    enCue: "It is sweet and white.", hiCue: "Yeh meethi aur safed hoti hai.",
    accepted: { hi: ["cheeni", "चीनी"], kn: ["sakkare", "ಸಕ್ಕರೆ"], mr: ["saakhar", "साखर"], en: ["sugar"] },
    related: ["salt", "namak", "gud", "jaggery", "meetha"],
  },
  {
    id: "roti", emoji: "🫓", category: "food", difficulty: 1, en: "roti",
    enPrompt: "We make it on the tawa.", hiPrompt: "Ise tawe par banate hain.",
    enCue: "We eat it with sabzi.", hiCue: "Ise sabzi ke saath khaate hain.",
    accepted: { hi: ["roti", "रोटी"], kn: ["rotti", "ರೊಟ್ಟಿ"], mr: ["poli", "पोळी", "chapati"], en: ["roti", "chapati"] },
    related: ["bread", "bhakri", "paratha", "dosa"],
  },
  {
    id: "auto", emoji: "🛺", category: "transport", difficulty: 2, en: "auto-rickshaw",
    enPrompt: "We ride in it to go places.", hiPrompt: "Is mein baith kar jaate hain.",
    enCue: "It has three wheels.", hiCue: "Iske teen pahiye hote hain.",
    accepted: { hi: ["auto", "rickshaw"], kn: ["auto"], mr: ["rickshaw", "auto"], en: ["auto", "auto rickshaw", "autorickshaw"] },
    related: ["bus", "taxi", "car", "gaadi", "scooter"],
  },
  {
    id: "phone", emoji: "📱", category: "home", difficulty: 1, en: "phone",
    enPrompt: "We talk to family on it.", hiPrompt: "Isse baat karte hain.",
    enCue: "It rings.", hiCue: "Isme ghanti bajti hai.",
    accepted: { hi: ["phone", "mobile"], kn: ["phone", "mobile"], mr: ["phone", "mobile"], en: ["phone", "mobile"] },
    related: ["call", "ring", "talk"],
  },
  {
    id: "book", emoji: "📖", category: "home", difficulty: 2, en: "book",
    enPrompt: "We read it.", hiPrompt: "Ise padhte hain.",
    enCue: "It has many pages.", hiCue: "Ismein bahut panne hote hain.",
    accepted: { hi: ["kitaab", "किताब"], kn: ["pustaka", "ಪುಸ್ತಕ"], mr: ["pustak", "पुस्तक"], en: ["book"] },
    related: ["paper", "page", "newspaper", "akhbaar"],
  },
  {
    id: "door", emoji: "🚪", category: "home", difficulty: 1, en: "door",
    enPrompt: "We open it to come inside.", hiPrompt: "Ise khol kar ghar mein aate hain.",
    enCue: "It is at the front of the house.", hiCue: "Yeh ghar ke aage hota hai.",
    accepted: { hi: ["darwaza", "दरवाज़ा"], kn: ["baagilu", "ಬಾಗಿಲು"], mr: ["darwaja", "दरवाजा"], en: ["door"] },
    related: ["window", "khidki", "gate"],
  },
  {
    id: "dog", emoji: "🐕", category: "animals", difficulty: 2, en: "dog",
    enPrompt: "It barks.", hiPrompt: "Yeh bhaunkta hai.",
    enCue: "It guards the house.", hiCue: "Yeh ghar ki rakhwali karta hai.",
    accepted: { hi: ["kutta", "कुत्ता"], kn: ["naayi", "ನಾಯಿ"], mr: ["kutra", "कुत्रा"], en: ["dog"] },
    related: ["cat", "billi", "puppy", "animal"],
  },
  {
    id: "cow", emoji: "🐄", category: "animals", difficulty: 2, en: "cow",
    enPrompt: "It gives us milk.", hiPrompt: "Yeh doodh deti hai.",
    enCue: "It has two horns.", hiCue: "Iske do seeng hote hain.",
    accepted: { hi: ["gaay", "गाय"], kn: ["hasu", "ಹಸು"], mr: ["gaay", "गाय"], en: ["cow"] },
    related: ["buffalo", "bhains", "bull", "bail"],
  },
  {
    id: "mango", emoji: "🥭", category: "food", difficulty: 2, en: "mango",
    enPrompt: "It is a sweet summer fruit.", hiPrompt: "Yeh garmi ka meetha phal hai.",
    enCue: "People call it the king of fruits.", hiCue: "Ise phalon ka raja kehte hain.",
    accepted: { hi: ["aam", "आम"], kn: ["maavinahannu", "ಮಾವಿನಹಣ್ಣು"], mr: ["amba", "आंबा"], en: ["mango"] },
    related: ["fruit", "phal", "hannu", "kela"],
  },
  {
    id: "rice", emoji: "🍚", category: "food", difficulty: 2, en: "rice",
    enPrompt: "We eat it with dal.", hiPrompt: "Ise daal ke saath khaate hain.",
    enCue: "It is white and soft when cooked.", hiCue: "Pakne par yeh safed aur naram hota hai.",
    accepted: { hi: ["chawal", "चावल"], kn: ["anna", "ಅನ್ನ", "akki"], mr: ["bhaat", "भात"], en: ["rice"] },
    related: ["dal", "khichdi", "biryani"],
  },
  {
    id: "tea", emoji: "🍵", category: "food", difficulty: 1, en: "tea",
    enPrompt: "We drink it hot in the morning.", hiPrompt: "Ise subah garam peete hain.",
    enCue: "It is made with milk and tea leaves.", hiCue: "Yeh doodh aur patti se banti hai.",
    accepted: { hi: ["chai", "चाय"], kn: ["chaha", "ಚಹಾ", "tea"], mr: ["chaha", "चहा"], en: ["tea", "chai"] },
    related: ["coffee", "cup", "doodh"],
  },
  {
    id: "soap", emoji: "🧼", category: "personal", difficulty: 2, en: "soap",
    enPrompt: "We wash our hands with it.", hiPrompt: "Isse haath dhote hain.",
    enCue: "It makes foam.", hiCue: "Isse jhaag banta hai.",
    accepted: { hi: ["sabun", "साबुन"], kn: ["sopu", "ಸೋಪು"], mr: ["saban", "साबण"], en: ["soap"] },
    related: ["shampoo", "bath", "snaan"],
  },
  {
    id: "broom", emoji: "🧹", category: "home", difficulty: 3, en: "broom",
    enPrompt: "We sweep the floor with it.", hiPrompt: "Isse ghar saaf karte hain.",
    enCue: "It cleans dust from the floor.", hiCue: "Isse kachra saaf karte hain.",
    accepted: { hi: ["jhaadu", "झाड़ू"], kn: ["porake", "ಪೊರಕೆ"], mr: ["jhaadu", "झाडू"], en: ["broom"] },
    related: ["mop", "pocha", "dust"],
  },
  {
    id: "mirror", emoji: "🪞", category: "personal", difficulty: 3, en: "mirror",
    enPrompt: "We see our face in it.", hiPrompt: "Ismein apna chehra dekhte hain.",
    enCue: "It is made of glass.", hiCue: "Yeh kaanch ka hota hai.",
    accepted: { hi: ["sheesha", "शीशा", "aaina"], kn: ["kannadi", "ಕನ್ನಡಿ"], mr: ["aarsa", "आरसा"], en: ["mirror"] },
    related: ["glass", "face", "chehra"],
  },
  {
    id: "knife", emoji: "🔪", category: "kitchen", difficulty: 3, en: "knife",
    enPrompt: "We cut vegetables with it.", hiPrompt: "Isse sabzi kaatte hain.",
    enCue: "It is sharp.", hiCue: "Yeh tez hota hai.",
    accepted: { hi: ["chaaku", "चाकू"], kn: ["chaaku", "ಚಾಕು"], mr: ["suri", "सुरी"], en: ["knife"] },
    related: ["scissors", "kainchi", "blade"],
  },
  {
    id: "bed", emoji: "🛏️", category: "home", difficulty: 3, en: "bed",
    enPrompt: "We sleep on it.", hiPrompt: "Is par sote hain.",
    enCue: "It has a pillow and a sheet.", hiCue: "Is par takiya aur chaadar hoti hai.",
    accepted: { hi: ["palang", "पलंग", "bistar"], kn: ["haasige", "ಹಾಸಿಗೆ"], mr: ["palang", "पलंग"], en: ["bed"] },
    related: ["pillow", "takiya", "chaadar", "mat"],
  },
  {
    id: "spectacles", emoji: "👓", category: "personal", difficulty: 3, en: "spectacles",
    enPrompt: "We wear it on our eyes.", hiPrompt: "Ise aankhon par pehente hain.",
    enCue: "It helps us read.", hiCue: "Isse padhne mein madad milti hai.",
    accepted: { hi: ["chashma", "चश्मा"], kn: ["kannadaka", "ಕನ್ನಡಕ"], mr: ["chashma", "चष्मा"], en: ["spectacles", "glasses", "specs"] },
    related: ["eyes", "aankh", "kannu", "lens"],
  },
  {
    id: "pen", emoji: "🖊️", category: "home", difficulty: 2, en: "pen",
    enPrompt: "We write with it.", hiPrompt: "Isse likhte hain.",
    enCue: "It has ink inside.", hiCue: "Ismein syaahi hoti hai.",
    accepted: { hi: ["pen"], kn: ["pen"], mr: ["pen"], en: ["pen"] },
    related: ["pencil", "paper", "write"],
  },
  {
    id: "bucket", emoji: "🪣", category: "home", difficulty: 2, en: "bucket",
    enPrompt: "We fill water in it.", hiPrompt: "Ismein paani bharte hain.",
    enCue: "It has a handle on top.", hiCue: "Iske upar ek handle hota hai.",
    accepted: { hi: ["baalti", "बाल्टी"], mr: ["baadli", "बादली"], en: ["bucket"] },
    related: ["mug", "matka", "pot"],
  },
];

const warmup = (id: string, englishName: string, content: WarmupContent): CatalogItem => ({
  id, type: "warmup", category: "warmup", difficulty: 1, englishName,
  imageEmoji: content.kind === "count" ? "🔢" : content.kind === "days" ? "📅" : content.kind === "greeting" ? "🙏" : "🙂",
  content, needsNativeReview: true,
});

const WARMUPS: CatalogItem[] = [
  warmup("count_1_5", "count 1 to 5", {
    kind: "count",
    prompt: {
      en: "Let's count together: one, two, three, four, five.",
      hi: "Chaliye saath mein ginti karein: ek, do, teen, chaar, paanch.",
      kn: "Jothege enisona: ondu, eradu, mooru, naalku, aidu.",
      mr: "Chala ekatra moju: ek, don, teen, chaar, paach.",
    },
    sequence: {
      en: ["one", "two", "three", "four", "five"],
      hi: ["ek", "do", "teen", "chaar", "paanch"],
      kn: ["ondu", "eradu", "mooru", "naalku", "aidu"],
      mr: ["ek", "don", "teen", "chaar", "paach"],
    },
  }),
  warmup("days_week", "days of the week", {
    kind: "days",
    prompt: {
      en: "Let's say the days of the week. Start with Monday.",
      hi: "Hafte ke din boliye. Somvaar se shuru karein.",
      kn: "Vaarada dinagalu heli. Somavaara inda shuru maadi.",
    },
    sequence: {
      en: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"],
      hi: ["somvaar", "mangalvaar", "budhvaar", "guruvaar", "shukravaar", "shanivaar", "ravivaar"],
      kn: ["somavaara", "mangalavaara", "budhavaara", "guruvaara", "shukravaara", "shanivaara", "bhaanuvaara"],
      mr: ["somvar", "mangalvar", "budhvar", "guruvar", "shukravar", "shanivar", "ravivar"],
    },
  }),
  warmup("greeting_reply", "greeting", {
    kind: "greeting",
    prompt: {
      en: "Namaste! Please say namaste back to me.",
      hi: "Namaste! Aap bhi namaste boliye.",
      kn: "Namaskara! Neevu namaskara heli.",
    },
    sequence: {
      en: ["hello", "hi", "good morning", "namaste"],
      hi: ["namaste", "namaskar", "ram ram", "pranam"],
      kn: ["namaskara", "namaskaara", "namaste"],
      mr: ["namaskar", "ram ram", "namaste"],
    },
  }),
  warmup("name_self", "own name", {
    kind: "name",
    prompt: {
      en: "What is your name?",
      hi: "Aapka naam kya hai?",
      kn: "Nimma hesaru yenu?",
      mr: "Tumcha naav kaay aahe?",
    },
  }),
];

const rep = (id: string, emoji: string, englishName: string, phrase: PerLang<string>): CatalogItem => ({
  id, type: "repetition", category: "phrases", difficulty: 1, englishName, imageEmoji: emoji,
  content: { phrase } satisfies RepetitionContent, needsNativeReview: true,
});

const REPETITIONS: CatalogItem[] = [
  rep("rep_chai_garam", "🍵", "the tea is hot", { hi: "Chai garam hai", en: "The tea is hot" }),
  rep("rep_paani_do", "💧", "give water", { hi: "Paani do", kn: "Neeru kodi", en: "Give me water" }),
  rep("rep_theek_hoon", "🙂", "I am fine", { hi: "Main theek hoon", kn: "Naanu chennagiddini", en: "I am fine" }),
  rep("rep_ghar_chalo", "🏠", "let's go home", { hi: "Ghar chalo", kn: "Mane ge hogona", en: "Let's go home" }),
  rep("rep_khana", "🍛", "I have eaten", { hi: "Khana kha liya", kn: "Oota aytu", en: "I have eaten" }),
  rep("rep_dhoop", "☀️", "it is sunny today", { hi: "Aaj dhoop hai", en: "It is sunny today" }),
  rep("rep_darwaza", "🚪", "open the door", { hi: "Darwaza kholo", en: "Open the door" }),
  rep("rep_shukriya", "🙏", "thank you", { hi: "Shukriya", kn: "Dhanyavaada", en: "Thank you" }),
];

type CompRow = {
  id: string; emoji: string; en: string;
  stem: PerLang<string>; enCue: string; hiCue: string;
  accepted: PerLang<string[]>; related: string[];
};

function completion(r: CompRow): CatalogItem {
  const modelAnswer: PerLang<string> = {};
  const phonemicCue: PerLang<string> = {};
  for (const [lang, list] of Object.entries(r.accepted) as [keyof PerLang<string>, string[]][]) {
    modelAnswer[lang] = list[0];
    phonemicCue[lang] = firstSyllable(list[0]);
  }
  const content: CompletionContent = {
    stem: r.stem,
    semanticCue: { en: r.enCue, hi: r.hiCue },
    phonemicCue,
    modelAnswer,
    accepted: r.accepted,
    related: r.related,
  };
  return {
    id: r.id, type: "completion", category: "sentences", difficulty: 1, englishName: r.en,
    imageEmoji: r.emoji, content, needsNativeReview: true,
  };
}

const COMPLETIONS: CatalogItem[] = [
  completion({
    id: "comp_chai_sugar", emoji: "🍵", en: "sugar in tea",
    stem: { hi: "Chai mein hum daalte hain…", en: "In tea we put…" },
    enCue: "It is sweet.", hiCue: "Yeh meethi hoti hai.",
    accepted: { hi: ["cheeni", "shakkar"], kn: ["sakkare"], mr: ["saakhar"], en: ["sugar"] },
    related: ["doodh", "milk", "patti", "gud"],
  }),
  completion({
    id: "comp_roti", emoji: "🫓", en: "how roti is made",
    stem: { hi: "Roti banti hai…", en: "Roti is made…" },
    enCue: "Think of flour or the tawa.", hiCue: "Aata ya tawa sochiye.",
    accepted: { hi: ["aate se", "tawe par", "aata", "tawa"], en: ["flour", "atta", "on the tawa", "tawa"] },
    related: ["gehu", "wheat", "chulha"],
  }),
  completion({
    id: "comp_sleep", emoji: "🌙", en: "sleeping at night",
    stem: { hi: "Raat ko hum…", en: "At night we…" },
    enCue: "We close our eyes in bed.", hiCue: "Bistar par aankhein band karte hain.",
    accepted: { hi: ["sote hain", "sona", "neend", "so jaate"], kn: ["nidde"], mr: ["jhop"], en: ["sleep"] },
    related: ["bistar", "bed", "aaram", "rest"],
  }),
  completion({
    id: "comp_rain_umbrella", emoji: "🌧️", en: "umbrella in rain",
    stem: { hi: "Baarish mein lete hain…", en: "In the rain we carry…" },
    enCue: "We open it over our head.", hiCue: "Ise sar ke upar kholte hain.",
    accepted: { hi: ["chhaata", "chhatri"], kn: ["kode", "chatri"], mr: ["chhatri"], en: ["umbrella"] },
    related: ["raincoat", "topi"],
  }),
  completion({
    id: "comp_morning_drink", emoji: "🌅", en: "morning drink",
    stem: { hi: "Subah subah hum peete hain…", en: "Early in the morning we drink…" },
    enCue: "It is hot, in a cup.", hiCue: "Yeh garam hoti hai, cup mein.",
    accepted: { hi: ["chai", "doodh"], kn: ["chaha", "haalu", "coffee"], mr: ["chaha", "doodh"], en: ["tea", "milk", "coffee"] },
    related: ["paani", "water"],
  }),
  completion({
    id: "comp_cow_milk", emoji: "🐄", en: "milk from cow",
    stem: { hi: "Gaay hamein deti hai…", en: "The cow gives us…" },
    enCue: "It is white. We drink it.", hiCue: "Yeh safed hota hai, hum peete hain.",
    accepted: { hi: ["doodh"], kn: ["haalu"], mr: ["doodh"], en: ["milk"] },
    related: ["ghee", "dahi", "makhan", "butter"],
  }),
  completion({
    id: "comp_wash_hands", emoji: "🧼", en: "soap for hands",
    stem: { hi: "Haath dhote hain paani aur…", en: "We wash our hands with water and…" },
    enCue: "It makes foam.", hiCue: "Isse jhaag banta hai.",
    accepted: { hi: ["sabun"], kn: ["sopu"], mr: ["saban"], en: ["soap"] },
    related: ["towel", "tauliya"],
  }),
  completion({
    id: "comp_lock_key", emoji: "🔐", en: "key for lock",
    stem: { hi: "Taala kholne ke liye chahiye…", en: "To open the lock we need a…" },
    enCue: "It is small and made of metal.", hiCue: "Yeh chhoti hoti hai, dhaatu ki.",
    accepted: { hi: ["chaabi"], kn: ["keeli"], mr: ["chaavi"], en: ["key"] },
    related: ["taala", "lock", "door"],
  }),
];

export const CATALOG: CatalogItem[] = [
  ...WARMUPS,
  ...NAMING_ROWS.map(naming),
  ...REPETITIONS,
  ...COMPLETIONS,
];

export const CATALOG_BY_ID: Record<string, CatalogItem> = Object.fromEntries(
  CATALOG.map((i) => [i.id, i]),
);

export function getCatalogItem(id: string): CatalogItem {
  const item = CATALOG_BY_ID[id];
  if (!item) throw new Error(`Unknown item ${id}`);
  return item;
}
