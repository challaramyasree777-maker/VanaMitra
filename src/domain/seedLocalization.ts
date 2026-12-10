import { LanguageCode, LocalizedTextMap } from './types';
import {
  CROP_NAMES_P3,
  CROP_RISKS_P3,
  CROP_SOURCE_P3,
  DEMO_ACTIVITIES_LOCALIZED,
  DEMO_AUDIT_LOCALIZED,
  DEMO_BIDS_P3,
  DEMO_COMPANIES_P3,
  DEMO_DEALS_P3,
  DEMO_FPO_P3,
  DEMO_MARKETS_P3,
  DEMO_MESSAGES_EXTRA_ALL,
  DEMO_NOTIFICATIONS_LOCALIZED,
  DEMO_ORDERS_P3,
  DEMO_PARCELS_P3,
  DEMO_PRODUCE_P3,
  DEMO_PROCUREMENT_P3,
  DEMO_PROPOSALS_LOCALIZED,
  DEMO_SATELLITE_P3,
  DEMO_SEEKER_PROFILE_LOCALIZED,
  DEMO_SOIL_P3,
  DEMO_TICKETS_LOCALIZED,
  DEMO_USERS_P3,
  DEMO_WANTED_LOCALIZED,
  KNOWLEDGE_DOCS_P3,
  LOCATION_LABELS_P3,
  MSP_P3,
  Phase3Lang,
  SCHEMES_P3,
  TERMINOLOGY_P3,
} from './seedLocalization4to8';

export {
  DEMO_ACTIVITIES_LOCALIZED,
  DEMO_AUDIT_LOCALIZED,
  DEMO_NOTIFICATIONS_LOCALIZED,
  DEMO_PROPOSALS_LOCALIZED,
  DEMO_SEEKER_PROFILE_LOCALIZED,
  DEMO_TICKETS_LOCALIZED,
  DEMO_WANTED_LOCALIZED,
};

export type ActiveLang = LanguageCode;
type Base4Lang = 'en' | 'kn' | 'hi' | 'te';

const ALL_ACTIVE_LANGS: readonly LanguageCode[] = ['kn', 'hi', 'te', 'en', 'ta', 'mr', 'bn', 'ml'];

export function normalizeActiveLang(lang?: string): ActiveLang {
  if (lang && (ALL_ACTIVE_LANGS as readonly string[]).includes(lang)) {
    return lang as LanguageCode;
  }
  return 'en';
}

export function pickFromMap(
  map: Partial<Record<LanguageCode, string>> | LocalizedTextMap | undefined,
  lang: LanguageCode | string,
  fallback = ''
): string {
  const active = normalizeActiveLang(lang);
  if (!map) return fallback;
  return map[active] || map.en || fallback;
}

const LOCATION_LABELS_BASE: Record<string, Record<Base4Lang, string>> = {
  // States
  Karnataka: { en: 'Karnataka', kn: 'ಕರ್ನಾಟಕ', hi: 'कर्नाटक', te: 'కర్ణాటక' },
  Telangana: { en: 'Telangana', kn: 'ತೆಲಂಗಾಣ', hi: 'तेलंगाना', te: 'తెలంగాణ' },
  'Andhra Pradesh': { en: 'Andhra Pradesh', kn: 'ಆಂಧ್ರಪ್ರದೇಶ', hi: 'आंध्र प्रदेश', te: 'ఆంధ్రప్రదేశ్' },
  'Tamil Nadu': { en: 'Tamil Nadu', kn: 'ತಮಿಳುನಾಡು', hi: 'तमिलनाडु', te: 'తమిళనాడు' },
  // Districts
  Mandya: { en: 'Mandya', kn: 'ಮಂಡ್ಯ', hi: 'मंड्या', te: 'మండ్యా' },
  Tumakuru: { en: 'Tumakuru', kn: 'ತುಮಕೂರು', hi: 'तुमकुरु', te: 'తుమకూరు' },
  Dharwad: { en: 'Dharwad', kn: 'ಧಾರವಾಡ', hi: 'धारवाड़', te: 'ధార్వాడ్' },
  Belagavi: { en: 'Belagavi', kn: 'ಬೆಳಗಾವಿ', hi: 'बेलगावी', te: 'బెలగావి' },
  Nizamabad: { en: 'Nizamabad', kn: 'ನಿಜಾಮಾಬಾದ್', hi: 'निजामाबाद', te: 'నిజామాబాద్' },
  Warangal: { en: 'Warangal', kn: 'ವರಂಗಲ್', hi: 'वारंगल', te: 'వరంగల్' },
  Guntur: { en: 'Guntur', kn: 'ಗುಂಟೂರು', hi: 'गुंटूर', te: 'గుంటూరు' },
  Anantapur: { en: 'Anantapur', kn: 'ಅನಂತಪುರ', hi: 'अनंतपुर', te: 'అనంతపురం' },
  Erode: { en: 'Erode', kn: 'ಈರೋಡ್', hi: 'इरोड', te: 'ఈరోడ్' },
  Thanjavur: { en: 'Thanjavur', kn: 'ತಂಜಾವೂರು', hi: 'तंजावुर', te: 'తంజావూరు' },
  // Taluks
  Maddur: { en: 'Maddur', kn: 'ಮದ್ದೂರು', hi: 'मद्दूर', te: 'మద్దూరు' },
  Pandavapura: { en: 'Pandavapura', kn: 'ಪಾಂಡವಪುರ', hi: 'पांडवपुरा', te: 'పాండవపుర' },
  Tiptur: { en: 'Tiptur', kn: 'ತಿಪಟೂರು', hi: 'तिपटूर', te: 'తిపటూరు' },
  Sira: { en: 'Sira', kn: 'ಸಿರಾ', hi: 'सिरा', te: 'సిరా' },
  Hubballi: { en: 'Hubballi', kn: 'ಹುಬ್ಬಳ್ಳಿ', hi: 'हुबली', te: 'హుబ్బళ్లి' },
  Kalghatgi: { en: 'Kalghatgi', kn: 'ಕಲಘಟಗಿ', hi: 'कलघटगी', te: 'కల్ఘటగి' },
  Armoor: { en: 'Armoor', kn: 'ಆರ್ಮೂರು', hi: 'आर्मूर', te: 'ఆర్మూర్' },
  Bodhan: { en: 'Bodhan', kn: 'ಬೋಧನ್', hi: 'बोधन', te: 'బోధన్' },
  Narsampet: { en: 'Narsampet', kn: 'ನರಸಂಪೇಟೆ', hi: 'नरसमपेट', te: 'నర్సంపేట' },
  Wardhannapet: { en: 'Wardhannapet', kn: 'ವರ್ಧನ್ನಪೇಟೆ', hi: 'वर्धन्नापेट', te: 'వర్ధన్నపేట' },
  Tenali: { en: 'Tenali', kn: 'ತೆನಾಲಿ', hi: 'तेनाली', te: 'తెనాలి' },
  Mangalagiri: { en: 'Mangalagiri', kn: 'ಮಂಗಳಗಿರಿ', hi: 'मंगलगिरि', te: 'మంగళగిరి' },
  Dharmavaram: { en: 'Dharmavaram', kn: 'ಧರ್ಮವರಂ', hi: 'धर्मवरम', te: 'ధర్మవరం' },
  Kalyandurg: { en: 'Kalyandurg', kn: 'ಕಲ್ಯಾಣದುರ್ಗ', hi: 'कल्याणदुर्ग', te: 'కళ్యాణదుర్గం' },
  Gobichettipalayam: { en: 'Gobichettipalayam', kn: 'ಗೋಬಿಚೆಟ್ಟಿಪಾಳ್ಯಂ', hi: 'गोबिचेट्टीपलायम', te: 'గోబిచెట్టిపాలెం' },
  Perundurai: { en: 'Perundurai', kn: 'ಪೆರುಂದುರೈ', hi: 'पेरुन्दुरई', te: 'పెరుందురై' },
  Papanasam: { en: 'Papanasam', kn: 'ಪಾಪನಾಶಂ', hi: 'पापनासम', te: 'పాపనాశం' },
  Orathanadu: { en: 'Orathanadu', kn: 'ಒರತ್ತನಾಡು', hi: 'ओरथनाडु', te: 'ఒరతనాడు' },
  // Villages
  Kothathi: { en: 'Kothathi', kn: 'ಕೊತ್ತತ್ತಿ', hi: 'कोथथी', te: 'కొత్తత్తి' },
  Dudda: { en: 'Dudda', kn: 'ದುದ್ದ', hi: 'दुद्दा', te: 'దుద్ద' },
  Basaralu: { en: 'Basaralu', kn: 'ಬಸರಾಳು', hi: 'बसरालु', te: 'బసరాలు' },
  Holalu: { en: 'Holalu', kn: 'ಹೊಳಲು', hi: 'होलालु', te: 'హోలలు' },
  Chikkarsinakere: { en: 'Chikkarsinakere', kn: 'ಚಿಕ್ಕರಸಿನಕೆರೆ', hi: 'चिक्करसिनकेरे', te: 'చిక్కరసినకెరె' },
  Koppa: { en: 'Koppa', kn: 'ಕೊಪ್ಪ', hi: 'कोप्पा', te: 'కొప్ప' },
  Besagarahalli: { en: 'Besagarahalli', kn: 'ಬೆಸಗರಹಳ್ಳಿ', hi: 'बेसगरहल्ली', te: 'బెసగరహళ్లి' },
  Melukote: { en: 'Melukote', kn: 'ಮೇಲುಕೋಟೆ', hi: 'मेलुकोटे', te: 'మేలుకోటె' },
  Chinkuruli: { en: 'Chinkuruli', kn: 'ಚಿಂಕುರುಳಿ', hi: 'चिंकुरुली', te: 'చింకురుళి' },
  Kyathanahalli: { en: 'Kyathanahalli', kn: 'ಕ್ಯಾತನಹಳ್ಳಿ', hi: 'क्यातनहल्ली', te: 'క్యాతనహళ్లి' },
  Kyathsandra: { en: 'Kyathsandra', kn: 'ಕ್ಯಾತ್ಸಂದ್ರ', hi: 'क्यात्संद्रा', te: 'క్యాత్సంద్ర' },
  Hebbur: { en: 'Hebbur', kn: 'ಹೆಬ್ಬೂರು', hi: 'हेब्बूर', te: 'హెబ్బూరు' },
  Bellavi: { en: 'Bellavi', kn: 'ಬೆಳ್ಳಾವಿ', hi: 'बेल्लावी', te: 'బెళ్లావి' },
  Nonavinakere: { en: 'Nonavinakere', kn: 'ನೊಣವಿನಕೆರೆ', hi: 'नोनविनकेरे', te: 'నోనవినకెరె' },
  Kibbanahalli: { en: 'Kibbanahalli', kn: 'ಕಿಬ್ಬನಹಳ್ಳಿ', hi: 'किब्बनहल्ली', te: 'కిబ్బనహళ్లి' },
  Honnavalli: { en: 'Honnavalli', kn: 'ಹೊನ್ನವಳ್ಳಿ', hi: 'होन्नावल्ली', te: 'హోన్నావళ్లి' },
  Kallambella: { en: 'Kallambella', kn: 'ಕಳ್ಳಂಬೆಳ್ಳ', hi: 'कल्लमबेल्ला', te: 'కళ్లంబెళ్ల' },
  Bukkapatna: { en: 'Bukkapatna', kn: 'ಬುಕ್ಕಾಪಟ್ಟಣ', hi: 'बुक्कापटना', te: 'బుక్కాపట్నం' },
  Pattanayakanahalli: { en: 'Pattanayakanahalli', kn: 'ಪಟ್ಟನಾಯಕನಹಳ್ಳಿ', hi: 'पट्टनायकनहल्ली', te: 'పట్టనాయకనహళ్లి' },
  Garag: { en: 'Garag', kn: 'ಗಾರಗ', hi: 'गारग', te: 'గారగ్' },
  'Uppin Betageri': { en: 'Uppin Betageri', kn: 'ಉಪ್ಪಿನ ಬೆಟಗೇರಿ', hi: 'उप्पिन बेटगेरी', te: 'ఉప్పిన్ బెటగేరి' },
  Alnavar: { en: 'Alnavar', kn: 'ಅಳ್ನಾವರ', hi: 'अलनावर', te: 'అల్నావర్' },
  Byahatti: { en: 'Byahatti', kn: 'ಬ್ಯಾಹಟ್ಟಿ', hi: 'ब्याहट्टी', te: 'బ్యాహట్టి' },
  Hebsur: { en: 'Hebsur', kn: 'ಹೆಬಸೂರು', hi: 'हेबसूर', te: 'హెబసూరు' },
  Sherewad: { en: 'Sherewad', kn: 'ಶಿರೇವಾಡ', hi: 'शिरेवाड़', te: 'శిరేవాడ్' },
  Dummavad: { en: 'Dummavad', kn: 'ದುಮ್ಮವಾಡ', hi: 'दुम्मावाड़', te: 'దుమ్మావాడ్' },
  Tabakadhonnihalli: { en: 'Tabakadhonnihalli', kn: 'ತಬಕದಹೊನ್ನಿಹಳ್ಳಿ', hi: 'तबकदहोन्नीहल्ली', te: 'తబకదహోన్నిహళ్లి' },
  Perkit: { en: 'Perkit', kn: 'ಪೆರ್ಕಿಟ್', hi: 'पेरकिट', te: 'పెర్కిట్' },
  'Mamidi Pally': { en: 'Mamidi Pally', kn: 'ಮಾಮಿಡಿಪಲ್ಲಿ', hi: 'मामिडी पल्ली', te: 'మామిడిపల్లి' },
  Ankapur: { en: 'Ankapur', kn: 'ಅಂಕಾಪುರ', hi: 'अंकापुर', te: 'అంకాపూర్' },
  Saloora: { en: 'Saloora', kn: 'ಸಲೂರಾ', hi: 'सलूरा', te: 'సలూరా' },
  Achanpally: { en: 'Achanpally', kn: 'ಅಚಂಪಲ್ಲಿ', hi: 'अचनपल्ली', te: 'అచనపల్లి' },
  Kallur: { en: 'Kallur', kn: 'ಕಲ್ಲೂರು', hi: 'कल्लूर', te: 'కల్లూరు' },
  Madannapet: { en: 'Madannapet', kn: 'ಮದನ್ನಪೇಟ್', hi: 'मदन्नापेट', te: 'మదన్నపేట' },
  Sarvapur: { en: 'Sarvapur', kn: 'ಸರ್ವಾಪುರ', hi: 'सर्वापुर', te: 'సర్వాపూర్' },
  Duggondi: { en: 'Duggondi', kn: 'ದುಗ್ಗೊಂಡಿ', hi: 'दुगोंडी', te: 'దుగ్గొండి' },
  Inavolu: { en: 'Inavolu', kn: 'ಇನವೋಲು', hi: 'इनवोलु', te: 'ఇనవోలు' },
  Katrepally: { en: 'Katrepally', kn: 'ಕತ್ರೆಪಲ್ಲಿ', hi: 'कतरेपल्ली', te: 'కత్రేపల్లి' },
  Angalakuduru: { en: 'Angalakuduru', kn: 'ಅಂಗಲಕುಡೂರು', hi: 'अंगलकुडूर', te: 'అంగలకుదూరు' },
  Kolakaluru: { en: 'Kolakaluru', kn: 'ಕೊಲಕಲೂರು', hi: 'कोलकलूर', te: 'కొలకలూరు' },
  Burripalem: { en: 'Burripalem', kn: 'ಬುರ್ರಿಪಾಲೆಂ', hi: 'बुर्रीपालेम', te: 'బుర్రిపాలెం' },
  Nidamarru: { en: 'Nidamarru', kn: 'ನಿಡಮರ್ರು', hi: 'निडमर्रु', te: 'నిడమర్రు' },
  Kuragallu: { en: 'Kuragallu', kn: 'ಕುರಗಲ್ಲು', hi: 'कुरगल्लु', te: 'కురగల్లు' },
  Chinakakani: { en: 'Chinakakani', kn: 'ಚಿನಕಾಕಾನಿ', hi: 'चिनकाकानी', te: 'చినకాకాని' },
  Kunuthuru: { en: 'Kunuthuru', kn: 'ಕುನುತೂರು', hi: 'कुनुतूर', te: 'కునుతూరు' },
  Regatipalli: { en: 'Regatipalli', kn: 'ರೇಗಟಿಪಲ್ಲಿ', hi: 'रेगटीपल्ली', te: 'రేగటిపల్లి' },
  Brahmanapalli: { en: 'Brahmanapalli', kn: 'ಬ್ರಾಹ್ಮಣಪಲ್ಲಿ', hi: 'ब्राह्मणपल्ली', te: 'బ్రాహ్మణపల్లి' },
  Mudigallu: { en: 'Mudigallu', kn: 'ಮುಡಿಗಲ್ಲು', hi: 'मुडीगल्लु', te: 'ముడిగల్లు' },
  Kugalur: { en: 'Kugalur', kn: 'ಕುಗಳೂರು', hi: 'कुगलूर', te: 'కుగలూరు' },
  Lakkampatti: { en: 'Lakkampatti', kn: 'ಲಕ್ಕಂಪಟ್ಟಿ', hi: 'लक्कमपट्टी', te: 'లక్కంపట్టి' },
  Pariyur: { en: 'Pariyur', kn: 'ಪರಿಯೂರು', hi: 'परियूर', te: 'పరియూరు' },
  Kanjikovil: { en: 'Kanjikovil', kn: 'ಕಂಜಿಕೋವಿಲ್', hi: 'कंजीकोविल', te: 'కంజికోవిల్' },
  Vellode: { en: 'Vellode', kn: 'ವೆಲ್ಲೋಡ್', hi: 'वेल्लोड', te: 'వెల్లోడ్' },
  Kabisthalam: { en: 'Kabisthalam', kn: 'ಕಬಿಸ್ತಲಂ', hi: 'कबिस्थलम', te: 'కబిస్థలం' },
  Swamimalai: { en: 'Swamimalai', kn: 'ಸ್ವಾಮಿಮಲೈ', hi: 'स्वामीमलाई', te: 'స్వామిమలై' },
  Kannanthankudi: { en: 'Kannanthankudi', kn: 'ಕಣ್ಣಂತನಕುಡಿ', hi: 'कन्ननथनकुडी', te: 'కన్నంతనకుడి' },
  Thiruvonam: { en: 'Thiruvonam', kn: 'ತಿರುವೋಣಂ', hi: 'तिरुवोनम', te: 'తిరువోణం' },
};

