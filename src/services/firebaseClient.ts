import { initializeApp } from 'firebase/app';
import {
  ConfirmationResult,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// Initialize Firestore with offline multi-tab persistence and exact databaseId
export const db = initializeFirestore(
  app,
  {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  },
  firebaseConfig.firestoreDatabaseId
);

export const auth = getAuth(app);
export const storage = getStorage(app);

// Optional Firebase App Check (activated when VITE_RECAPTCHA_SITE_KEY is configured)
const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
if (typeof window !== 'undefined' && recaptchaSiteKey) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch {
    // Ignore duplicate init during dev reloads
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<{ ok: boolean; offline?: boolean }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client offline).');
      return { ok: false, offline: true };
    }
    return { ok: true };
  }
}

testConnection();

export const EMAIL_LINK_STORAGE_KEY = 'vanamitra_email_for_signin';

export function createPhoneRecaptcha(containerId: string): RecaptchaVerifier {
  return new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });
}

export async function requestPhoneOtp(
  phoneE164: string,
  verifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  return signInWithPhoneNumber(auth, phoneE164, verifier);
}

export async function signInWithGoogleAccount() {
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

export async function signInWithEmailPass(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmailPass(email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // Non-fatal if verification email fails to dispatch
  }
  return cred;
}

export async function resetPasswordEmail(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function sendMagicEmailLink(email: string) {
  const cleanEmail = email.trim();
  const continueUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://localhost:3000';
  await sendSignInLinkToEmail(auth, cleanEmail, {
    url: continueUrl,
    handleCodeInApp: true,
  });
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, cleanEmail);
  }
}

export function hasPendingEmailSignInLink(): boolean {
  if (typeof window === 'undefined') return false;
  return isSignInWithEmailLink(auth, window.location.href);
}

export async function completeMagicEmailLink(emailOverride?: string) {
  if (typeof window === 'undefined') {
    throw new Error('auth/missing-window');
  }
  const stored = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY) || '';
  const email = (emailOverride || stored).trim();
  if (!email) {
    throw { code: 'auth/missing-email', message: 'Email required to finish sign-in.' };
  }
  const cred = await signInWithEmailLink(auth, email, window.location.href);
  window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
  try {
    const cleanUrl = `${window.location.pathname || '/'}`;
    window.history.replaceState(null, '', cleanUrl);
  } catch {
    // Ignore history cleanups
  }
  return cred;
}

export async function logoutFirebase() {
  return signOut(auth);
}