export function localizeLocationName(name: string, lang: LanguageCode | string): string {
  if (!name) return '';
  const exact = LOCATION_LABELS[name];
  if (exact) return pickFromMap(exact, lang, name);
  return name;
}

const CROP_NAMES_BASE: Record<string, Record<Base4Lang, string>> = {
  ragi: { en: 'Finger Millet (Ragi)', kn: 'ರಾಗಿ', hi: 'रागी / मडुआ', te: 'రాగులు' },
  tur_pigeonpea: { en: 'Pigeon Pea (Tur)', kn: 'ತೊಗರಿ', hi: 'अरहर / तुअर', te: 'కందులు' },
  groundnut: { en: 'Groundnut', kn: 'ಶೇಂಗಾ / ನೆಲಗಡಲೆ', hi: 'मूंगफली', te: 'వేరుశెనగ' },
  maize: { en: 'Maize', kn: 'ಮೆಕ್ಕೆಜೋಳ', hi: 'मक्का', te: 'మొక్కజొన్న' },
  paddy: { en: 'Paddy (Rice)', kn: 'ಭತ್ತ', hi: 'धान', te: 'వరి (ధాన్యం)' },
  sugarcane: { en: 'Sugarcane', kn: 'ಕಬ್ಬು', hi: 'गन्ना', te: 'చెరకు' },
  jowar: { en: 'Sorghum (Jowar)', kn: 'ಜೋಳ', hi: 'ज्वार', te: 'జొన్నలు' },
  bajra: { en: 'Pearl Millet (Bajra)', kn: 'ಸಜ್ಜೆ', hi: 'बाजरा', te: 'సజ్జలు' },
  greengram: { en: 'Green Gram (Moong)', kn: 'ಹೆಸರುಕಾಳು', hi: 'मूंग', te: 'పెసలు' },
  blackgram: { en: 'Black Gram (Urad)', kn: 'ಉದ್ದು', hi: 'उड़द', te: 'మినుములు' },
  chickpea: { en: 'Chickpea (Chana)', kn: 'ಕಡಲೆ', hi: 'चना', te: 'శనగలు' },
  soybean: { en: 'Soybean', kn: 'ಸೋಯಾಬೀನ್', hi: 'सोयाबीन', te: 'సోయాబీన్' },
  cotton: { en: 'Cotton', kn: 'ಹತ್ತಿ', hi: 'कपास', te: 'పత్తి' },
  sunflower: { en: 'Sunflower', kn: 'ಸೂರ್ಯಕಾಂತಿ', hi: 'सूरजमुखी', te: 'పొద్దుతిరుగుడు' },
  tomato: { en: 'Tomato', kn: 'ಟೊಮೆಟೊ', hi: 'टमाटर', te: 'టమాటా' },
  onion: { en: 'Onion', kn: 'ಈರುಳ್ಳಿ', hi: 'प्याज', te: 'ఉల్లిపాయ' },
  chilli: { en: 'Chilli', kn: 'ಮೆಣಸಿನಕಾಯಿ', hi: 'मिर्च', te: 'మిరప' },
  turmeric: { en: 'Turmeric', kn: 'ಅರಿಶಿನ', hi: 'हल्दी', te: 'పసుపు' },
  ginger: { en: 'Ginger', kn: 'ಶುಂಠಿ', hi: 'अदरक', te: 'అల్లం' },
  banana: { en: 'Banana', kn: 'ಬಾಳೆಹಣ್ಣು', hi: 'केला', te: 'అరటి' },
  coconut: { en: 'Coconut', kn: 'ತೆಂಗು', hi: 'नारियल', te: 'కొబ్బరి' },
  arecanut: { en: 'Arecanut', kn: 'ಅಡಿಕೆ', hi: 'सुपारी', te: 'వక్క' },
  mango: { en: 'Mango', kn: 'ಮಾವು', hi: 'आम', te: 'మామిడి' },
  sesame: { en: 'Sesame', kn: 'ಎಳ್ಳು', hi: 'तिल', te: 'నువ్వులు' },
  mustard: { en: 'Mustard', kn: 'ಸಾಸಿವೆ', hi: 'सरसों', te: 'ఆవాలు' },
  wheat: { en: 'Wheat', kn: 'ಗೋಧಿ', hi: 'गेहूँ', te: 'గోధుమ' },
  horsegram: { en: 'Horse Gram', kn: 'ಹುರುಳಿ', hi: 'कुल्थी', te: 'ఉలవలు' },
  foxtail_millet: { en: 'Foxtail Millet', kn: 'ನವಣೆ', hi: 'कंगनी', te: 'కొర్రలు' },
  castor: { en: 'Castor', kn: 'ಹರಳು', hi: 'अरंडी', te: 'ఆముదం' },
  pomegranate: { en: 'Pomegranate', kn: 'ದಾಳಿಂಬೆ', hi: 'अनार', te: 'దానిమ్మ' },
  melia_dubia: { en: 'Melia Dubia (Agroforestry)', kn: 'ಹೆಬ್ಬೇವು', hi: 'महानिम्ब (अरण्य खेती)', te: 'మలబార్ వేప' },
  lemon_grass: { en: 'Lemongrass', kn: 'ನಿಂಬೆ ಹುಲ್ಲು', hi: 'लेमनग्रास', te: 'నిమ్మ గడ్డి' },
  fallow: { en: 'Fallow / Ready for Partnership', kn: 'ಬೀಳು ಭೂಮಿ / ಪಾಲುದಾರಿಕೆಗೆ ಸಿದ್ಧ', hi: 'खाली ज़मीन / साझेदारी के लिए तैयार', te: 'బీడు భూమి / భాగస్వామ్యానికి సిద్ధం' },
  all_crops: { en: 'All Crops', kn: 'ಎಲ್ಲಾ ಬೆಳೆಗಳು', hi: 'सभी फसलें', te: 'అన్ని పంటలు' },
};

const CROP_SYNONYM_TO_ID: Record<string, string> = {
  ragi: 'ragi',
  'finger millet': 'ragi',
  'finger millet (ragi)': 'ragi',
  tur: 'tur_pigeonpea',
  arhar: 'tur_pigeonpea',
  'pigeon pea': 'tur_pigeonpea',
  'pigeon pea (tur)': 'tur_pigeonpea',
  'pigeon pea (tur / red gram)': 'tur_pigeonpea',
  'tur (arhar)': 'tur_pigeonpea',
  groundnut: 'groundnut',
  maize: 'maize',
  paddy: 'paddy',
  'paddy (rice)': 'paddy',
  'paddy (common)': 'paddy',
  sugarcane: 'sugarcane',
  jowar: 'jowar',
  'sorghum (jowar)': 'jowar',
  'jowar (hybrid)': 'jowar',
  bajra: 'bajra',
  'pearl millet (bajra)': 'bajra',
  'green gram': 'greengram',
  'green gram (moong)': 'greengram',
  'black gram': 'blackgram',
  'black gram (urad)': 'blackgram',
  chickpea: 'chickpea',
  'chickpea (chana)': 'chickpea',
  'chickpea (bengal gram)': 'chickpea',
  soybean: 'soybean',
  cotton: 'cotton',
  'cotton (medium staple)': 'cotton',
  sunflower: 'sunflower',
  tomato: 'tomato',
  onion: 'onion',
  chilli: 'chilli',
  'chilli (dry / green)': 'chilli',
  turmeric: 'turmeric',
  ginger: 'ginger',
  banana: 'banana',
  'banana (grand naine / yelakki)': 'banana',
  coconut: 'coconut',
  'coconut (perennial plantation)': 'coconut',
  arecanut: 'arecanut',
  mango: 'mango',
  'mango orchard (agro-horticulture)': 'mango',
  sesame: 'sesame',
  'sesame (til)': 'sesame',
  mustard: 'mustard',
  wheat: 'wheat',
  'horse gram': 'horsegram',
  'horse gram (low-intervention)': 'horsegram',
  'foxtail millet': 'foxtail_millet',
  'foxtail millet (navane)': 'foxtail_millet',
  castor: 'castor',
  pomegranate: 'pomegranate',
  'pomegranate (drip horticulture)': 'pomegranate',
  'melia dubia': 'melia_dubia',
  'melia dubia (agroforestry)': 'melia_dubia',
  'melia dubia (hebbevu agroforestry)': 'melia_dubia',
  lemongrass: 'lemon_grass',
  'lemongrass (low-intervention aromatic)': 'lemon_grass',
  'fallow / ready for partnership': 'fallow',
  'all crops': 'all_crops',
};

export function localizeCropText(rawCrop: string, lang: LanguageCode | string): string {
  if (!rawCrop) return '';
  const key = rawCrop.trim().toLowerCase();
  const id = CROP_SYNONYM_TO_ID[key] || key;
  const entry = CROP_NAMES_LOCALIZED[id];
  if (entry) return pickFromMap(entry, lang, rawCrop);
  return rawCrop;
}

const CROP_RISKS_BASE: Record<string, Record<Base4Lang, string[]>> = {
  ragi: {
    en: ['Blast disease during humid flowering', 'Dry spell at grain filling'],
    kn: ['ತೇವಾಂಶದ ಹೂಬಿಡುವ ಹಂತದಲ್ಲಿ ಬೆಂಕಿ ರೋಗ', 'ಕಾಳು ಕಟ್ಟುವ ಹಂತದಲ್ಲಿ ಮಳೆ ಕೊರತೆ'],
    hi: ['नमी वाले फूल के समय झुलसा रोग', 'दाना भरते समय सूखे का असर'],
    te: ['తేమగా ఉన్న పూత దశలో అగ్గితెగులు', 'గింజ కట్టే సమయంలో వర్షాభావం'],
  },
  tur_pigeonpea: {
    en: ['Pod borer', 'Wilt in waterlogged patches'],
    kn: ['ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು', 'ನೀರು ನಿಲ್ಲುವ ಜಾಗದಲ್ಲಿ ಬಾಡುವುದು'],
    hi: ['फली छेदक कीट', 'जलभराव वाली जगहों में उकठा रोग'],
    te: ['కాయతొలుచు పురుగు', 'నీరు నిలిచే చోట ఎండు తెగులు'],
  },
  groundnut: {
    en: ['Leaf spot', 'Fungus risk if dried poorly'],
    kn: ['ಎಲೆ ಚುಕ್ಕೆ ರೋಗ', 'ಸರಿಯಾಗಿ ಒಣಗಿಸದಿದ್ದರೆ ಬೂಷ್ಟು ಅಪಾಯ'],
    hi: ['पत्ती धब्बा रोग', 'ठीक से न सुखाने पर फफूंद का खतरा'],
    te: ['ఆకుమచ్చ తెగులు', 'సరిగ్గా ఆరబెట్టకపోతే బూజు ప్రమాదం'],
  },
  maize: {
    en: ['Fall Armyworm', 'Stalk rot if water stagnates'],
    kn: ['ಸೈನಿಕ ಹುಳು ಬಾಧೆ', 'ನೀರು ನಿಂತರೆ ಕಾಂಡ ಕೊಳೆ ರೋಗ'],
    hi: ['फॉल आर्मीवर्म कीट', 'पानी भरने पर तना सड़न'],
    te: ['కత్తెర పురుగు', 'నీరు నిలిస్తే కాండం కుళ్ళు'],
  },
  paddy: {
    en: ['Brown plant hopper', 'High water requirement'],
    kn: ['ಕಂದು ಜಿಗಿಹುಳು', 'ಹೆಚ್ಚು ನೀರಿನ ಅವಶ್ಯಕತೆ'],
    hi: ['भूरा फुदका कीट', 'अधिक पानी की आवश्यकता'],
    te: ['సుడి దోమ', 'ఎక్కువ నీటి అవసరం'],
  },
  sugarcane: {
    en: ['Severe water requirement', 'Delayed factory payment cycle', 'Red rot'],
    kn: ['ಅಧಿಕ ನೀರಿನ ಅವಶ್ಯಕತೆ', 'ಕಾರ್ಖಾನೆ ಹಣ ಪಾವತಿ ವಿಳಂಬ', 'ಕೆಂಪು ಕೊಳೆ ರೋಗ'],
    hi: ['अत्यधिक पानी की आवश्यकता', 'मिल भुगतान में देरी', 'लाल सड़न रोग'],
    te: ['అధిక నీటి అవసరం', 'ఫ్యాక్టరీ చెల్లింపు ఆలస్యం', 'ఎర్రకుళ్ళు తెగులు'],
  },
  jowar: {
    en: ['Shoot fly in late sowing', 'Grain mold if unseasonal rain hits'],
    kn: ['ತಡವಾಗಿ ಬಿತ್ತಿದರೆ ಸುಳಿ ನೊಣ', 'ಅಕಾಲಿಕ ಮಳೆಯಿಂದ ಕಾಳು ಬೂಷ್ಟು'],
    hi: ['देर से बुवाई में तना मक्खी', 'बेमौसम बारिश से दाने में फफूंद'],
    te: ['ఆలస్యపు విత్తనంలో మొవ్వ ఈగ', 'అకాల వర్షాలకు గింజ బూజు'],
  },
  bajra: {
    en: ['Downy mildew', 'Bird damage at maturity'],
    kn: ['ತುಪ್ಪಳ ಬೂಷ್ಟು ರೋಗ', 'ಬಲಿತ ಹಂತದಲ್ಲಿ ಪಕ್ಷಿಗಳ ಹಾನಿ'],
    hi: ['मृदुरोमिल आसिता रोग', 'पकने पर पक्षियों से नुकसान'],
    te: ['బూజు తెగులు', 'పంట పక్వ దశలో పక్షుల నష్టం'],
  },
  greengram: {
    en: ['Yellow mosaic virus', 'Pod shattering if harvest delayed'],
    kn: ['ಹಳದಿ ನಂಜು ರೋಗ', 'ಕೊಯ್ಲು ತಡವಾದರೆ ಕಾಯಿ ಸಿಡಿಯುವುದು'],
    hi: ['पीला मोज़ेक रोग', 'कटाई में देरी से फलियों का चटकना'],
    te: ['పసుపు మొజాయిక్ తెగులు', 'కోత ఆలస్యమైతే కాయలు పగలడం'],
  },
  blackgram: {
    en: ['Powdery mildew', 'Yellow mosaic virus'],
    kn: ['ಬೂದಿ ರೋಗ', 'ಹಳದಿ ನಂಜು ರೋಗ'],
    hi: ['चूर्णिल आसिता रोग', 'पीला मोज़ेक रोग'],
    te: ['బూడిద తెగులు', 'పసుపు మొజాయిక్ తెగులు'],
  },
  chickpea: {
    en: ['Wilt disease', 'Pod borer'],
    kn: ['ಸೊರಗು ರೋಗ', 'ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು'],
    hi: ['उकठा रोग', 'फली छेदक कीट'],
    te: ['ఎండు తెగులు', 'శనగపచ్చ పురుగు'],
  },
  soybean: {
    en: ['Girdle beetle', 'Excess rain during harvest'],
    kn: ['ಕಾಂಡ ಕೊರೆಯುವ ಹುಳು', 'ಕೊಯ್ಲು ಸಮಯದಲ್ಲಿ ಅತಿ ಮಳೆ'],
    hi: ['चक्र भृंग कीट', 'कटाई के समय अधिक बारिश'],
    te: ['రింగు పురుగు', 'కోత సమయంలో అధిక వర్షం'],
  },
  cotton: {
    en: ['Pink bollworm', 'Sucking pests'],
    kn: ['ಗುಲಾಬಿ ಕಾಯಿಕೊರಕ ಹುಳು', 'ರಸ ಹೀರುವ ಕೀಟಗಳು'],
    hi: ['गुलाबी सुंडी', 'रस चूसने वाले कीट'],
    te: ['గులాబీ రంగు పురుగు', 'రసం పీల్చు పురుగులు'],
  },
  sunflower: {
    en: ['Head borer', 'Poor pollination without bees'],
    kn: ['ಹೂವು ಕೊರೆಯುವ ಹುಳು', 'ಜೇನುನೊಣಗಳ ಕೊರತೆಯಿಂದ ಕಡಿಮೆ ಪರಾಗಸ್ಪರ್ಶ'],
    hi: ['मुंडक छेदक कीट', 'मधुमक्खियों के बिना कम परागण'],
    te: ['పువ్వు తొలుచు పురుగు', 'తేనెటీగలు లేకపోతే తక్కువ ఫలదీకరణం'],
  },
  tomato: {
    en: ['Market price swings', 'Early blight and leaf curl virus'],
    kn: ['ಮಾರುಕಟ್ಟೆ ಬೆಲೆ ಏರಿಳಿತ', 'ಅಂಗಮಾರಿ ಮತ್ತು ಎಲೆ ಮುರುಟು ರೋಗ'],
    hi: ['बाजार भाव में उतार-चढ़ाव', 'झुलसा और पत्ता मरोड़ रोग'],
    te: ['ధరల హెచ్చుతగ్గులు', 'ఆకుమాడు మరియు ఆకుముడత తెగులు'],
  },
  onion: {
    en: ['Purple blotch', 'Storage rot and price swings'],
    kn: ['ನೇರಳೆ ಚುಕ್ಕೆ ರೋಗ', 'ಸಂಗ್ರಹಣೆ ಕೊಳೆ ಮತ್ತು ಬೆಲೆ ಏರಿಳಿತ'],
    hi: ['बैंगनी धब्बा रोग', 'भंडारण में सड़न और भाव में बदलाव'],
    te: ['ఊదా మచ్చ తెగులు', 'నిల్వలో కుళ్ళు మరియు ధరల మార్పులు'],
  },
  chilli: {
    en: ['Black thrips', 'Fruit rot'],
    kn: ['ಕಪ್ಪು ಥ್ರಿಪ್ಸ್ ನುಸಿ', 'ಕಾಯಿ ಕೊಳೆ ರೋಗ'],
    hi: ['काला थ्रिप्स कीट', 'फल सड़न रोग'],
    te: ['నల్ల తామర పురుగు', 'కాయకుళ్ళు తెగులు'],
  },
  turmeric: {
    en: ['Rhizome rot in poorly drained soil', 'High seed cost'],
    kn: ['ನೀರು ಬಸಿಯದ ಮಣ್ಣಿನಲ್ಲಿ ಗೆಡ್ಡೆ ಕೊಳೆ', 'ಬಿತ್ತನೆ ಗೆಡ್ಡೆ ವೆಚ್ಚ ಹೆಚ್ಚು'],
    hi: ['जलनिकासी न होने पर कंद सड़न', 'बीज कंद की ऊंची लागत'],
    te: ['నీరు నిలిచే నేలలో దుంప కుళ్ళు', 'విత్తన దుంపల ఖర్చు ఎక్కువ'],
  },
  ginger: {
    en: ['Soft rot', 'High working capital'],
    kn: ['ಮೆದು ಕೊಳೆ ರೋಗ', 'ಹೆಚ್ಚಿನ ಬಂಡವಾಳ ಅವಶ್ಯಕತೆ'],
    hi: ['मृदु सड़न रोग', 'अधिक पूंजी की जरूरत'],
    te: ['మెత్తని కుళ్ళు తెగులు', 'పెట్టుబడి అవసరం ఎక్కువ'],
  },
  banana: {
    en: ['Wind lodging', 'Leaf spot and wilt'],
    kn: ['ಗಾಳಿಗೆ ಗಿಡ ಬೀಳುವುದು', 'ಎಲೆ ಚುಕ್ಕೆ ಮತ್ತು ಸೊರಗು ರೋಗ'],
    hi: ['तेज हवा से गिरना', 'पत्ती धब्बा और पनामा उकठा'],
    te: ['గాలికి పడిపోవడం', 'ఆకుమచ్చ మరియు ఎండు తెగులు'],
  },
  coconut: {
    en: ['Rhinoceros beetle', '4–5 year wait for new trees'],
    kn: ['ಕಪ್ಪು ಗೊಂಡೆ ಹುಳು', 'ಹೊಸ ಸಸಿ ಫಸಲಿಗೆ 4–5 ವರ್ಷ ಸಮಯ'],
    hi: ['गैंडा भृंग कीट', 'नए पौधों से फल मिलने में 4–5 साल'],
    te: ['కొమ్ము పురుగు', 'కొత్త మొక్కల దిగుబడికి 4–5 ఏళ్లు'],
  },
  arecanut: {
    en: ['Fruit rot (Koleroga)', 'Yellow leaf disease'],
    kn: ['ಕೊಳೆ ರೋಗ', 'ಹಳದಿ ಎಲೆ ರೋಗ'],
    hi: ['फल सड़न (कोलेरोगा)', 'पीली पत्ती रोग'],
    te: ['కాయకుళ్ళు తెగులు', 'పసుపు ఆకు తెగులు'],
  },
  mango: {
    en: ['Hoppers and powdery mildew', 'Alternate bearing'],
    kn: ['ಜಿಗಿಹುಳು ಮತ್ತು ಬೂದಿ ರೋಗ', 'ಒಂದು ವರ್ಷ ಬಿಟ್ಟು ಫಸಲು'],
    hi: ['भुनगा और चूर्णिल आसिता', 'एक वर्ष छोड़कर फल आना'],
    te: ['తేనెమంచు పురుగు మరియు బూడిద తెగులు', 'ఒక ఏడాది విడిచి కాపు'],
  },
  sesame: {
    en: ['Phyllody disease', 'Waterlogging sensitivity'],
    kn: ['ಹಸಿರು ಹೂವು ರೋಗ', 'ನೀರು ನಿಂತರೆ ಹಾನಿ'],
    hi: ['फिल्लोडी रोग', 'जलभराव से नुकसान'],
    te: ['వెర్రి తెగులు', 'నీరు నిలిస్తే పంట నష్టం'],
  },
  mustard: {
    en: ['Aphids in cloudy winter', 'Frost at pod stage'],
    kn: ['ಮೋಡ ಕವಿದ ಚಳಿಗಾಲದಲ್ಲಿ ಹೇನು ಬಾಧೆ', 'ಹಿಮದಿಂದ ಕಾಯಿಗೆ ಹಾನಿ'],
    hi: ['बादल रहने पर माहू कीट', 'पाले से फली को नुकसान'],
    te: ['మబ్బు వాతావరణంలో పేనుబంక', 'చలికి కాయల నష్టం'],
  },
  wheat: {
    en: ['Heat stress at grain fill', 'Yellow rust'],
    kn: ['ಕಾಳು ಕಟ್ಟುವಾಗ ಬಿಸಿಲಿನ ಒತ್ತಡ', 'ಹಳದಿ ತುಕ್ಕು ರೋಗ'],
    hi: ['दाने भरते समय तेज गर्मी', 'पीला रतुआ रोग'],
    te: ['గింజ దశలో ఎండ తీవ్రత', 'పసుపు తుప్పు తెగులు'],
  },
  horsegram: {
    en: ['Limited market depth outside local mandis'],
    kn: ['ಸ್ಥಳೀಯ ಮಾರುಕಟ್ಟೆ ಬಿಟ್ಟರೆ ಬೇಡಿಕೆ ಕಡಿಮೆ'],
    hi: ['स्थानीय मंडी के बाहर सीमित मांग'],
    te: ['స్థానిక మార్కెట్ వెలుపల తక్కువ డిమాండ్'],
  },
  foxtail_millet: {
    en: ['Bird damage', 'Needs de-hulling unit for retail'],
    kn: ['ಪಕ್ಷಿಗಳ ಹಾನಿ', 'ನೇರ ಮಾರಾಟಕ್ಕೆ ಹೊಟ್ಟು ತೆಗೆಯುವ ಯಂತ್ರ ಅಗತ್ಯ'],
    hi: ['पक्षियों से नुकसान', 'खुदरा बिक्री के लिए छिलका उतारने की मिल जरूरी'],
    te: ['పక్షుల నష్టం', 'నేరుగా అమ్మకానికి మిల్లింగ్ అవసరం'],
  },
  castor: {
    en: ['Semilooper pest', 'Gray mold in humid weather'],
    kn: ['ಕೊಂಬು ಹುಳು ಬಾಧೆ', 'ತೇವಾಂಶದಲ್ಲಿ ಬೂದು ಬೂಷ್ಟು'],
    hi: ['अर्धकुंडलक इल्ली', 'नमी में भूरी फफूंद'],
    te: ['సెమీలూపర్ పురుగు', 'తేమలో బూడిద బూజు'],
  },
  pomegranate: {
    en: ['Bacterial blight', 'Strict pruning and drip needed'],
    kn: ['ದುಂಡಾಣು ಅಂಗಮಾರಿ ರೋಗ', 'ಸರಿಯಾದ ಕಟಾವು ಮತ್ತು ಹನಿ ನೀರಾವರಿ ಅಗತ್ಯ'],
    hi: ['तेल्या (जीवाणु झुलसा) रोग', 'नियमित छंटाई और ड्रिप सिंचाई जरूरी'],
    te: ['మచ్చ తెగులు', 'సరైన కత్తిరింపు మరియు డ్రిప్ అవసరం'],
  },
  melia_dubia: {
    en: ['5–7 year timber wait', 'Buyer contract needed before planting'],
    kn: ['ಮರ ಕೊಯ್ಲಿಗೆ 5–7 ವರ್ಷ ಕಾಯಬೇಕು', 'ನೆಡುವ ಮೊದಲು ಖರೀದಿದಾರರ ಒಪ್ಪಂದ ಅಗತ್ಯ'],
    hi: ['लकड़ी कटाई में 5–7 साल लगते हैं', 'रोपण से पहले खरीदार अनुबंध जरूरी'],
    te: ['కలప కోతకు 5–7 ఏళ్లు పడుతుంది', 'నాటే ముందే కొనుగోలుదారు ఒప్పందం అవసరం'],
  },
  lemon_grass: {
    en: ['Needs nearby oil distillation unit', 'Buyer agreement advised'],
    kn: ['ಹತ್ತಿರದ ಎಣ್ಣೆ ಬಟ್ಟಿ ಘಟಕ ಅಗತ್ಯ', 'ಖರೀದಿದಾರರ ಒಪ್ಪಂದ ಸೂಕ್ತ'],
    hi: ['नजदीकी तेल आसवन इकाई जरूरी', 'खरीदार से पहले समझौता बेहतर'],
    te: ['దగ్గరలో నూనె తీసే యూనిట్ అవసరం', 'కొనుగోలు ఒప్పందం మంచిది'],
  },
};

const CROP_SOURCE_BASE: Record<string, Record<Base4Lang, string>> = {
  ragi: {
    en: 'ICAR-IIMR & UAS Bengaluru (Indicative Baseline)',
    kn: 'ICAR-IIMR ಮತ್ತು UAS ಬೆಂಗಳೂರು (ಸೂಚಕ ಆಧಾರ)',
    hi: 'ICAR-IIMR और UAS बेंगलुरु (सांकेतिक आधार)',
    te: 'ICAR-IIMR మరియు UAS బెంగళూరు (సೂచిక ఆధారం)',
  },
  default: {
    en: 'ICAR / Agricultural University Baseline (Indicative)',
    kn: 'ICAR / ಕೃಷಿ ವಿಶ್ವವಿದ್ಯಾಲಯದ ಆಧಾರ (ಸೂಚಕ)',
    hi: 'ICAR / कृषि विश्वविद्यालय का सांकेतिक आधार',
    te: 'ICAR / వ్యవసాయ విశ్వవిద్యాలయ సూచిక ఆధారం',
  },
};