export function mapPhoneAuthError(err: unknown, lang: string): string {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);

  const knMap: Record<string, string> = {
    'auth/invalid-verification-code': 'ತಪ್ಪು OTP ನಮೂದಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು 6 ಅಂಕಿಗಳ OTP ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    'auth/code-expired': 'OTP ಅವಧಿ ಮುಗಿದಿದೆ. ದಯವಿಟ್ಟು ಹೊಸ OTP ಕಳುಹಿಸಿ.',
    'auth/too-many-requests': 'ಹಲವು ಬಾರಿ ಪ್ರಯತ್ನಿಸಲಾಗಿದೆ. ಕೆಲವು ನಿಮಿಷಗಳ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    'auth/operation-not-allowed': 'ಈ ಸೈನ್-ಇನ್ ವಿಧಾನ Firebase Console ನಲ್ಲಿ ಇನ್ನೂ ಸಕ್ರಿಯಗೊಂಡಿಲ್ಲ. ದಯವಿಟ್ಟು Google, Email ಅಥವಾ Demo ಮೋಡ್ ಬಳಸಿ.',
    'auth/invalid-phone-number': 'ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ 10 ಅಂಕಿಯ ಭಾರತೀಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯನ್ನು (+91) ನಮೂದಿಸಿ.',
    'auth/invalid-email': 'ದಯವಿಟ್ಟು ಸರಿಯಾದ ಇಮೇಲ್ ವಿಳಾಸವನ್ನು ನಮೂದಿಸಿ.',
    'auth/missing-email': 'ಸೈನ್-ಇನ್ ಪೂರ್ಣಗೊಳಿಸಲು ದಯವಿಟ್ಟು ನಿಮ್ಮ ಇಮೇಲ್ ವಿಳಾಸವನ್ನು ನಮೂದಿಸಿ.',
    'auth/invalid-credential': 'ತಪ್ಪು ಇಮೇಲ್ ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್. ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    'auth/wrong-password': 'ತಪ್ಪು ಪಾಸ್‌ವರ್ಡ್. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸಿ.',
    'auth/user-not-found': 'ಈ ಇಮೇಲ್‌ಗೆ ಖಾತೆ ಕಂಡುಬಂದಿಲ್ಲ. ಹೊಸ ಖಾತೆ ರಚಿಸಿ.',
    'auth/email-already-in-use': 'ಈ ಇಮೇಲ್ ಈಗಾಗಲೇ ನೋಂದಾಯಿತವಾಗಿದೆ. ದಯವಿಟ್ಟು ಸೈನ್ ಇನ್ ಮಾಡಿ.',
    'auth/weak-password': 'ಪಾಸ್‌ವರ್ಡ್ ಕನಿಷ್ಠ 6 ಅಕ್ಷರಗಳನ್ನು ಹೊಂದಿರಬೇಕು.',
    'auth/popup-closed-by-user': 'ಸೈನ್-ಇನ್ ವಿಂಡೋ ಮುಚ್ಚಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    'auth/network-request-failed': 'ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕ ದೋಷ. ದಯವಿಟ್ಟು ನೆಟ್‌ವರ್ಕ್ ಪರಿಶೀಲಿಸಿ.',
  };

  const hiMap: Record<string, string> = {
    'auth/invalid-verification-code': 'गलत OTP डाला गया है। कृपया 6 अंकों का कोड जांचें और फिर प्रयास करें।',
    'auth/code-expired': 'OTP समाप्त हो गया है। कृपया नया OTP मंगाएं।',
    'auth/too-many-requests': 'बहुत अधिक प्रयास किए गए। कृपया कुछ मिनट बाद पुनः प्रयास करें।',
    'auth/operation-not-allowed': 'यह साइन-इन तरीका Firebase Console में सक्रिय नहीं है। कृपया Google, Email या Demo मोड का उपयोग करें।',
    'auth/invalid-phone-number': 'कृपया मान्य 10 अंकों का भारतीय मोबाइल नंबर (+91) दर्ज करें।',
    'auth/invalid-email': 'कृपया सही ईमेल पता दर्ज करें।',
    'auth/missing-email': 'साइन-इन पूरा करने के लिए कृपया अपना ईमेल दर्ज करें।',
    'auth/invalid-credential': 'ईमेल या पासवर्ड गलत है। कृपया जांच कर पुनः प्रयास करें।',
    'auth/wrong-password': 'पासवर्ड गलत है। पुनः प्रयास करें या पासवर्ड रीसेट करें।',
    'auth/user-not-found': 'इस ईमेल से कोई खाता नहीं मिला। कृपया नया खाता बनाएं।',
    'auth/email-already-in-use': 'यह ईमेल पहले से पंजीकृत है। कृपया साइन इन करें।',
    'auth/weak-password': 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।',
    'auth/popup-closed-by-user': 'साइन-इन विंडो बंद हो गई। कृपया पुनः प्रयास करें।',
    'auth/network-request-failed': 'इंटरनेट कनेक्शन त्रुटि। कृपया नेटवर्क जांचें।',
  };

  const teMap: Record<string, string> = {
    'auth/invalid-verification-code': 'తప్పు OTP నమోదు చేయబడింది. దయచేసి మళ్లీ ప్రయత్నించండి.',
    'auth/code-expired': 'OTP గడువు ముగిసింది. దయచేసి కొత్త OTP పొందండి.',
    'auth/too-many-requests': 'చాలా సార్లు ప్రయత్నించారు. కొద్దిసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.',
    'auth/operation-not-allowed': 'ఈ సైన్-ఇన్ పద్ధతి Firebase లో ప్రారంభించబడలేదు. దయచేసి Google, Email లేదా Demo వాడండి.',
    'auth/invalid-phone-number': 'దయచేసి సరైన 10 అంకెల భారతీయ మొబైల్ నంబర్ (+91) నమోదు చేయండి.',
    'auth/invalid-email': 'దయచేసి సరైన ఇమెయిల్ చిరునామా నమోదు చేయండి.',
    'auth/missing-email': 'సైన్-ఇన్ పూర్తి చేయడానికి దయచేసి మీ ఇమెయిల్ నమోదు చేయండి.',
    'auth/invalid-credential': 'తప్పు ఇమెయిల్ లేదా పాస్‌వర్డ్. దయచేసి మళ్లీ ప్రయత్నించండి.',
    'auth/wrong-password': 'తప్పు పాస్‌వర్డ్. మళ్లీ ప్రయత్నించండి లేదా పాస్‌వర్డ్ రీసెట్ చేయండి.',
    'auth/user-not-found': 'ఈ ఇమెయిల్‌తో ఖాతా లేదు. కొత్త ఖాతా తెరవండి.',
    'auth/email-already-in-use': 'ఈ ఇమెయిల్ ఇప్పటికే నమోదు చేయబడింది. దయచేసి సైన్ ఇన్ చేయండి.',
    'auth/weak-password': 'పాస్‌వర్డ్ కనీసం 6 అక్షరాలు ఉండాలి.',
    'auth/popup-closed-by-user': 'సైన్-ఇన్ విండో మూసివేయబడింది. దయచేసి మళ్లీ ప్రయత్నించండి.',
    'auth/network-request-failed': 'నెట్‌వర్క్ లోపం. దయచేసి ఇంటర్నెట్ తనిఖీ చేయండి.',
  };

  const taMap: Record<string, string> = {
    'auth/invalid-verification-code': 'தவறான OTP உள்ளிடப்பட்டது. 6 இலக்க OTP-ஐ சரிபார்த்து மீண்டும் முயற்சிக்கவும்.',
    'auth/code-expired': 'OTP காலாவதியாகிவிட்டது. புதிய OTP-ஐ மீண்டும் அனுப்பவும்.',
    'auth/too-many-requests': 'அதிக முறை முயற்சிக்கப்பட்டது. சில நிமிடங்களுக்குப் பிறகு முயற்சிக்கவும்.',
    'auth/operation-not-allowed': 'இந்த உள்நுழைவு முறை Firebase-இல் இயக்கப்படவில்லை. Google, Email அல்லது Demo-ஐப் பயன்படுத்தவும்.',
    'auth/invalid-phone-number': 'சரியான 10 இலக்க இந்திய மொபைல் எண்ணை (+91) உள்ளிடவும்.',
    'auth/invalid-email': 'சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்.',
    'auth/missing-email': 'உள்நுழைவை முடிக்க உங்கள் மின்னஞ்சலை உள்ளிடவும்.',
    'auth/invalid-credential': 'மின்னஞ்சல் அல்லது கடவுச்சொல் தவறானது. மீண்டும் முயற்சிக்கவும்.',
    'auth/wrong-password': 'தவறான கடவுச்சொல். மீண்டும் முயற்சிக்கவும் அல்லது கடவுச்சொல்லை மீட்டமைக்கவும்.',
    'auth/user-not-found': 'இந்த மின்னஞ்சலில் கணக்கு இல்லை. புதிய கணக்கை உருவாக்கவும்.',
    'auth/email-already-in-use': 'இந்த மின்னஞ்சல் ஏற்கனவே பதிவு செய்யப்பட்டுள்ளது. உள்நுழையவும்.',
    'auth/weak-password': 'கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும்.',
    'auth/popup-closed-by-user': 'உள்நுழைவு சாளரம் மூடப்பட்டது. மீண்டும் முயற்சிக்கவும்.',
    'auth/network-request-failed': 'இணைய இணைப்புப் பிழை. பிணையத்தைச் சரிபார்க்கவும்.',
  };

  const mrMap: Record<string, string> = {
    'auth/invalid-verification-code': 'चुकीचा OTP टाकला आहे. कृपया 6-अंकी कोड तपासून पुन्हा प्रयत्न करा.',
    'auth/code-expired': 'OTP ची मुदत संपली आहे. कृपया नवीन OTP पाठवा.',
    'auth/too-many-requests': 'खूप वेळा प्रयत्न झाले आहेत. काही मिनिटांनी पुन्हा प्रयत्न करा.',
    'auth/operation-not-allowed': 'ही साइन-इन पद्धत Firebase मध्ये सुरू नाही. कृपया Google, Email किंवा Demo वापरा.',
    'auth/invalid-phone-number': 'कृपया वैध 10-अंकी भारतीय मोबाईल नंबर (+91) टाका.',
    'auth/invalid-email': 'कृपया वैध ईमेल पत्ता टाका.',
    'auth/missing-email': 'साइन-इन पूर्ण करण्यासाठी तुमचा ईमेल टाका.',
    'auth/invalid-credential': 'ईमेल किंवा पासवर्ड चुकीचा आहे. कृपया पुन्हा प्रयत्न करा.',
    'auth/wrong-password': 'चुकीचा पासवर्ड. पुन्हा प्रयत्न करा किंवा पासवर्ड रीसेट करा.',
    'auth/user-not-found': 'या ईमेलवर खाते आढळले नाही. कृपया नवीन खाते तयार करा.',
    'auth/email-already-in-use': 'हा ईमेल आधीच नोंदवलेला आहे. कृपया साइन इन करा.',
    'auth/weak-password': 'पासवर्ड किमान 6 अक्षरांचा असावा.',
    'auth/popup-closed-by-user': 'साइन-इन विंडो बंद झाली. कृपया पुन्हा प्रयत्न करा.',
    'auth/network-request-failed': 'इंटरनेट कनेक्शन त्रुटी. कृपया नेटवर्क तपासा.',
  };

  const bnMap: Record<string, string> = {
    'auth/invalid-verification-code': 'ভুল OTP দেওয়া হয়েছে। অনুগ্রহ করে ৬-অঙ্কের কোড যাচাই করে আবার চেষ্টা করুন।',
    'auth/code-expired': 'OTP-এর মেয়াদ শেষ হয়েছে। অনুগ্রহ করে নতুন OTP পাঠান।',
    'auth/too-many-requests': 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    'auth/operation-not-allowed': 'এই সাইন-ইন পদ্ধতি Firebase-এ চালু নেই। অনুগ্রহ করে Google, Email বা Demo ব্যবহার করুন।',
    'auth/invalid-phone-number': 'অনুগ্রহ করে সঠিক ১০-অঙ্কের ভারতীয় মোবাইল নম্বর (+91) লিখুন।',
    'auth/invalid-email': 'অনুগ্রহ করে সঠিক ইমেইল ঠিকানা লিখুন।',
    'auth/missing-email': 'সাইন-ইন সম্পূর্ণ করতে আপনার ইমেইল লিখুন।',
    'auth/invalid-credential': 'ইমেইল বা পাসওয়ার্ড ভুল হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
    'auth/wrong-password': 'ভুল পাসওয়ার্ড। আবার চেষ্টা করুন বা পাসওয়ার্ড রিসেট করুন।',
    'auth/user-not-found': 'এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি। নতুন অ্যাকাউন্ট তৈরি করুন।',
    'auth/email-already-in-use': 'এই ইমেইলটি আগেই নিবন্ধিত হয়েছে। অনুগ্রহ করে সাইন ইন করুন।',
    'auth/weak-password': 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
    'auth/popup-closed-by-user': 'সাইন-ইন উইন্ডো বন্ধ হয়েছে। আবার চেষ্টা করুন।',
    'auth/network-request-failed': 'ইন্টারনেট সংযোগ ত্রুটি। অনুগ্রহ করে নেটওয়ার্ক পরীক্ষা করুন।',
  };

  const mlMap: Record<string, string> = {
    'auth/invalid-verification-code': 'തെറ്റായ OTP ആണ് നൽകിയത്. 6 അക്ക OTP പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.',
    'auth/code-expired': 'OTP കാലാവധി കഴിഞ്ഞു. പുതിയ OTP അയയ്ക്കുക.',
    'auth/too-many-requests': 'പലതവണ ശ്രമിച്ചു. കുറച്ച് മിനിറ്റിന് ശേഷം വീണ്ടും ശ്രമിക്കുക.',
    'auth/operation-not-allowed': 'ഈ സൈൻ-ഇൻ രീതി Firebase-ൽ സജീവമല്ല. Google, Email അല്ലെങ്കിൽ Demo ഉപയോഗിക്കുക.',
    'auth/invalid-phone-number': 'സാധുവായ 10 അക്ക ഇന്ത്യൻ മൊബൈൽ നമ്പർ (+91) നൽകുക.',
    'auth/invalid-email': 'ശരിയായ ഇമെയിൽ വിലാസം നൽകുക.',
    'auth/missing-email': 'സൈൻ-ഇൻ പൂർത്തിയാക്കാൻ നിങ്ങളുടെ ഇമെയിൽ നൽകുക.',
    'auth/invalid-credential': 'ഇമെയിലോ പാസ്‌വേഡോ തെറ്റാണ്. വീണ്ടും ശ്രമിക്കുക.',
    'auth/wrong-password': 'തെറ്റായ പാസ്‌വേഡ്. വീണ്ടും ശ്രമിക്കുക അല്ലെങ്കിൽ പാസ്‌വേഡ് റീസെറ്റ് ചെയ്യുക.',
    'auth/user-not-found': 'ഈ ഇമെയിലിൽ അക്കൗണ്ട് ഇല്ല. പുതിയ അക്കൗണ്ട് ഉണ്ടാക്കുക.',
    'auth/email-already-in-use': 'ഈ ഇമെയിൽ ഇതിനകം രജിസ്റ്റർ ചെയ്തിട്ടുണ്ട്. ദയവായി സൈൻ ഇൻ ചെയ്യുക.',
    'auth/weak-password': 'പാസ്‌വേഡിൽ കുറഞ്ഞത് 6 അക്ഷരങ്ങൾ ഉണ്ടായിരിക്കണം.',
    'auth/popup-closed-by-user': 'സൈൻ-ഇൻ വിൻഡോ അടച്ചു. വീണ്ടും ശ്രമിക്കുക.',
    'auth/network-request-failed': 'ഇന്റർനെറ്റ് കണക്ഷൻ പിശക്. നെറ്റ്‌വർക്ക് പരിശോധിക്കുക.',
  };

  const enMap: Record<string, string> = {
    'auth/invalid-verification-code': 'Incorrect OTP code. Please check the 6-digit SMS code and retry.',
    'auth/code-expired': 'This OTP has expired. Tap Resend OTP to get a fresh code.',
    'auth/too-many-requests': 'Too many attempts from this device. Wait a few minutes before retrying.',
    'auth/operation-not-allowed': 'This sign-in method is not yet enabled in Firebase Console. Try Google, Email, or Demo mode.',
    'auth/invalid-phone-number': 'Please enter a valid 10-digit Indian mobile number (+91).',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/missing-email': 'Please enter your email address to complete sign-in.',
    'auth/invalid-credential': 'Incorrect email or password. Please check and try again.',
    'auth/wrong-password': 'Incorrect password. Try again or tap Forgot password.',
    'auth/user-not-found': 'No account found with this email. Switch to Create Account.',
    'auth/email-already-in-use': 'This email already has an account. Switch to Sign In.',
    'auth/weak-password': 'Password must be at least 6 characters long.',
    'auth/popup-closed-by-user': 'Google sign-in popup was closed. Please try again.',
    'auth/network-request-failed': 'Network error. Please check your internet connection and retry.',
  };

  const langMaps: Record<string, Record<string, string>> = {
    kn: knMap,
    hi: hiMap,
    te: teMap,
    ta: taMap,
    mr: mrMap,
    bn: bnMap,
    ml: mlMap,
    en: enMap,
  };
  const selected = langMaps[lang] || enMap;
  const fallbackByLang: Record<string, string> = {
    kn: `ದೃಢೀಕರಣ ದೋಷ (${code || msg}). ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ Demo ಬಳಸಿ.`,
    hi: `प्रमाणीकरण त्रुटि (${code || msg})। कृपया पुनः प्रयास करें या Demo मोड आज़माएं।`,
    te: `ధృవీకరణ లోపం (${code || msg}). దయచేసి మళ్లీ ప్రయత్నించండి లేదా Demo వాడండి.`,
    ta: `அங்கீகாரப் பிழை (${code || msg}). மீண்டும் முயற்சிக்கவும் அல்லது Demo பயன்படுத்தவும்.`,
    mr: `पडताळणी त्रुटी (${code || msg}). कृपया पुन्हा प्रयत्न करा किंवा Demo वापरा.`,
    bn: `যাচাইকরণ ত্রুটি (${code || msg})। অনুগ্রহ করে আবার চেষ্টা করুন বা Demo ব্যবহার করুন।`,
    ml: `സ്ഥിരീകരണ പിശക് (${code || msg}). വീണ്ടും ശ്രമിക്കുക അല്ലെങ്കിൽ Demo ഉപയോഗിക്കുക.`,
    en: `Authentication error (${code || msg}). Please retry or use Try Demo.`,
  };
  return selected[code] || enMap[code] || fallbackByLang[lang] || fallbackByLang.en;
}

export const mapFirebaseAuthError = mapPhoneAuthError;