const SCHEMES_BASE: Record<
  string,
  {
    name: Record<Base4Lang, string>;
    state: Record<Base4Lang, string>;
    eligibilitySummary: Record<Base4Lang, string>;
    missingInfoHint: Record<Base4Lang, string>;
    category: Record<Base4Lang, string>;
  }
> = {
  'pm-kisan': {
    name: {
      en: 'PM-KISAN',
      kn: 'PM-KISAN (ಪ್ರಧಾನ ಮಂತ್ರಿ ಕಿಸಾನ್ ಸಮ್ಮಾನ್ ನಿಧಿ)',
      hi: 'PM-KISAN (प्रधानमंत्री किसान सम्मान निधि)',
      te: 'PM-KISAN (ప్రధానమంత్రి కిసాన్ సమ్మాన్ నిధి)',
    },
    state: { en: 'All India', kn: 'ಅಖಿಲ ಭಾರತ', hi: 'अखिल भारतीय', te: 'అఖిల భారతదేశం' },
    eligibilitySummary: {
      en: 'Landholding farmer families with cultivable land records (subject to exclusion criteria).',
      kn: 'ಸಾಗುವಳಿ ಭೂ ದಾಖಲೆ ಹೊಂದಿರುವ ರೈತ ಕುಟುಂಬಗಳು (ಅರ್ಹತಾ ನಿಯಮಗಳಿಗೆ ಒಳಪಟ್ಟಂತೆ).',
      hi: 'खेती योग्य भूमि रिकॉर्ड वाले किसान परिवार (पात्रता शर्तों के अनुसार)।',
      te: 'సాగు భూమి రికార్డులు కలిగిన రైతు కుటుంబాలు (అర్హత నిబంధనలకు లోబడి).',
    },
    missingInfoHint: {
      en: 'Requires Aadhaar-linked bank account and state land record entry.',
      kn: 'ಆಧಾರ್ ಜೋಡಿಸಿದ ಬ್ಯಾಂಕ್ ಖಾತೆ ಮತ್ತು ರಾಜ್ಯ ಭೂ ದಾಖಲೆ ಅಗತ್ಯ.',
      hi: 'आधार से जुड़ा बैंक खाता और राज्य भूमि रिकॉर्ड दर्ज होना जरूरी है।',
      te: 'ఆధార్ అనుసంధాన బ్యాంకు ఖాతా మరియు రాష్ట్ర భూమి రికార్డు అవసరం.',
    },
    category: { en: 'Income Support', kn: 'ಆದಾಯ ಬೆಂಬಲ', hi: 'आय सहायता', te: 'ఆదాయ మద్దతు' },
  },
  pmfby: {
    name: {
      en: 'PMFBY (Crop Insurance)',
      kn: 'PMFBY (ಪ್ರಧಾನ ಮಂತ್ರಿ ಫಸಲ್ ಬೀಮಾ ಯೋಜನೆ)',
      hi: 'PMFBY (प्रधानमंत्री फसल बीमा योजना)',
      te: 'PMFBY (ప్రధానమంత్రి ఫసల్ బీమా యోజన)',
    },
    state: { en: 'All India', kn: 'ಅಖಿಲ ಭಾರತ', hi: 'अखिल भारतीय', te: 'అఖిల భారతదేశం' },
    eligibilitySummary: {
      en: 'Both landowner cultivators and tenant or sharecropper farmers for notified crops.',
      kn: 'ಅಧಿಸೂಚಿತ ಬೆಳೆಗಳಿಗೆ ಭೂಮಾಲೀಕ ರೈತರು ಹಾಗೂ ಗುತ್ತಿಗೆ/ಪಾಲು ರೈತರು ಇಬ್ಬರಿಗೂ ಅನ್ವಯ.',
      hi: 'अधिसूचित फसलों के लिए भूमि मालिक और बटाईदार/पट्टेदार दोनों किसान पात्र हैं।',
      te: 'నోటిఫైడ్ పంటలకు భూయజమానులు మరియు కౌలు రైతులు ఇద్దరూ అర్హులు.',
    },
    missingInfoHint: {
      en: 'Check state cut-off dates and tenancy certificate rules before sowing.',
      kn: 'ಬಿತ್ತನೆಗೂ ಮುನ್ನ ರಾಜ್ಯದ ಕೊನೆಯ ದಿನಾಂಕ ಮತ್ತು ಗುತ್ತಿಗೆ ಪ್ರಮಾಣಪತ್ರ ನಿಯಮ ಪರಿಶೀಲಿಸಿ.',
      hi: 'बुवाई से पहले राज्य की अंतिम तिथि और पट्टा प्रमाणपत्र नियम देखें।',
      te: 'విత్తే ముందు రాష్ట్ర గడువు తేదీ మరియు కౌలు ధృవీకరణ నియమాలు చూడండి.',
    },
    category: { en: 'Crop Insurance', kn: 'ಬೆಳೆ ವಿಮೆ', hi: 'फसल बीमा', te: 'పంట బీమా' },
  },
  shc: {
    name: {
      en: 'Soil Health Card (SHC)',
      kn: 'ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಕಾರ್ಡ್ (SHC) ಯೋಜನೆ',
      hi: 'मृदा स्वास्थ्य कार्ड (SHC) योजना',
      te: 'భూసార ఆరోగ్య కార్డు (SHC) పథకం',
    },
    state: { en: 'All India', kn: 'ಅಖಿಲ ಭಾರತ', hi: 'अखिल भारतीय', te: 'అఖిల భారతదేశం' },
    eligibilitySummary: {
      en: 'Free soil sample testing at district labs for NPK, pH, EC and micronutrients.',
      kn: 'ಜಿಲ್ಲಾ ಮಣ್ಣು ಪರೀಕ್ಷಾ ಕೇಂದ್ರಗಳಲ್ಲಿ NPK, pH, EC ಮತ್ತು ಸೂಕ್ಷ್ಮ ಪೋಷಕಾಂಶಗಳ ಉಚಿತ ಪರೀಕ್ಷೆ.',
      hi: 'जिला प्रयोगशालाओं में NPK, pH, EC और सूक्ष्म पोषक तत्वों की मुफ्त मिट्टी जांच।',
      te: 'జిల్లా ప్రయోగశాలల్లో NPK, pH, EC మరియు సూక్ష్మ పోషకాల ఉచిత భూసార పరీక్ష.',
    },
    missingInfoHint: {
      en: 'Enter your Soil Health Card lab values in VanaMitra Soil Care for tracking.',
      kn: 'ಪರಿಶೀಲನೆಗಾಗಿ ನಿಮ್ಮ SHC ಲ್ಯಾಬ್ ಮೌಲ್ಯಗಳನ್ನು VanaMitra ಮಣ್ಣಿನ ವಿಭಾಗದಲ್ಲಿ ದಾಖಲಿಸಿ.',
      hi: 'ट्रैकिंग के लिए अपने SHC लैब मान VanaMitra मिट्टी जांच में दर्ज करें।',
      te: 'ట్రాకింగ్ కోసం మీ SHC ల్యాబ్ విలువలను VanaMitra భూసార విభాగంలో నమోదు చేయండి.',
    },
    category: { en: 'Soil Testing', kn: 'ಮಣ್ಣು ಪರೀಕ್ಷೆ', hi: 'मिट्टी परीक्षण', te: 'భూసార పరీక్ష' },
  },
  pmksy: {
    name: {
      en: 'PMKSY (Micro Irrigation)',
      kn: 'PMKSY — ಪ್ರತಿ ಹನಿಗೂ ಹೆಚ್ಚು ಬೆಳೆ (ಹನಿ ನೀರಾವರಿ)',
      hi: 'PMKSY — प्रति बूंद अधिक फसल (सूक्ष्म सिंचाई)',
      te: 'PMKSY — ప్రతి చుక్కకు అధిక పంట (సూక్ష్మ నీటిపారుదల)',
    },
    state: { en: 'All India', kn: 'ಅಖಿಲ ಭಾರತ', hi: 'अखिल भारतीय', te: 'అఖిల భారతదేశం' },
    eligibilitySummary: {
      en: 'Subsidy assistance on drip and sprinkler systems via state agriculture departments.',
      kn: 'ರಾಜ್ಯ ಕೃಷಿ/ತೋಟಗಾರಿಕೆ ಇಲಾಖೆ ಮೂಲಕ ಹನಿ ಮತ್ತು ತುಂತುರು ನೀರಾವರಿಗೆ ಸಹಾಯಧನ.',
      hi: 'राज्य कृषि/बागवानी विभाग के माध्यम से ड्रिप और स्प्रिंकलर सिंचाई पर सब्सिडी।',
      te: 'రాష్ట్ర వ్యవసాయ/ఉద్యాన శాఖల ద్వారా డ్రిప్ మరియు స్ప్రింక్లర్ పై రాయితీ.',
    },
    missingInfoHint: {
      en: 'Verify state subsidy limit before purchasing equipment.',
      kn: 'ಸಲಕರಣೆ ಖರೀದಿಸುವ ಮೊದಲು ನಿಮ್ಮ ರಾಜ್ಯದ ಸಹಾಯಧನ ಮಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ.',
      hi: 'उपकरण खरीदने से पहले अपने राज्य की सब्सिडी सीमा जांचें।',
      te: 'పరికరాలు కొనే ముందు మీ రాష్ట్ర రాయితీ పరిమితిని తనిఖీ చేయండి.',
    },
    category: { en: 'Irrigation Subsidy', kn: 'ನೀರಾವರಿ ಸಹಾಯಧನ', hi: 'सिंचाई सब्सिडी', te: 'నీటిపారుదల రాయితీ' },
  },
  'raitha-siri': {
    name: {
      en: 'Karnataka Millet Incentive',
      kn: 'ಕರ್ನಾಟಕ ರೈತ ಸಿರಿ (ಸಿರಿಧಾನ್ಯ ಪ್ರೋತ್ಸಾಹ ಧನ)',
      hi: 'कर्नाटक रैयत सिरी (मोटा अनाज प्रोत्साहन)',
      te: 'కర్ణాటక రైత సిరి (చిరుధాన్యాల ప్రోత్ಸಾಹకం)',
    },
    state: { en: 'Karnataka', kn: 'ಕರ್ನಾಟಕ', hi: 'कर्नाटक', te: 'కర్ణాటక' },
    eligibilitySummary: {
      en: 'Incentive support for Karnataka farmers growing minor millets such as Ragi and Foxtail Millet.',
      kn: 'ರಾಗಿ, ನವಣೆ, ಸಾಮೆ ಮುಂತಾದ ಸಿರಿಧಾನ್ಯ ಬೆಳೆಯುವ ಕರ್ನಾಟಕ ರೈತರಿಗೆ ಪ್ರೋತ್ಸಾಹ ಧನ.',
      hi: 'रागी और कंगनी जैसे मोटे अनाज उगाने वाले कर्नाटक के किसानों के लिए प्रोत्साहन।',
      te: 'రాగులు, కొర్రలు వంటి చిరుధాన్యాలు పండించే కర్ణాటక రైతులకు ప్రోత్ಸಾಹకం.',
    },
    missingInfoHint: {
      en: 'Enroll via Karnataka FRUITS portal with local agriculture office.',
      kn: 'ಸ್ಥಳೀಯ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರದ ಮೂಲಕ ಕರ್ನಾಟಕ FRUITS ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ನೋಂದಾಯಿಸಿ.',
      hi: 'स्थानीय कृषि केंद्र से कर्नाटक FRUITS पोर्टल पर पंजीकरण करें।',
      te: 'స్థానిక వ్యవసాయ కేంద్రం ద్వారా కర్ణాటక FRUITS పోర్టల్‌లో నమోదు చేసుకోండి.',
    },
    category: { en: 'State Crop Incentive', kn: 'ರಾಜ್ಯ ಬೆಳೆ ಪ್ರೋತ್ಸಾಹ', hi: 'राज्य फसल प्रोत्साहन', te: 'రాష్ట్ర పంట ప్రోత్ಸాహకం' },
  },
  enam: {
    name: {
      en: 'e-NAM (National Agriculture Market)',
      kn: 'e-NAM (ರಾಷ್ಟ್ರೀಯ ಕೃಷಿ ಮಾರುಕಟ್ಟೆ)',
      hi: 'e-NAM (राष्ट्रीय कृषि बाजार)',
      te: 'e-NAM (జాతీయ వ్యవసాయ మార్కెట్)',
    },
    state: { en: 'All India', kn: 'ಅಖಿಲ ಭಾರತ', hi: 'अखिल भारतीय', te: 'అఖిల భారతదేశం' },
    eligibilitySummary: {
      en: 'Online transparent bidding across linked APMC mandis.',
      kn: 'ಸಂಪರ್ಕಿತ APMC ಮಂಡಿಗಳಲ್ಲಿ ಆನ್‌ಲೈನ್ ಪಾರದರ್ಶಕ ಹರಾಜು ವ್ಯವಸ್ಥೆ.',
      hi: 'जुड़ी हुई APMC मंडियों में पारदर्शी ऑनलाइन बोली प्रक्रिया।',
      te: 'అనుసంధానించబడిన APMC మార్కెట్లలో పారదర్శక ఆన్‌లైన్ వేలం.',
    },
    missingInfoHint: {
      en: 'Register with local APMC mandi desk for lot trading.',
      kn: 'ಮಾರಾಟಕ್ಕೆ ಸ್ಥಳೀಯ APMC ಮಂಡಿ ಕೌಂಟರ್‌ನಲ್ಲಿ ನೋಂದಾಯಿಸಿ.',
      hi: 'फसल बिक्री के लिए स्थानीय APMC मंडी डेस्क पर पंजीकरण करें।',
      te: 'విక్రయం కోసం స్థానిక APMC మండి డెస్క్ వద్ద నమోదు చేసుకోండి.',
    },
    category: { en: 'Market Access', kn: 'ಮಾರುಕಟ್ಟೆ ಪ್ರವೇಶ', hi: 'बाजार पहुंच', te: 'మార్కెట్ సదుపాయం' },
  },
};

const MSP_BASE: Array<{
  cropId: string;
  crop: Record<Base4Lang, string>;
  season: Record<Base4Lang, string>;
  source: Record<Base4Lang, string>;
}> = [
  {
    cropId: 'paddy',
    crop: { en: 'Paddy (Common)', kn: 'ಭತ್ತ (ಸಾಮಾನ್ಯ)', hi: 'धान (सामान्य)', te: 'వరి (సాధారణ)' },
    season: { en: 'Kharif 2024-25', kn: 'ಮುಂಗಾರು 2024-25', hi: 'खरीफ 2024-25', te: 'ఖరీఫ్ 2024-25' },
    source: { en: 'Ministry of Agriculture MSP', kn: 'ಕೃಷಿ ಸಚಿವಾಲಯದ MSP', hi: 'कृषि मंत्रालय का MSP', te: 'వ్యవసాయ మంత్రిత్వ శాఖ MSP' },
  },
  {
    cropId: 'ragi',
    crop: { en: 'Finger Millet (Ragi)', kn: 'ರಾಗಿ', hi: 'रागी (मडुआ)', te: 'రాగులు' },
    season: { en: 'Kharif 2024-25', kn: 'ಮುಂಗಾರು 2024-25', hi: 'खरीफ 2024-25', te: 'ఖరీఫ్ 2024-25' },
    source: { en: 'Ministry of Agriculture MSP', kn: 'ಕೃಷಿ ಸಚಿವಾಲಯದ MSP', hi: 'कृषि मंत्रालय का MSP', te: 'వ్యవసాయ మంత్రిత్వ శాఖ MSP' },
  },
  {
    cropId: 'jowar',
    crop: { en: 'Sorghum (Jowar)', kn: 'ಜೋಳ (ಹೈಬ್ರಿಡ್)', hi: 'ज्वार (हाइब्रिड)', te: 'జొన్నలు (హైబ్రిడ్)' },
    season: { en: 'Kharif 2024-25', kn: 'ಮುಂಗಾರು 2024-25', hi: 'खरीफ 2024-25', te: 'ఖరీఫ్ 2024-25' },
    source: { en: 'Ministry of Agriculture MSP', kn: 'ಕೃಷಿ ಸಚಿವಾಲಯದ MSP', hi: 'कृषि मंत्रालय का MSP', te: 'వ్యవసాయ మంత్రిత్వ శాఖ MSP' },
  },
  {
    cropId: 'maize',
    crop: { en: 'Maize', kn: 'ಮೆಕ್ಕೆಜೋಳ', hi: 'मक्का', te: 'మొక్కజొన్న' },
    season: { en: 'Kharif 2024-25', kn: 'ಮುಂಗಾರು 2024-25', hi: 'खरीफ 2024-25', te: 'ఖరీఫ్ 2024-25' },
    source: { en: 'Ministry of Agriculture MSP', kn: 'ಕೃಷಿ ಸಚಿವಾಲಯದ MSP', hi: 'कृषि मंत्रालय का MSP', te: 'వ్యవసాయ మంత్రిత్వ శాఖ MSP' },
  },
  {
    cropId: 'tur_pigeonpea',
    crop: { en: 'Pigeon Pea (Tur)', kn: 'ತೊಗರಿ', hi: 'अरहर (तुअर)', te: 'కందులు' },
    season: { en: 'Kharif 2024-25', kn: 'ಮುಂಗಾರು 2024-25', hi: 'खरीफ 2024-25', te: 'ఖరీఫ్ 2024-25' },
    source: { en: 'Ministry of Agriculture MSP', kn: 'ಕೃಷಿ ಸಚಿವಾಲಯದ MSP', hi: 'कृषि मंत्रालय का MSP', te: 'వ్యవసాయ మంత్రిత్వ శాఖ MSP' },
  },
  {
    cropId: 'groundnut',
    crop: { en: 'Groundnut', kn: 'ಶೇಂಗಾ', hi: 'मूंगफली', te: 'వేరుశెనగ' },
    season: { en: 'Kharif 2024-25', kn: 'ಮುಂಗಾರು 2024-25', hi: 'खरीफ 2024-25', te: 'ఖరీఫ్ 2024-25' },
    source: { en: 'Ministry of Agriculture MSP', kn: 'ಕೃಷಿ ಸಚಿವಾಲಯದ MSP', hi: 'कृषि मंत्रालय का MSP', te: 'వ్యవసాయ మంత్రిత్వ శాఖ MSP' },
  },
  {
    cropId: 'cotton',
    crop: { en: 'Cotton (Medium Staple)', kn: 'ಹತ್ತಿ (ಮಧ್ಯಮ ಎಳೆ)', hi: 'कपास (मध्यम रेशा)', te: 'పత్తి (మధ్యస్థ రకం)' },
    season: { en: 'Kharif 2024-25', kn: 'ಮುಂಗಾರು 2024-25', hi: 'खरीफ 2024-25', te: 'ఖరీఫ్ 2024-25' },
    source: { en: 'Ministry of Agriculture MSP', kn: 'ಕೃಷಿ ಸಚಿವಾಲಯದ MSP', hi: 'कृषि मंत्रालय का MSP', te: 'వ్యవసాయ మంత్రిత్వ శాఖ MSP' },
  },
];

const TERMINOLOGY_BASE: Record<
  string,
  { term: Record<Base4Lang, string>; note: Record<Base4Lang, string> }
> = {
  t1: {
    term: {
      en: 'Gunta',
      kn: 'ಗುಂಟೆ (1 ಎಕರೆ = 40 ಗುಂಟೆ)',
      hi: 'गुंठा (40 गुंठा = 1 एकड़)',
      te: 'గుంట (40 గుంటలు = 1 ఎకరం)',
    },
    note: {
      en: 'Standard South and West India land area unit',
      kn: 'ದಕ್ಷಿಣ ಮತ್ತು ಪಶ್ಚಿಮ ಭಾರತದ ಸಾಮಾನ್ಯ ಜಮೀನು ಅಳತೆ ಘಟಕ',
      hi: 'दक्षिण और पश्चिम भारत की सामान्य भूमि माप इकाई',
      te: 'దక్షిణ మరియు పశ్చిమ భారత సాధారణ భూమి కొలత',
    },
  },
  t2: {
    term: {
      en: 'Quintal',
      kn: 'ಕ್ವಿಂಟಾಲ್ (100 ಕೆ.ಜಿ)',
      hi: 'क्विंटल (100 किग्रा)',
      te: 'క్వింటాల్ (100 కిలోలు)',
    },
    note: {
      en: 'Standard mandi weight unit = 100 kg',
      kn: 'ಮಂಡಿಯ ಸಾಮಾನ್ಯ ತೂಕದ ಘಟಕ = 100 kg',
      hi: 'मंडी की मानक तौल इकाई = 100 kg',
      te: 'మండి సాధారణ తూకం ప్రమాణం = 100 kg',
    },
  },
  t3: {
    term: {
      en: 'Crop-Share Lease',
      kn: 'ಬೆಳೆ ಪಾಲು ಒಪ್ಪಂದ',
      hi: 'बटाई / फसल हिस्सेदारी',
      te: 'కౌలు / పంట వాటా',
    },
    note: {
      en: 'Never alter financial shares in AI translation',
      kn: 'AI ಭಾಷಾಂತರದಲ್ಲಿ ಹಣ ಅಥವಾ ಪಾಲು ಅಂಕಿಗಳನ್ನು ಬದಲಾಯಿಸುವುದಿಲ್ಲ',
      hi: 'AI अनुवाद में पैसों या हिस्सेदारी की संख्या कभी नहीं बदली जाती',
      te: 'AI అనువాదంలో డబ్బు లేదా వాటా సంఖ్యలను ఎప్పటికీ మార్చము',
    },
  },
  t4: {
    term: {
      en: 'Soil Health Card',
      kn: 'ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಕಾರ್ಡ್',
      hi: 'मृदा स्वास्थ्य कार्ड',
      te: 'భూసార పరీక్ష కార్డు',
    },
    note: {
      en: 'Lab soil fertility record',
      kn: 'ಪ್ರಯೋಗಾಲಯದ ಮಣ್ಣಿನ ಫಲವತ್ತತೆ ವರದಿ',
      hi: 'प्रयोगशाला की मिट्टी उर्वरता रिपोर्ट',
      te: 'ప్రయోగశాల భూసార నివేదిక',
    },
  },
};

const KNOWLEDGE_DOCS_BASE: Record<
  string,
  {
    title: Record<Base4Lang, string>;
    institution: Record<Base4Lang, string>;
    crop: Record<Base4Lang, string>;
    region: Record<Base4Lang, string>;
    excerpt: Record<Base4Lang, string>;
  }
> = {
  kd1: {
    title: {
      en: 'ICAR Dryland Finger Millet (Ragi) Intercropping Practice',
      kn: 'ICAR ಒಣಭೂಮಿ ರಾಗಿ ಮಿಶ್ರಬೆಳೆ ಪದ್ಧತಿ',
      hi: 'ICAR असिंचित रागी अंतरफसल पद्धति',
      te: 'ICAR మెట్ట రాగుల అంతరపంట విధానం',
    },
    institution: {
      en: 'ICAR-IIMR & UAS Bengaluru',
      kn: 'ICAR-IIMR ಮತ್ತು UAS ಬೆಂಗಳೂರು',
      hi: 'ICAR-IIMR और UAS बेंगलुरु',
      te: 'ICAR-IIMR మరియు UAS బెంగళూరు',
    },
    crop: { en: 'Finger Millet (Ragi)', kn: 'ರಾಗಿ', hi: 'रागी', te: 'రాగులు' },
    region: {
      en: 'South Karnataka Plateau',
      kn: 'ದಕ್ಷಿಣ ಕರ್ನಾಟಕ ಪ್ರಸ್ಥಭೂಮಿ',
      hi: 'दक्षिणी कर्नाटक पठार',
      te: 'దక్షిణ కర్ణాటక పీఠభూమి',
    },
    excerpt: {
      en: 'Sow Ragi + Tur in 8:2 row ratio with onset of monsoon. Apply FYM 3 tonnes/acre before final ploughing. Avoid urea if heavy rain (>20mm) is expected in 48 hours.',
      kn: 'ಮಳೆ ಆರಂಭವಾದಾಗ 8:2 ಸಾಲಿನ ಅನುಪಾತದಲ್ಲಿ ರಾಗಿ + ತೊಗರಿ ಬಿತ್ತಿರಿ. ಕೊನೆಯ ಉಳುಮೆಗೆ ಮುನ್ನ ಎಕರೆಗೆ 3 ಟನ್ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಹಾಕಿ. 48 ಗಂಟೆಯಲ್ಲಿ ಭಾರೀ ಮಳೆ (>20mm) ನಿರೀಕ್ಷೆಯಿದ್ದರೆ ಯೂರಿಯಾ ಹಾಕಬೇಡಿ.',
      hi: 'मानसून शुरू होते ही 8:2 की कतार में रागी + अरहर बोएं। आखिरी जुताई से पहले प्रति एकड़ 3 टन गोबर की खाद डालें। अगले 48 घंटे में भारी बारिश (>20mm) की संभावना हो तो यूरिया न डालें।',
      te: 'వర్షాకాలం ప్రారంభంలో 8:2 వరుసల నిష్పత్తిలో రాగులు + కందులు విత్తండి. చివరి దుక్కికి ముందు ఎకరాకు 3 టన్నుల పశువుల ఎరువు వేయండి. 48 గంటల్లో భారీ వర్షం (>20mm) అంచనా ఉంటే యూరియా వేయవద్దు.',
    },
  },
  kd2: {
    title: {
      en: 'Safe Integrated Pest Management (IPM) & Label Compliance',
      kn: 'ಸುರಕ್ಷಿತ ಸಮಗ್ರ ಕೀಟ ನಿರ್ವಹಣೆ (IPM) ಮತ್ತು ಲೇಬಲ್ ನಿಯಮ',
      hi: 'सुरक्षित एकीकृत कीट प्रबंधन (IPM) और लेबल नियम',
      te: 'సురక్షిత సమగ్ర సస్యరక్షణ (IPM) మరియు లేబుల్ నియమాలు',
    },
    institution: {
      en: 'Plant Protection Directorate',
      kn: 'ಸಸ್ಯ ಸಂರಕ್ಷಣಾ ನಿರ್ದೇಶನಾಲಯ',
      hi: 'पौध संरक्षण निदेशालय',
      te: 'సస్యరక్షణ డైరెక్టరేట్',
    },
    crop: { en: 'All Crops', kn: 'ಎಲ್ಲಾ ಬೆಳೆಗಳು', hi: 'सभी फसलें', te: 'అన్ని పంటలు' },
    region: { en: 'All India', kn: 'ಅಖಿಲ ಭಾರತ', hi: 'अखिल भारतीय', te: 'అఖిల భారతదేశం' },
    excerpt: {
      en: 'Confirm pest identity at KVK or Kisan Call Centre (1800-180-1551) before spraying. Follow exact dosage printed on the approved label.',
      kn: 'ಸಿಂಪಡಣೆ ಮಾಡುವ ಮೊದಲು KVK ಅಥವಾ ಕಿಸಾನ್ ಕಾಲ್ ಸೆಂಟರ್ (1800-180-1551) ನಲ್ಲಿ ಕೀಟವನ್ನು ದೃಢೀಕರಿಸಿ. ಅನುಮೋದಿತ ಲೇಬಲ್‌ನಲ್ಲಿರುವ ನಿಖರ ಪ್ರಮಾಣವನ್ನೇ ಅನುಸರಿಸಿ.',
      hi: 'छिड़काव से पहले KVK या किसान कॉल सेंटर (1800-180-1551) पर कीट की पहचान पक्की करें। स्वीकृत लेबल पर लिखी सही मात्रा का ही उपयोग करें।',
      te: 'పిచికారీ చేసే ముందు KVK లేదా కిసాన్ కాల్ సెంటర్ (1800-180-1551) లో పురుగును నిర్ధారించండి. ఆమోదించిన లేబుల్‌పై ఉన్న మోతాదునే వాడండి.',
    },
  },
};

const DEMO_USERS_BASE: Record<string, Record<Base4Lang, string>> = {
  demo_farmer_landed: { en: 'Basavaraj Gowda', kn: 'ಬಸವರಾಜ ಗೌಡ', hi: 'बसवराज गौड़ा', te: 'బసవరాజ్ గౌడ' },
  demo_farmer_landless: { en: 'Ramesh Naik', kn: 'ರಮೇಶ್ ನಾಯ್ಕ್', hi: 'रमेश नाइक', te: 'రమేష్ నాయక్' },
  demo_landowner: { en: 'Meenakshi Deshpande', kn: 'ಮೀನಾಕ್ಷಿ ದೇಶಪಾಂಡೆ', hi: 'मीनाक्षी देशपांडे', te: 'మీనాక్షి దేశ్‌పాండే' },
  demo_company_user: { en: 'Arvind Kulkarni', kn: 'ಅರವಿಂದ್ ಕುಲಕರ್ಣಿ', hi: 'अरविंद कुलकर्णी', te: 'అరవింద్ కులకర్ణి' },
  demo_company_pending_user: { en: 'Suresh Patil', kn: 'ಸುರೇಶ್ ಪಾಟೀಲ್', hi: 'सुरेश पाटिल', te: 'సురేష్ పాటిల్' },
  demo_admin: { en: 'VanaMitra Operations Admin', kn: 'VanaMitra ಕಾರ್ಯಾಚರಣೆ ನಿರ್ವಾಹಕರು', hi: 'VanaMitra संचालन व्यवस्थापक', te: 'VanaMitra నిర్వహణ అడ్మిన్' },
};

const DEMO_PARCELS_BASE: Record<
  string,
  {
    name: Record<Base4Lang, string>;
    leasedFromMaskedLabel?: Record<Base4Lang, string>;
  }
> = {
  parcel_koppa_01: {
    name: { en: 'Koppa East Plot', kn: 'ಕೊಪ್ಪ ಪೂರ್ವ ಜಮೀನು', hi: 'कोप्पा पूर्वी प्लॉट', te: 'కొప్ప తూర్పు భూమి' },
  },
  parcel_byahatti_02: {
    name: { en: 'Byahatti Black Soil Block', kn: 'ಬ್ಯಾಹಟ್ಟಿ ಕಪ್ಪು ಮಣ್ಣಿನ ಜಮೀನು', hi: 'ब्याहट्टी काली मिट्टी भूखंड', te: 'బ్యాహట్టి నల్లరేగడి భూమి' },
  },
  parcel_sira_03: {
    name: { en: 'Sira Dryland Grove Plot', kn: 'ಸಿರಾ ಒಣಭೂಮಿ ತೋಟ', hi: 'सिरा असिंचित बाग़ भूखंड', te: 'సిరా మెట్ట తోట భూమి' },
  },
  parcel_maddur_leased_04: {
    name: { en: 'Besagarahalli Canal Block', kn: 'ಬೆಸಗರಹಳ್ಳಿ ಕಾಲುವೆ ಜಮೀನು', hi: 'बेसगरहल्ली नहर भूखंड', te: 'బెసగరహళ్లి కాలువ భూమి' },
    leasedFromMaskedLabel: {
      en: 'Leased from (Maddur Owner)',
      kn: 'ಗುತ್ತಿಗೆ ಪಡೆದದ್ದು (ಮದ್ದೂರು ಭೂಮಾಲೀಕರು)',
      hi: 'पट्टे पर लिया (मद्दूर भूमि मालिक)',
      te: 'కౌలుకు తీసుకున్నది (మద్దూరు యజమాని)',
    },
  },
};

const DEMO_COMPANIES_BASE: Record<
  string,
  {
    legalName: Record<Base4Lang, string>;
    tradeName: Record<Base4Lang, string>;
    entityType: Record<Base4Lang, string>;
    verificationNotes: Record<Base4Lang, string>;
    signatoryName: Record<Base4Lang, string>;
    signatoryDesignation: Record<Base4Lang, string>;
    registeredAddress: Record<Base4Lang, string>;
    activities: Record<Base4Lang, string[]>;
    acreageRange: Record<Base4Lang, string>;
    docLabels: Record<Base4Lang, string[]>;
  }
> = {
  comp_sahyadri_millet: {
    legalName: {
      en: 'Sahyadri Millet Foods Pvt Ltd',
      kn: 'ಸಹ್ಯಾದ್ರಿ ಮಿಲೆಟ್ ಫುಡ್ಸ್ ಪ್ರೈ. ಲಿ.',
      hi: 'सह्याद्रि मिलेट फूड्स प्रा. लि.',
      te: 'సహ్యాద్రి మిల్లెట్ ఫుడ్స్ ప్రై. లి.',
    },
    tradeName: {
      en: 'Sahyadri Millet Foods',
      kn: 'ಸಹ್ಯಾದ್ರಿ ಮಿಲೆಟ್ ಫುಡ್ಸ್',
      hi: 'सह्याद्रि मिलेट फूड्स',
      te: 'సహ్యాద్రి మిల్లెట్ ఫుడ్స్',
    },
    entityType: { en: 'Private Limited', kn: 'ಪ್ರೈವೇಟ್ ಲಿಮಿಟೆಡ್', hi: 'प्राइवेट लिमिटेड', te: 'ప్రైవేట్ లిమిಟెడ్' },
    verificationNotes: {
      en: 'Documents and format validated by admin.',
      kn: 'ದಾಖಲೆಗಳು ಮತ್ತು ವಿವರಗಳನ್ನು ನಿರ್ವಾಹಕರು ಪರಿಶೀಲಿಸಿದ್ದಾರೆ.',
      hi: 'दस्तावेज़ और विवरण व्यवस्थापक द्वारा सत्यापित।',
      te: 'పత్రాలు మరియు వివరాలను అడ్మిన్ ధృవీకరించారు.',
    },
    signatoryName: { en: 'Arvind Kulkarni', kn: 'ಅರವಿಂದ್ ಕುಲಕರ್ಣಿ', hi: 'अरविंद कुलकर्णी', te: 'అరవింద్ కులకర్ణి' },
    signatoryDesignation: { en: 'Head of Agri Procurement', kn: 'ಕೃಷಿ ಖರೀದಿ ಮುಖ್ಯಸ್ಥರು', hi: 'कृषि खरीद प्रमुख', te: 'వ్యవసాయ కొనుగోలు విభాగాధిపతి' },
    registeredAddress: {
      en: 'Industrial Area, Tumakuru, Karnataka 572104',
      kn: 'ಕೈಗಾರಿಕಾ ಪ್ರದೇಶ, ತುಮಕೂರು, ಕರ್ನಾಟಕ 572104',
      hi: 'औद्योगिक क्षेत्र, तुमकुरु, कर्नाटक 572104',
      te: 'పారిశ్రామిక వాడ, తుమకూరు, కర్ణాటక 572104',
    },
    activities: {
      en: ['Contract Farming', 'Produce Sourcing', 'Millets & Pulses Processing'],
      kn: ['ಒಪ್ಪಂದ ಕೃಷಿ', 'ಬೆಳೆ ಖರೀದಿ', 'ಸಿರಿಧಾನ್ಯ ಮತ್ತು ಬೇಳೆ ಸಂಸ್ಕರಣೆ'],
      hi: ['अनुबंध खेती', 'उपज खरीद', 'मोटा अनाज व दाल प्रसंस्करण'],
      te: ['కాంట్రాక్ట్ వ్యవసాయం', 'పంట కొనుగోలు', 'చిరుధాన్యాలు & పప్పుల ప్రాసెసింగ్'],
    },
    acreageRange: { en: '10–150 acres', kn: '10–150 ಎಕರೆ', hi: '10–150 एकड़', te: '10–150 ఎకరాలు' },
    docLabels: {
      en: ['GST & Incorporation Certificate'],
      kn: ['GST ಮತ್ತು ನೋಂದಣಿ ಪ್ರಮಾಣಪತ್ರ'],
      hi: ['GST और निगमन प्रमाणपत्र'],
      te: ['GST మరియు నమోదు ధృవీకరణ పత్రం'],
    },
  },
  comp_deccan_agro_pending: {
    legalName: {
      en: 'Deccan Green Plantations',
      kn: 'ಡೆಕ್ಕನ್ ಗ್ರೀನ್ ಪ್ಲಾಂಟೇಷನ್ಸ್',
      hi: 'डेक्कन ग्रीन प्लांटेशंस',
      te: 'దక్కన్ గ్రీన్ ప్లాంటేషన్స్',
    },
    tradeName: {
      en: 'Deccan Green Plantations',
      kn: 'ಡೆಕ್ಕನ್ ಗ್ರೀನ್ ಪ್ಲಾಂಟೇಷನ್ಸ್',
      hi: 'डेक्कन ग्रीन प्लांटेशंस',
      te: 'దక్కన్ గ్రీన్ ప్లాంటేషన్స్',
    },
    entityType: { en: 'Partnership Firm', kn: 'ಪಾಲುದಾರಿಕೆ ಸಂಸ್ಥೆ', hi: 'साझेदारी फर्म', te: 'భాగస్వామ్య సంస్థ' },
    verificationNotes: {
      en: 'Using standard email (accepted). Awaiting admin manual GST/MCA review.',
      kn: 'ಸಾಮಾನ್ಯ ಇಮೇಲ್ ಸ್ವೀಕರಿಸಲಾಗಿದೆ. ನಿರ್ವಾಹಕರ GST/MCA ಪರಿಶೀಲನೆಗೆ ಬಾಕಿಯಿದೆ.',
      hi: 'सामान्य ईमेल स्वीकृत है। व्यवस्थापक की GST/MCA जांच लंबित है।',
      te: 'సాధారణ ఇమెయిల్ ఆమోదించబడింది. అడ్మిన్ GST/MCA పరిశీలన పెండింగ్‌లో ఉంది.',
    },
    signatoryName: { en: 'Suresh Patil', kn: 'ಸುರೇಶ್ ಪಾಟೀಲ್', hi: 'सुरेश पाटिल', te: 'సురేష్ పాటిల్' },
    signatoryDesignation: { en: 'Designated Partner', kn: 'ನಿಯೋಜಿತ ಪಾಲುದಾರರು', hi: 'नामित साझेदार', te: 'నియమిత భాగస్వామి' },
    registeredAddress: {
      en: 'Gokul Road, Hubballi, Karnataka 580030',
      kn: 'ಗೋಕುಲ್ ರೋಡ್, ಹುಬ್ಬಳ್ಳಿ, ಕರ್ನಾಟಕ 580030',
      hi: 'गोकुल रोड, हुबली, कर्नाटक 580030',
      te: 'గోకుల్ రోడ్, హుబ్బళ్లి, కర్ణాటక 580030',
    },
    activities: {
      en: ['Plantations', 'Agroforestry', 'Land Leasing'],
      kn: ['ತೋಟಗಾರಿಕೆ', 'ಕೃಷಿ ಅರಣ್ಯ', 'ಭೂ ಗುತ್ತಿಗೆ'],
      hi: ['बागवानी', 'कृषि वानिकी', 'भूमि पट्टा'],
      te: ['తోటల పెంపకం', 'అటవీ వ్యవసాయం', 'భూమి కౌలు'],
    },
    acreageRange: { en: '5–50 acres', kn: '5–50 ಎಕರೆ', hi: '5–50 एकड़', te: '5–50 ఎకరాలు' },
    docLabels: {
      en: ['Firm Agreement & Signatory Letter'],
      kn: ['ಸಂಸ್ಥೆಯ ಒಪ್ಪಂದ ಮತ್ತು ಸಹಿ ಪತ್ರ'],
      hi: ['संस्था अनुबंध व हस्ताक्षर पत्र'],
      te: ['సంస్థ ఒప్పందం & సంతకం లేఖ'],
    },
  },
};

const DEMO_SOIL_BASE: Record<
  string,
  {
    soilClass: Record<Base4Lang, string>;
    texture: Record<Base4Lang, string>;
    moistureIndicator: Record<Base4Lang, string>;
    cracking: Record<Base4Lang, string>;
    colour: Record<Base4Lang, string>;
    organicMatterIndicator: Record<Base4Lang, string>;
    plainExplanation: Record<Base4Lang, string>;
    limitations: Record<Base4Lang, string[]>;
    regionalSource: Record<Base4Lang, string>;
    labName: Record<Base4Lang, string>;
    userEnteredNotes: Record<Base4Lang, string>;
    recommendation: Record<Base4Lang, string>;
  }
> = {
  soil_demo_01: {
    soilClass: { en: 'Red Sandy Loam', kn: 'ಕೆಂಪು ಮರಳು ಮಿಶ್ರಿತ ಗೋಡು ಮಣ್ಣು', hi: 'लाल बलुई दोमट मिट्टी', te: 'ఎర్ర ఇసుక గరప నేల' },
    texture: { en: 'Friable granular crumb with fine quartz grit', kn: 'ಪುಡಿಯಾಗುವ ಹರಳು ರಚನೆ ಮತ್ತು ಸಣ್ಣ ಮರಳು ಕಣಗಳು', hi: 'भुरभुरी दानेदार बनावट और बारीक रेत के कण', te: 'పొడిపొడిగా ఉండే మెత్తటి ఇసుక రేణువుల నేల' },
    moistureIndicator: { en: 'Slightly moist', kn: 'ಸ್ವಲ್ಪ ತೇವಾಂಶವಿದೆ', hi: 'हल्की नमी', te: 'కొద్దిగా తేమగా ఉంది' },
    cracking: { en: 'No surface cracking observed', kn: 'ಮೇಲ್ಮೈಯಲ್ಲಿ ಬಿರುಕುಗಳು ಕಂಡುಬಂದಿಲ್ಲ', hi: 'सतह पर कोई दरार नहीं दिखी', te: 'నేలపై పగుళ్లు కనిపించలేదు' },
    colour: { en: 'Reddish brown (iron-rich)', kn: 'ಕೆಂಪು ಕಂದು ಬಣ್ಣ (ಕಬ್ಬಿಣಾಂಶ ಸಮೃದ್ಧ)', hi: 'लालिमा लिए भूरा (आयरन युक्त)', te: 'ఎరుపు గోధుమ రంగు (ఇనుము సమృద్ధిగా)' },
    organicMatterIndicator: { en: 'Moderate-low; improves with organic mulch', kn: 'ಮಧ್ಯಮ-ಕಡಿಮೆ; ಸಾವಯವ ಹೊದಿಕೆಯಿಂದ ಸುಧಾರಿಸುತ್ತದೆ', hi: 'मध्यम से कम; जैविक खाद व पलवार से सुधरेगी', te: 'మధ్యస్థం నుండి తక్కువ; సేంద్రియ ఎరువుతో మెరుగుపడుతుంది' },
    plainExplanation: {
      en: 'Visual check shows well-drained red sandy loam suited to millets, pulses and groundnut. A photo cannot measure NPK or pH.',
      kn: 'ಚಿತ್ರ ಪರಿಶೀಲನೆಯಲ್ಲಿ ಸಿರಿಧಾನ್ಯ, ಬೇಳೆಕಾಳು ಮತ್ತು ಶೇಂಗಾಕ್ಕೆ ಸೂಕ್ತವಾದ ನೀರು ಬಸಿಯುವ ಕೆಂಪು ಗೋಡು ಮಣ್ಣು ಕಂಡಿದೆ. ಫೋಟೋದಿಂದ NPK ಅಥವಾ pH ಅಳೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ.',
      hi: 'तस्वीर की जांच में मोटे अनाज, दालों और मूंगफली के लिए उपयुक्त लाल दोमट मिट्टी दिखती है। फोटो से NPK या pH नहीं मापा जा सकता।',
      te: 'చిత్ర పరిశీలనలో చిరుధాన్యాలు, పప్పుధాన్యాలు, వేరుశెనగకు అనుకూలమైన ఎర్ర గరప నేల కనిపిస్తోంది. ఫోటో ద్వారా NPK లేదా pH కొలవలేము.',
    },
    limitations: {
      en: [
        'Visual estimate only — does not measure soil pH, nitrogen, phosphorus, or potassium.',
        'Confirm nutrients with a Soil Health Card lab test before heavy fertiliser spending.',
      ],
      kn: [
        'ಕೇವಲ ದೃಶ್ಯ ಅಂದಾಜು — ಮಣ್ಣಿನ pH, ಸಾರಜನಕ, ರಂಜಕ ಅಥವಾ ಪೊಟ್ಯಾಷ್ ಅಳೆಯುವುದಿಲ್ಲ.',
        'ಹೆಚ್ಚು ರಸಗೊಬ್ಬರ ಹಾಕುವ ಮುನ್ನ ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಕಾರ್ಡ್ ಲ್ಯಾಬ್ ಪರೀಕ್ಷೆಯಿಂದ ಖಚಿತಪಡಿಸಿ.',
      ],
      hi: [
        'यह केवल दृश्य अनुमान है — इससे मिट्टी का pH, नाइट्रोजन, फास्फोरस या पोटाश नहीं मापा जाता।',
        'अधिक खाद खरीदने से पहले मृदा स्वास्थ्य कार्ड लैब जांच से पुष्टि करें।',
      ],
      te: [
        'ఇది కేవలం చిత్ర అంచనా మాత్రమే — నేల pH, నత్రజని, భాస్వరం లేదా పొటాష్ కొలవదు.',
        'ఎక్కువ ఎరువులు వేసే ముందు భూసార ఆరోగ్య కార్డు ల్యాబ్ పరీక్షతో నిర్ధారించండి.',
      ],
    },
    regionalSource: {
      en: 'ISRIC SoilGrids (250 m regional estimate — not your exact field)',
      kn: 'ISRIC SoilGrids (250 m ಪ್ರಾದೇಶಿಕ ಅಂದಾಜು — ನಿಮ್ಮ ನಿರ್ದಿಷ್ಟ ಹೊಲದ ಪರೀಕ್ಷೆಯಲ್ಲ)',
      hi: 'ISRIC SoilGrids (250 m क्षेत्रीय अनुमान — आपके खेत की सीधी जांच नहीं)',
      te: 'ISRIC SoilGrids (250 m ప్రాంతీయ అంచనా — మీ పొలం నేరుగా కొలిచినది కాదు)',
    },
    labName: {
      en: 'Mandya District Soil Testing Lab',
      kn: 'ಮಂಡ್ಯ ಜಿಲ್ಲಾ ಮಣ್ಣು ಪರೀಕ್ಷಾ ಪ್ರಯೋಗಾಲಯ',
      hi: 'मंड्या जिला मिट्टी परीक्षण प्रयोगशाला',
      te: 'మండ్యా జిల్లా భూసార పరీక్ష ప్రయోగశాల',
    },
    userEnteredNotes: {
      en: 'Applied 2 tractor loads of farmyard manure before Kharif sowing.',
      kn: 'ಮುಂಗಾರು ಬಿತ್ತನೆಗೂ ಮುನ್ನ 2 ಟ್ರ್ಯಾಕ್ಟರ್ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಹಾಕಲಾಗಿದೆ.',
      hi: 'खरीफ बुवाई से पहले 2 ट्रॉली गोबर की खाद डाली गई।',
      te: 'ఖరీఫ్ విత్తనానికి ముందు 2 ట్రాక్టర్ల పశువుల ఎరువు వేసాము.',
    },
    recommendation: {
      en: 'Maintain organic compost and use 8:2 Ragi + Tur intercrop to sustain nitrogen.',
      kn: 'ಸಾವಯವ ಗೊಬ್ಬರ ಮುಂದುವರಿಸಿ ಮತ್ತು ಸಾರಜನಕ ಉಳಿಸಲು 8:2 ರಾಗಿ + ತೊಗರಿ ಮಿಶ್ರಬೆಳೆ ಮಾಡಿ.',
      hi: 'जैविक खाद बनाए रखें और नाइट्रोजन बढ़ाने के लिए 8:2 रागी + अरहर की अंतरफसल लगाएं।',
      te: 'సేంద్రియ ఎరువు కొనసాగిస్తూ నత్రజని కోసం 8:2 రాగులు + కందులు అంతరపంట వేయండి.',
    },
  },
};

const DEMO_MARKETS_BASE: Record<
  string,
  {
    market: Record<Base4Lang, string>;
    variety: Record<Base4Lang, string>;
    source: Record<Base4Lang, string>;
  }
> = {
  mandi_1: {
    market: { en: 'Mandya APMC', kn: 'ಮಂಡ್ಯ APMC', hi: 'मंड्या APMC', te: 'మండ్యా APMC' },
    variety: { en: 'Indaf-9', kn: 'ಇಂಡಾಫ್-9', hi: 'इंडाफ-9', te: 'ఇండాఫ్-9' },
    source: { en: 'Agmarknet snapshot', kn: 'Agmarknet ಮಾರುಕಟ್ಟೆ ದರ', hi: 'Agmarknet मंडी भाव', te: 'Agmarknet మార్కెట్ ధర' },
  },
  mandi_2: {
    market: { en: 'Tiptur APMC', kn: 'ತಿಪಟೂರು APMC', hi: 'तिपटूर APMC', te: 'తిపటూరు APMC' },
    variety: { en: 'TMV-2', kn: 'TMV-2', hi: 'TMV-2', te: 'TMV-2' },
    source: { en: 'Agmarknet snapshot', kn: 'Agmarknet ಮಾರುಕಟ್ಟೆ ದರ', hi: 'Agmarknet मंडी भाव', te: 'Agmarknet మార్కెట్ ధర' },
  },
  mandi_3: {
    market: { en: 'Hubballi APMC', kn: 'ಹುಬ್ಬಳ್ಳಿ APMC', hi: 'हुबली APMC', te: 'హుబ్బళ్లి APMC' },
    variety: { en: 'TS-3R', kn: 'TS-3R', hi: 'TS-3R', te: 'TS-3R' },
    source: { en: 'Agmarknet snapshot', kn: 'Agmarknet ಮಾರುಕಟ್ಟೆ ದರ', hi: 'Agmarknet मंडी भाव', te: 'Agmarknet మార్కెట్ ధర' },
  },
  mandi_4: {
    market: { en: 'Maddur APMC', kn: 'ಮದ್ದೂರು APMC', hi: 'मद्दूर APMC', te: 'మద్దూరు APMC' },
    variety: { en: 'Hybrid Yellow', kn: 'ಹೈಬ್ರಿಡ್ ಹಳದಿ', hi: 'हाइब्रिड पीला', te: 'హైబ్రిడ్ పసుపు' },
    source: { en: 'Agmarknet snapshot', kn: 'Agmarknet ಮಾರುಕಟ್ಟೆ ದರ', hi: 'Agmarknet मंडी भाव', te: 'Agmarknet మార్కెట్ ధర' },
  },
};

const DEMO_PROCUREMENT_BASE: Record<
  string,
  {
    companyName: Record<Base4Lang, string>;
    variety: Record<Base4Lang, string>;
    collectionCentre: Record<Base4Lang, string>;
  }
> = {
  proc_rate_1: {
    companyName: {
      en: 'Sahyadri Millet Foods (Company Published)',
      kn: 'ಸಹ್ಯಾದ್ರಿ ಮಿಲೆಟ್ ಫುಡ್ಸ್ (ಕಂಪನಿ ಪ್ರಕಟಿಸಿದ ದರ)',
      hi: 'सह्याद्रि मिलेट फूड्स (कंपनी द्वारा घोषित)',
      te: 'సహ్యాద్రి మిల్లెట్ ఫుడ్స్ (కంపెనీ ప్రకటించిన ధర)',
    },
    variety: {
      en: 'GPU-28 (Clean Grade A)',
      kn: 'GPU-28 (ಶುದ್ಧ ದರ್ಜೆ A)',
      hi: 'GPU-28 (साफ ग्रेड A)',
      te: 'GPU-28 (శుభ్రమైన గ్రేడ్ A)',
    },
    collectionCentre: {
      en: 'Maddur Collection Hub',
      kn: 'ಮದ್ದೂರು ಸಂಗ್ರಹ ಕೇಂದ್ರ',
      hi: 'मद्दूर संग्रह केंद्र',
      te: 'మద్దూరు సేకరణ కేంద్రం',
    },
  },
  proc_rate_2: {
    companyName: {
      en: 'Sahyadri Millet Foods (Company Published)',
      kn: 'ಸಹ್ಯಾದ್ರಿ ಮಿಲೆಟ್ ಫುಡ್ಸ್ (ಕಂಪನಿ ಪ್ರಕಟಿಸಿದ ದರ)',
      hi: 'सह्याद्रि मिलेट फूड्स (कंपनी द्वारा घोषित)',
      te: 'సహ్యాద్రి మిల్లెట్ ఫుడ్స్ (కంపెనీ ప్రకటించిన ధర)',
    },
    variety: {
      en: 'TS-3R Bold',
      kn: 'TS-3R ದಪ್ಪ ಕಾಳು',
      hi: 'TS-3R मोटा दाना',
      te: 'TS-3R లావు గింజ',
    },
    collectionCentre: {
      en: 'Hubballi Grading Yard',
      kn: 'ಹುಬ್ಬಳ್ಳಿ ಗ್ರೇಡಿಂಗ್ ಯಾರ್ಡ್',
      hi: 'हुबली ग्रेडिंग यार्ड',
      te: 'హుబ్బళ్లి గ్రేడింగ్ యార్డ్',
    },
  },
};

const DEMO_BIDS_BASE: Record<
  string,
  {
    maskedBidderLabel: Record<Base4Lang, string>;
    intendedUse: Record<Base4Lang, string>;
    operatingPlan: Record<Base4Lang, string>;
    paymentSchedule: Record<Base4Lang, string>;
    conditions: Record<Base4Lang, string>;
    riskPlainText: Record<Base4Lang, string>;
  }
> = {
  bid_demo_01: {
    maskedBidderLabel: {
      en: 'System-Checked Millet & Pulses Processor (not independently verified) · 14 completed deals',
      kn: 'ಸಿಸ್ಟಮ್-ಪರೀಕ್ಷಿತ ಸಿರಿಧಾನ್ಯ ಸಂಸ್ಥೆ (ಸ್ವತಂತ್ರವಾಗಿ ಪರಿಶೀಲಿಸಲಾಗಿಲ್ಲ) · 14 ಪೂರ್ಣಗೊಂಡ ಒಪ್ಪಂದಗಳು',
      hi: 'सिस्टम-जांची गई अनाज प्रसंस्करण कंपनी (स्वतंत्र रूप से सत्यापित नहीं) · 14 पूरे हुए सौदे',
      te: 'సిస్టమ్-తనిఖీ చేసిన చిరుధాన్యాల సంస్థ (స్వతంత్రంగా ధృవీకరించబడలేదు) · 14 పూర్తయిన ఒప్పందాలు',
    },
    intendedUse: {
      en: 'TS-3R Tur & Jowar seed multiplication block',
      kn: 'TS-3R ತೊಗರಿ ಮತ್ತು ಜೋಳ ಬೀಜೋತ್ಪಾದನೆ',
      hi: 'TS-3R अरहर और ज्वार बीज उत्पादन खंड',
      te: 'TS-3R కందులు మరియు జొన్నల విత్తనోత్పత్తి',
    },
    operatingPlan: {
      en: 'Company supplies certified foundation seed & soil test; local workers employed for harvest.',
      kn: 'ಕಂಪನಿಯು ದೃಢೀಕೃತ ಬೀಜ ಮತ್ತು ಮಣ್ಣು ಪರೀಕ್ಷೆ ನೀಡುತ್ತದೆ; ಕೊಯ್ಲಿಗೆ ಸ್ಥಳೀಯ ಕಾರ್ಮಿಕರ ಬಳಕೆ.',
      hi: 'कंपनी प्रमाणित बीज और मिट्टी जांच देगी; कटाई के लिए स्थानीय मजदूर लगाए जाएंगे।',
      te: 'కంపెనీ ధృవీకరించిన విత్తనాలు, భూసార పరీక్ష అందిస్తుంది; కోతకు స్థానిక కూలీలు.',
    },
    paymentSchedule: {
      en: '50% advance at agreement signing + 50% post-Kharif harvest.',
      kn: 'ಒಪ್ಪಂದದ ಸಮಯದಲ್ಲಿ 50% ಮುಂಗಡ + ಮುಂಗಾರು ಕೊಯ್ಲಿನ ನಂತರ 50% ಪಾವತಿ.',
      hi: 'समझौते पर 50% अग्रिम + खरीफ कटाई के बाद 50% भुगतान।',
      te: 'ఒప్పందం సమయంలో 50% అడ్వాన్స్ + ఖరీఫ్ కోత తర్వాత 50% చెల్లింపు.',
    },
    conditions: {
      en: 'Subject to field soil confirmation & stamped local agreement.',
      kn: 'ಕ್ಷೇತ್ರ ಮಣ್ಣು ಪರಿಶೀಲನೆ ಮತ್ತು ಸ್ಟ್ಯಾಂಪ್ ಒಪ್ಪಂದಕ್ಕೆ ಒಳಪಟ್ಟಿದೆ.',
      hi: 'खेत की मिट्टी की पुष्टि और स्टांप समझौते के अधीन।',
      te: 'పొలం మట్టి నిర్ధారణ మరియు స్థానిక స్టాంప్ ఒప్పందానికి లోబడి ఉంటుంది.',
    },
    riskPlainText: {
      en: 'Low risk: verified processor with deposit and fixed floor payment.',
      kn: 'ಕಡಿಮೆ ಅಪಾಯ: ಠೇವಣಿ ಮತ್ತು ನಿಗದಿತ ಕನಿಷ್ಠ ಪಾವತಿಯೊಂದಿಗೆ ಪರಿಶೀಲಿತ ಸಂಸ್ಥೆ.',
      hi: 'कम जोखिम: सुरक्षा जमा और निश्चित न्यूनतम भुगतान के साथ सत्यापित कंपनी।',
      te: 'తక్కువ రిస్క్: డిపాజిట్ మరియు స్థిర చెల్లింపు ఉన్న ధృవీకరించబడిన సంస్థ.',
    },
  },
  bid_demo_02: {
    maskedBidderLabel: {
      en: 'Verified Agroforestry Enterprise · 5 completed deals',
      kn: 'ಪರಿಶೀಲಿತ ಕೃಷಿ ಅರಣ್ಯ ಸಂಸ್ಥೆ · 5 ಪೂರ್ಣಗೊಂಡ ಒಪ್ಪಂದಗಳು',
      hi: 'सत्यापित कृषि वानिकी उद्यम · 5 पूरे हुए सौदे',
      te: 'ధృవీకరించబడిన అటవీ వ్యవసాయ సంస్థ · 5 పూర్తయిన ఒప్పందాలు',
    },
    intendedUse: {
      en: 'Melia dubia + intercropped black gram',
      kn: 'ಹೆಬ್ಬೇವು + ಉದ್ದು ಮಿಶ್ರಬೆಳೆ',
      hi: 'महानिम्ब + उड़द अंतरफसल',
      te: 'మలబార్ వేప + మినుముల అంతరపంట',
    },
    operatingPlan: {
      en: 'Drip installation co-funded; owner keeps 30% timber share at year 5.',
      kn: 'ಹನಿ ನೀರಾವರಿ ಜಂಟಿ ವೆಚ್ಚ; 5ನೇ ವರ್ಷದಲ್ಲಿ ಮರದ ಆದಾಯದ 30% ಭೂಮಾಲೀಕರಿಗೆ.',
      hi: 'ड्रिप सिंचाई में साझा खर्च; 5वें साल में लकड़ी की कमाई का 30% मालिक को।',
      te: 'డ్రిప్ ఖర్చులో భాగస్వామ్యం; 5వ ఏట కలప ఆదాయంలో 30% భూయజమానికి.',
    },
    paymentSchedule: {
      en: 'Annual rent paid each June; 30% timber revenue share.',
      kn: 'ಪ್ರತಿ ಜೂನ್‌ನಲ್ಲಿ ವಾರ್ಷಿಕ ಬಾಡಿಗೆ; 30% ಮರ ಆದಾಯ ಪಾಲು.',
      hi: 'हर जून में वार्षिक किराया; लकड़ी से 30% हिस्सेदारी।',
      te: 'ప్రతి జూన్‌లో వార్షిక కౌలు; 30% కలప ఆదాయ వాటా.',
    },
    conditions: {
      en: 'Requires 5-year minimum tenure.',
      kn: 'ಕನಿಷ್ಠ 5 ವರ್ಷದ ಅವಧಿ ಅಗತ್ಯ.',
      hi: 'न्यूनतम 5 वर्ष की अवधि आवश्यक।',
      te: 'కనీసం 5 సంవత్సరాల కాలపరిమితి అవసరం.',
    },
    riskPlainText: {
      en: 'Moderate horizon: 5-year lock-in; timber return depends on year-5 price.',
      kn: 'ಮಧ್ಯಮ ಅವಧಿ: 5 ವರ್ಷದ ಬದ್ಧತೆ; ಮರದ ಆದಾಯ 5ನೇ ವರ್ಷದ ಬೆಲೆಗೆ ಅವಲಂಬಿತ.',
      hi: 'मध्यम अवधि: 5 साल का लॉक-इन; लकड़ी का लाभ 5वें साल के भाव पर निर्भर।',
      te: 'మధ్యస్థ వ్యవధి: 5 ఏళ్ల గడువు; కలప రాబడి 5వ ఏటి ధరపై ఆధారపడుతుంది.',
    },
  },
};

const DEMO_PRODUCE_BASE: Record<
  string,
  {
    sellerName: Record<Base4Lang, string>;
    variety: Record<Base4Lang, string>;
    certifications: Record<Base4Lang, string[]>;
  }
> = {
  prod_demo_01: {
    sellerName: { en: 'Basavaraj Gowda', kn: 'ಬಸವರಾಜ ಗೌಡ', hi: 'बसवराज गौड़ा', te: 'బసవరాజ్ గౌడ' },
    variety: { en: 'GPU-28', kn: 'GPU-28', hi: 'GPU-28', te: 'GPU-28' },
    certifications: {
      en: ['Sun-dried < 12% moisture'],
      kn: ['ಬಿಸಿಲಿನಲ್ಲಿ ಒಣಗಿಸಿದ < 12% ತೇವಾಂಶ'],
      hi: ['धूप में सुखाया < 12% नमी'],
      te: ['ఎండలో ఆరబెట్టిన < 12% తేమ'],
    },
  },
  prod_demo_02: {
    sellerName: { en: 'Savitri Bai', kn: 'ಸಾವಿತ್ರಿ ಬಾಯಿ', hi: 'सावित्री बाई', te: 'సావిత్రి బాయి' },
    variety: { en: 'TS-3R', kn: 'TS-3R', hi: 'TS-3R', te: 'TS-3R' },
    certifications: {
      en: ['Single-variety lot'],
      kn: ['ಒಂದೇ ತಳಿಯ ಶುದ್ಧ ಲಾಟ್'],
      hi: ['एक ही किस्म का साफ लॉट'],
      te: ['ఒకే రకం నాణ్యమైన లాట్'],
    },
  },
};

const DEMO_ORDERS_BASE: Record<
  string,
  {
    buyerLabel: Record<Base4Lang, string>;
    sellerLabel: Record<Base4Lang, string>;
  }
> = {
  ord_demo_01: {
    buyerLabel: { en: 'Sahyadri Millet Foods', kn: 'ಸಹ್ಯಾದ್ರಿ ಮಿಲೆಟ್ ಫುಡ್ಸ್', hi: 'सह्याद्रि मिलेट फूड्स', te: 'సహ్యాద్రి మిల్లెట్ ఫుడ్స్' },
    sellerLabel: { en: 'Basavaraj Gowda', kn: 'ಬಸವರಾಜ ಗೌಡ', hi: 'बसवराज गौड़ा', te: 'బసవరాజ్ గౌడ' },
  },
};

const DEMO_DEALS_BASE: Record<
  string,
  {
    parcelName: Record<Base4Lang, string>;
    partnerLabel: Record<Base4Lang, string>;
    summaryByLang: Record<Base4Lang, string>;
    milestones: Record<Base4Lang, string[]>;
  }
> = {
  deal_demo_01: {
    parcelName: {
      en: 'Sira Dryland Grove Plot',
      kn: 'ಸಿರಾ ಒಣಭೂಮಿ ತೋಟ',
      hi: 'सिरा असिंचित बाग़ भूखंड',
      te: 'సిరా మెట్ట తోట భూమి',
    },
    partnerLabel: { en: 'Basavaraj Gowda', kn: 'ಬಸವರಾಜ ಗೌಡ', hi: 'बसवराज गौड़ा', te: 'బసవరాజ్ గౌడ' },
    summaryByLang: {
      en: '12-month crop-share farming arrangement on 4.5 acres Sira plot for Groundnut + Horse Gram (70% cultivator, 30% landowner).',
      kn: '4.5 ಎಕರೆ ಸಿರಾ ಜಮೀನಿನಲ್ಲಿ 12 ತಿಂಗಳ ಶೇಂಗಾ ಮತ್ತು ಹುರುಳಿ ಬೆಳೆ ಪಾಲು ಒಪ್ಪಂದ (70% ರೈತರಿಗೆ, 30% ಭೂಮಾಲೀಕರಿಗೆ).',
      hi: 'सिरा की 4.5 एकड़ ज़मीन पर 12 महीने का मूंगफली और कुल्थी बटाई समझौता (70% किसान, 30% भूमि मालिक)।',
      te: 'సిరాలోని 4.5 ఎకరాల భూమిలో 12 నెలల వేరుశెనగ మరియు ఉలవల పంట వాటా ఒప్పందం (70% రైతుకు, 30% భూయజమానికి).',
    },
    milestones: {
      en: ['Soil preparation & pre-monsoon sowing', 'Mid-season crop photo update'],
      kn: ['ಭೂಮಿ ಸಿದ್ಧತೆ ಮತ್ತು ಮುಂಗಾರು ಪೂರ್ವ ಬಿತ್ತನೆ', 'ಮಧ್ಯಂತರ ಬೆಳೆ ಫೋಟೋ ಮಾಹಿತಿ'],
      hi: ['खेत की तैयारी और मानसून-पूर्व बुवाई', 'मध्य-फसल फोटो अपडेट'],
      te: ['నేల తయారీ మరియు తొలకరి విత్తనం', 'మధ్యంతర పంట ఫోటో అప్‌డేట్'],
    },
  },
};

const DEMO_SATELLITE_BASE: Record<string, Record<Base4Lang, string>> = {
  sat_demo_01: {
    en: 'Sentinel-2 L2A 10 m archive. Satellite NDVI does NOT prove ownership, boundaries, water rights, or soil nutrients.',
    kn: 'Sentinel-2 L2A 10 ಮೀ ಉಪಗ್ರಹ ಮಾಹಿತಿ. ಉಪಗ್ರಹ NDVI ಮಾಲಿಕತ್ವ, ಗಡಿ, ನೀರಿನ ಹಕ್ಕು ಅಥವಾ ಮಣ್ಣಿನ ಪೋಷಕಾಂಶಗಳನ್ನು ಸಾಬೀತುಪಡಿಸುವುದಿಲ್ಲ.',
    hi: 'Sentinel-2 L2A 10 मीटर उपग्रह अभिलेख। उपग्रह NDVI से मालिकाना हक, सीमा, पानी के अधिकार या मिट्टी के पोषक तत्व सिद्ध नहीं होते।',
    te: 'Sentinel-2 L2A 10 మీ ఉపగ్రహ నివేదిక. ఉపగ్రహ NDVI యాజమాన్యం, సరిహద్దులు, నీటి హక్కులు లేదా మట్టి పోషకాలను నిరూపించదు.',
  },
};

const DEMO_FPO_BASE: Record<string, Record<Base4Lang, string>> = {
  fpo_mandya_millets: {
    en: 'Mandya Siri Millet Farmers Producer Co.',
    kn: 'ಮಂಡ್ಯ ಸಿರಿ ಸಿರಿಧಾನ್ಯ ರೈತ ಉತ್ಪಾದಕ ಸಂಸ್ಥೆ',
    hi: 'मंड्या सिरी मोटा अनाज किसान उत्पादक संगठन',
    te: 'మండ్యా సిరి చిరుధాన్యాల రైతు ఉత్పత్తిదారుల సంస్థ',
  },
};

function mergeLeafMaps<V>(
  base: Record<string, Record<Base4Lang, V>>,
  p3: Record<string, Record<Phase3Lang, V>>
): Record<string, Record<ActiveLang, V>> {
  const out: Record<string, Record<ActiveLang, V>> = {};
  for (const [k, v] of Object.entries(base)) {
    out[k] = { ...v, ...(p3[k] || {}) } as Record<ActiveLang, V>;
  }
  return out;
}

function mergeNestedMaps<T extends Record<string, Record<Base4Lang, unknown>>, P extends Record<string, Record<Phase3Lang, unknown>>>(
  base: Record<string, T>,
  p3: Record<string, P>
) {
  const out: Record<string, Record<string, Record<ActiveLang, unknown>>> = {};
  for (const [id, obj] of Object.entries(base)) {
    const mergedObj: Record<string, Record<ActiveLang, unknown>> = {};
    for (const [field, map] of Object.entries(obj)) {
      const p3Field = p3[id]?.[field];
      mergedObj[field] = { ...map, ...(p3Field || {}) } as Record<ActiveLang, unknown>;
    }
    out[id] = mergedObj;
  }
  return out;
}

export const LOCATION_LABELS = mergeLeafMaps(LOCATION_LABELS_BASE, LOCATION_LABELS_P3);
export const CROP_NAMES_LOCALIZED = mergeLeafMaps(CROP_NAMES_BASE, CROP_NAMES_P3);
export const CROP_RISKS_LOCALIZED = mergeLeafMaps(CROP_RISKS_BASE, CROP_RISKS_P3);
export const CROP_SOURCE_LOCALIZED = mergeLeafMaps(CROP_SOURCE_BASE, CROP_SOURCE_P3);

export const SCHEMES_LOCALIZED = mergeNestedMaps(SCHEMES_BASE, SCHEMES_P3) as Record<
  string,
  {
    name: Record<ActiveLang, string>;
    state: Record<ActiveLang, string>;
    eligibilitySummary: Record<ActiveLang, string>;
    missingInfoHint: Record<ActiveLang, string>;
    category: Record<ActiveLang, string>;
  }
>;

export const MSP_LOCALIZED: Array<{
  cropId: string;
  crop: Record<ActiveLang, string>;
  season: Record<ActiveLang, string>;
  source: Record<ActiveLang, string>;
}> = MSP_BASE.map((item) => ({
  cropId: item.cropId,
  crop: { ...item.crop, ...(MSP_P3[item.cropId]?.crop || {}) } as Record<ActiveLang, string>,
  season: { ...item.season, ...(MSP_P3[item.cropId]?.season || {}) } as Record<ActiveLang, string>,
  source: { ...item.source, ...(MSP_P3[item.cropId]?.source || {}) } as Record<ActiveLang, string>,
}));

export const TERMINOLOGY_LOCALIZED = mergeNestedMaps(TERMINOLOGY_BASE, TERMINOLOGY_P3) as Record<
  string,
  { term: Record<ActiveLang, string>; note: Record<ActiveLang, string> }
>;

export const KNOWLEDGE_DOCS_LOCALIZED = mergeNestedMaps(KNOWLEDGE_DOCS_BASE, KNOWLEDGE_DOCS_P3) as Record<
  string,
  {
    title: Record<ActiveLang, string>;
    institution: Record<ActiveLang, string>;
    crop: Record<ActiveLang, string>;
    region: Record<ActiveLang, string>;
    excerpt: Record<ActiveLang, string>;
  }
>;

export const DEMO_USERS_LOCALIZED = mergeLeafMaps(DEMO_USERS_BASE, DEMO_USERS_P3);

export const DEMO_PARCELS_LOCALIZED = mergeNestedMaps(
  DEMO_PARCELS_BASE as Record<string, Record<string, Record<Base4Lang, string>>>,
  DEMO_PARCELS_P3 as Record<string, Record<string, Record<Phase3Lang, string>>>
) as Record<
  string,
  {
    name: Record<ActiveLang, string>;
    leasedFromMaskedLabel?: Record<ActiveLang, string>;
  }
>;

export const DEMO_COMPANIES_LOCALIZED = mergeNestedMaps(DEMO_COMPANIES_BASE, DEMO_COMPANIES_P3) as Record<
  string,
  {
    legalName: Record<ActiveLang, string>;
    tradeName: Record<ActiveLang, string>;
    entityType: Record<ActiveLang, string>;
    verificationNotes: Record<ActiveLang, string>;
    signatoryName: Record<ActiveLang, string>;
    signatoryDesignation: Record<ActiveLang, string>;
    registeredAddress: Record<ActiveLang, string>;
    activities: Record<ActiveLang, string[]>;
    acreageRange: Record<ActiveLang, string>;
    docLabels: Record<ActiveLang, string[]>;
  }
>;

export const DEMO_SOIL_LOCALIZED = mergeNestedMaps(DEMO_SOIL_BASE, DEMO_SOIL_P3) as Record<
  string,
  {
    soilClass: Record<ActiveLang, string>;
    texture: Record<ActiveLang, string>;
    moistureIndicator: Record<ActiveLang, string>;
    cracking: Record<ActiveLang, string>;
    colour: Record<ActiveLang, string>;
    organicMatterIndicator: Record<ActiveLang, string>;
    plainExplanation: Record<ActiveLang, string>;
    limitations: Record<ActiveLang, string[]>;
    regionalSource: Record<ActiveLang, string>;
    labName: Record<ActiveLang, string>;
    userEnteredNotes: Record<ActiveLang, string>;
    recommendation: Record<ActiveLang, string>;
  }
>;

export const DEMO_MARKETS_LOCALIZED = mergeNestedMaps(DEMO_MARKETS_BASE, DEMO_MARKETS_P3) as Record<
  string,
  {
    market: Record<ActiveLang, string>;
    variety: Record<ActiveLang, string>;
    source: Record<ActiveLang, string>;
  }
>;

export const DEMO_PROCUREMENT_LOCALIZED = mergeNestedMaps(
  DEMO_PROCUREMENT_BASE,
  DEMO_PROCUREMENT_P3
) as Record<
  string,
  {
    companyName: Record<ActiveLang, string>;
    variety: Record<ActiveLang, string>;
    collectionCentre: Record<ActiveLang, string>;
  }
>;

export const DEMO_BIDS_LOCALIZED = mergeNestedMaps(DEMO_BIDS_BASE, DEMO_BIDS_P3) as Record<
  string,
  {
    maskedBidderLabel: Record<ActiveLang, string>;
    intendedUse: Record<ActiveLang, string>;
    operatingPlan: Record<ActiveLang, string>;
    paymentSchedule: Record<ActiveLang, string>;
    conditions: Record<ActiveLang, string>;
    riskPlainText: Record<ActiveLang, string>;
  }
>;

export const DEMO_PRODUCE_LOCALIZED = mergeNestedMaps(DEMO_PRODUCE_BASE, DEMO_PRODUCE_P3) as Record<
  string,
  {
    sellerName: Record<ActiveLang, string>;
    variety: Record<ActiveLang, string>;
    certifications: Record<ActiveLang, string[]>;
  }
>;

export const DEMO_ORDERS_LOCALIZED = mergeNestedMaps(DEMO_ORDERS_BASE, DEMO_ORDERS_P3) as Record<
  string,
  {
    buyerLabel: Record<ActiveLang, string>;
    sellerLabel: Record<ActiveLang, string>;
  }
>;

export const DEMO_DEALS_LOCALIZED = mergeNestedMaps(DEMO_DEALS_BASE, DEMO_DEALS_P3) as Record<
  string,
  {
    parcelName: Record<ActiveLang, string>;
    partnerLabel: Record<ActiveLang, string>;
    summaryByLang: Record<ActiveLang, string>;
    milestones: Record<ActiveLang, string[]>;
  }
>;

export const DEMO_SATELLITE_LOCALIZED = mergeLeafMaps(DEMO_SATELLITE_BASE, DEMO_SATELLITE_P3);
export const DEMO_FPO_LOCALIZED = mergeLeafMaps(DEMO_FPO_BASE, DEMO_FPO_P3);

export const DEMO_MESSAGES_EXTRA: Record<string, Partial<Record<ActiveLang, string>>> =
  DEMO_MESSAGES_EXTRA_ALL;
