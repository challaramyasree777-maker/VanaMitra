import React, { useEffect, useRef, useState } from 'react';
import { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import {
  ArrowRight,
  Building2,
  Check,
  Headphones,
  LocateFixed,
  MapPin,
  Mic,
  ShieldCheck,
  Smartphone,
  Sprout,
  TrendingUp,
  Users,
  Volume2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { HelpingFarmerSession, LanguageCode, StartIntent } from '../../domain/types';
import { LGD_LOCATIONS } from '../../domain/seedData';
import { normalizeIndianPhoneE164 } from '../../domain/validators';
import { SUPPORTED_LANGUAGES } from '../../i18n';
import { IS_DEMO_ENABLED } from '../../shared/config/demoGuard';
import {
  EMAIL_LINK_STORAGE_KEY,
  createPhoneRecaptcha,
  hasPendingEmailSignInLink,
  mapPhoneAuthError,
  requestPhoneOtp,
} from '../../services/firebaseClient';
import { useVoiceAssistant } from '../../hooks/useVoiceAssistant';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/apiClient';
import { useRegisterAction } from '../../voice/VoiceContext';
import { BrandLogo } from '../common/BrandLogo';
import { PWAInstallButton } from '../common/PWAInstallBanner';
import { Button, Card, Chip, Field, INPUT_CLASS, Screen } from '../ui';

const INTENT_CARDS: Array<{
  intent: StartIntent;
  titleKey: string;
  descKey: string;
  img: string;
  badgeKey?: string;
}> = [
  {
    intent: 'farm_own_land',
    titleKey: 'roleLanded',
    descKey: 'roleLandedDesc',
    img: '/src/assets/images/role_landed_farmer_1795593424320.jpg',
  },
  {
    intent: 'want_land',
    titleKey: 'roleLandless',
    descKey: 'roleLandlessDesc',
    img: '/src/assets/images/role_land_seeker_1795593425382.jpg',
  },
  {
    intent: 'own_land_not_farming',
    titleKey: 'roleLandowner',
    descKey: 'roleLandownerDesc',
    img: '/src/assets/images/role_landowner_1795593425209.jpg',
  },
  {
    intent: 'company',
    titleKey: 'roleCompany',
    descKey: 'roleCompanyDesc',
    img: '/src/assets/images/role_agro_company_1795593425602.jpg',
  },
];

const INTRO_SLIDES = [
  {
    id: 's1',
    icon: Sprout,
    titleKey: 'onboarding.slide1Title',
    bodyKey: 'onboarding.slide1Body',
  },
  {
    id: 's2',
    icon: MapPin,
    titleKey: 'onboarding.slide2Title',
    bodyKey: 'onboarding.slide2Body',
  },
  {
    id: 's3',
    icon: TrendingUp,
    titleKey: 'onboarding.slide3Title',
    bodyKey: 'onboarding.slide3Body',
  },
];

type OnboardingStep = 'language' | 'intro' | 'auth' | 'intent' | 'profile';

export const OnboardingFlow: React.FC = () => {
  const { t } = useTranslation();
  const {
    language,
    setLanguage,
    enterDemoMode,
    completeOnboardingUser,
    signInWithGoogle,
    signInWithEmailPassword,
    signUpWithEmailPassword,
    sendEmailSignInLink,
    completeEmailLinkSignIn,
    sendPasswordReset,
    highContrast,
    setHighContrast,
  } = useApp();
  const voice = useVoiceAssistant(language);

  const [step, setStep] = useState<OnboardingStep>('language');
  const [selectedIntent, setSelectedIntent] = useState<StartIntent>('farm_own_land');

  // Auth method & Email state
  const [authTab, setAuthTab] = useState<'phone' | 'email_link' | 'email_password'>('phone');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [emailLinkSent, setEmailLinkSent] = useState(false);
  const [emailStatusMsg, setEmailStatusMsg] = useState<string | null>(null);
  const [pendingEmailLink, setPendingEmailLink] = useState<boolean>(() => hasPendingEmailSignInLink());
  const [verifiedEmail, setVerifiedEmail] = useState<string>('');
  const [companyLegalName, setCompanyLegalName] = useState('');

  // Phone OTP state
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [resendTimer, setResendTimer] = useState(0);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [verifiedUid, setVerifiedUid] = useState<string | null>(null);
  const [verifiedPhone, setVerifiedPhone] = useState<string>('');
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (!pendingEmailLink) return;
    setStep('auth');
    setAuthTab('email_link');
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY) : '';
    if (saved) {
      setEmailInput(saved);
      setAuthBusy(true);
      completeEmailLinkSignIn(saved)
        .then((res) => {
          setPendingEmailLink(false);
          if (res.status === 'needs_onboarding') {
            setVerifiedUid(res.uid);
            setVerifiedEmail(res.email || saved);
            if (res.displayName) {
              const dn = res.displayName;
              setNameInput((prev) => prev || dn);
            }
            setStep('intent');
          }
        })
        .catch((err) => {
          setAuthError(mapPhoneAuthError(err, language));
        })
        .finally(() => setAuthBusy(false));
    }
  }, [completeEmailLinkSignIn, language, pendingEmailLink]);

  // Post-OTP Helper toggle ("Who are you helping?" with farmer OTP consent)
  const [helpingToggle, setHelpingToggle] = useState(false);
  const [helperFarmerName, setHelperFarmerName] = useState('');
  const [helperFarmerPhone, setHelperFarmerPhone] = useState('');
  const [helperOtpInput, setHelperOtpInput] = useState('');
  const [helperOtpSent, setHelperOtpSent] = useState(false);
  const [helperConsentVerifiedAt, setHelperConsentVerifiedAt] = useState<string | null>(null);
  const [helperError, setHelperError] = useState<string | null>(null);

  // Location & Consent
  const [nameInput, setNameInput] = useState('');
  const [stateName, setStateName] = useState(LGD_LOCATIONS[0].state);
  const [districtName, setDistrictName] = useState(LGD_LOCATIONS[0].districts[0].name);
  const [talukName, setTalukName] = useState(LGD_LOCATIONS[0].districts[0].taluks[0].name);
  const [villageName, setVillageName] = useState(LGD_LOCATIONS[0].districts[0].taluks[0].villages[0]);
  const [consentChecked, setConsentChecked] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [step]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGpsNotice(t('common.gps_unavailable'));
      return;
    }
    setGpsBusy(true);
    setGpsNotice(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const geo = await apiClient.reverseGeocode(pos.coords.latitude, pos.coords.longitude);
          if (geo && geo.ok) {
            const matchedState = LGD_LOCATIONS.find(
              (s) => s.state.toLowerCase() === (geo.state || '').toLowerCase()
            );
            if (matchedState) {
              setStateName(matchedState.state);
              const matchedDist = matchedState.districts.find(
                (d) =>
                  d.name.toLowerCase() === (geo.district || '').toLowerCase() ||
                  (geo.district || '').toLowerCase().includes(d.name.toLowerCase())
              );
              setDistrictName(matchedDist ? matchedDist.name : geo.district || matchedState.districts[0].name);
            } else if (geo.state) {
              setStateName(geo.state);
              if (geo.district) setDistrictName(geo.district);
            }
            if (geo.taluk) setTalukName(geo.taluk);
            if (geo.village) setVillageName(geo.village);
            setGpsNotice(
              geo.displayName || `${geo.village || geo.taluk || geo.district}, ${geo.state}`
            );
          } else {
            setGpsNotice(t('common.gps_unavailable'));
          }
        } catch {
          setGpsNotice(t('common.gps_unavailable'));
        } finally {
          setGpsBusy(false);
        }
      },
      () => {
        setGpsBusy(false);
        setGpsNotice(t('common.gps_permission_denied'));
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  useEffect(() => {
    if (resendTimer <= 0) return;
    const timer = setTimeout(() => setResendTimer((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendTimer]);

  // Voice-fill name capture when listening on profile step
  useEffect(() => {
    if (step === 'profile' && voice.transcript && !nameInput) {
      setNameInput(voice.transcript);
    }
  }, [nameInput, step, voice.transcript]);

  const currentStateObj = LGD_LOCATIONS.find((s) => s.state === stateName) || LGD_LOCATIONS[0];
  const currentDistrictObj =
    currentStateObj.districts.find((d) => d.name === districtName) || currentStateObj.districts[0];
  const currentTalukObj =
    currentDistrictObj.taluks.find((tk) => tk.name === talukName) || currentDistrictObj.taluks[0];

  const handleSendOtp = async () => {
    setAuthError(null);
    const phoneCheck = normalizeIndianPhoneE164(phoneInput);
    if (!phoneCheck.valid || !phoneCheck.e164) {
      setAuthError(phoneCheck.reason || t('errors.INVALID_INDIAN_PHONE'));
      return;
    }
    setAuthBusy(true);
    try {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore stale verifier clear error
        }
        recaptchaRef.current = null;
      }
      recaptchaRef.current = createPhoneRecaptcha('vm-recaptcha-container');
      await recaptchaRef.current.render();
      const conf = await requestPhoneOtp(phoneCheck.e164, recaptchaRef.current);
      setConfirmationResult(conf);
      setVerifiedPhone(phoneCheck.e164);
      setResendTimer(30);
    } catch (err) {
      setAuthError(mapPhoneAuthError(err, language));
      try {
        recaptchaRef.current?.clear();
      } catch {
        // ignore
      }
      recaptchaRef.current = null;
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!confirmationResult) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      const cred = await confirmationResult.confirm(otpInput.trim());
      setVerifiedUid(cred.user.uid);
      setVerifiedPhone(cred.user.phoneNumber || verifiedPhone);
      setStep('intent');
    } catch (err) {
      setAuthError(mapPhoneAuthError(err, language));
    } finally {
      setAuthBusy(false);
    }
  };

  const applyAuthResolution = (res: Awaited<ReturnType<typeof signInWithGoogle>>) => {
    if (res.status === 'needs_onboarding') {
      setVerifiedUid(res.uid);
      if (res.email) setVerifiedEmail(res.email);
      if (res.phoneNumber) setVerifiedPhone(res.phoneNumber);
      if (res.displayName && !nameInput) setNameInput(res.displayName);
      setStep('intent');
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setEmailStatusMsg(null);
    setAuthBusy(true);
    try {
      const res = await signInWithGoogle();
      applyAuthResolution(res);
    } catch (err) {
      setAuthError(mapPhoneAuthError(err, language));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSendEmailLink = async () => {
    setAuthError(null);
    setEmailStatusMsg(null);
    const clean = emailInput.trim();
    if (!clean || !clean.includes('@')) {
      setAuthError(mapPhoneAuthError({ code: 'auth/invalid-email' }, language));
      return;
    }
    setAuthBusy(true);
    try {
      await sendEmailSignInLink(clean);
      setEmailLinkSent(true);
      setEmailStatusMsg(t('onboarding.emailLinkSentNotice', { email: clean }));
    } catch (err) {
      setAuthError(mapPhoneAuthError(err, language));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCompleteEmailLink = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await completeEmailLinkSignIn(emailInput.trim() || undefined);
      setPendingEmailLink(false);
      applyAuthResolution(res);
    } catch (err) {
      setAuthError(mapPhoneAuthError(err, language));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailPasswordAuth = async (mode: 'signin' | 'signup') => {
    setAuthError(null);
    setEmailStatusMsg(null);
    const clean = emailInput.trim();
    if (!clean || !clean.includes('@')) {
      setAuthError(mapPhoneAuthError({ code: 'auth/invalid-email' }, language));
      return;
    }
    setAuthBusy(true);
    try {
      const res =
        mode === 'signin'
          ? await signInWithEmailPassword(clean, passwordInput)
          : await signUpWithEmailPassword(clean, passwordInput);
      applyAuthResolution(res);
    } catch (err) {
      setAuthError(mapPhoneAuthError(err, language));
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    setAuthError(null);
    setEmailStatusMsg(null);
    const clean = emailInput.trim();
    if (!clean || !clean.includes('@')) {
      setAuthError(mapPhoneAuthError({ code: 'auth/invalid-email' }, language));
      return;
    }
    setAuthBusy(true);
    try {
      await sendPasswordReset(clean);
      setEmailStatusMsg(t('onboarding.passwordResetSentNotice'));
    } catch (err) {
      setAuthError(mapPhoneAuthError(err, language));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSendHelperOtp = () => {
    setHelperError(null);
    const phoneCheck = normalizeIndianPhoneE164(helperFarmerPhone);
    if (!helperFarmerName.trim()) {
      setHelperError(t('onboarding.helperNameErr'));
      return;
    }
    if (!phoneCheck.valid) {
      setHelperError(phoneCheck.reason || t('errors.INVALID_INDIAN_PHONE'));
      return;
    }
    setHelperOtpSent(true);
  };

  const handleVerifyHelperOtp = () => {
    setHelperError(null);
    if (helperOtpInput.trim().length < 4) {
      setHelperError(t('onboarding.helperOtpErr'));
      return;
    }
    setHelperConsentVerifiedAt(new Date().toISOString());
  };

  const handleFinishProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentChecked || !nameInput.trim()) return;
    const phoneCheck = normalizeIndianPhoneE164(helperFarmerPhone);
    const helpingSession: HelpingFarmerSession | null =
      helpingToggle && helperConsentVerifiedAt && helperFarmerName.trim()
        ? {
            uid: 'demo_farmer_landed',
            name: helperFarmerName.trim(),
            phoneE164: phoneCheck.e164 || '+919900000001',
            consentOtpVerifiedAt: helperConsentVerifiedAt,
          }
        : null;

    await completeOnboardingUser({
      uid: verifiedUid || `local_${Date.now()}`,
      name: nameInput.trim(),
      phoneE164: verifiedPhone || normalizeIndianPhoneE164(phoneInput).e164 || '',
      email: verifiedEmail || emailInput.trim() || undefined,
      companyLegalName: selectedIntent === 'company' ? companyLegalName.trim() || nameInput.trim() : undefined,
      startIntent: selectedIntent,
      language,
      state: stateName,
      district: districtName,
      taluk: talukName,
      village: villageName,
      helpingFarmer: helpingSession,
    });
  };

  useRegisterAction('onboarding.try_demo', {
    availability: () => ({
      available: IS_DEMO_ENABLED,
      reason: IS_DEMO_ENABLED ? undefined : 'Demo mode is disabled in production',
    }),
    run: () => {
      if (!IS_DEMO_ENABLED) {
        return { ok: false, status: 'unavailable', message: 'Demo mode is disabled in production' };
      }
      enterDemoMode('demo_farmer_landed', language);
      return { ok: true, status: 'executed', message: t('onboarding.tryDemoShort') };
    },
  });

  useRegisterAction('onboarding.skip_intro', {
    run: () => {
      setStep('auth');
      return { ok: true, status: 'executed', message: t('onboarding.skipIntro') };
    },
  });

  useRegisterAction('onboarding.continue', {
    run: () => {
      if (step === 'language') setStep('intro');
      else if (step === 'intro') setStep('auth');
      else if (step === 'auth' && verifiedUid) setStep('intent');
      else if (step === 'intent') setStep('profile');
      return { ok: true, status: 'executed', message: t('common.continue') };
    },
  });

  return (
    <div className="min-h-screen bg-[#FAF6EC] text-[#1A2419]">
      <div id="vm-recaptcha-container" />

      <header className="sticky top-0 z-30 border-b border-[#E2DFD5] bg-[#FAF6EC]/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <BrandLogo size={28} />
          <div className="flex flex-wrap items-center gap-2">
            <Chip interactive active={highContrast} onClick={() => setHighContrast(!highContrast)}>
              {highContrast ? t('onboarding.standardContrast') : t('onboarding.highContrast')}
            </Chip>
            <PWAInstallButton />
            {IS_DEMO_ENABLED && (
              <Button
                size="compact"
                data-voice-target="onboarding-try-demo"
                onClick={() => enterDemoMode('demo_farmer_landed', language)}
              >
                {t('onboarding.tryDemoShort')}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main>
        <Screen className="pt-4 pb-24">
        {/* Compact Stepper (5 clear steps) */}
        <nav aria-label={t('onboarding.stepsAria')} className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(
            [
              { id: 'language', label: t('onboarding.step1') },
              { id: 'intro', label: t('onboarding.step2') },
              { id: 'auth', label: t('onboarding.step3') },
              { id: 'intent', label: t('onboarding.step4') },
              { id: 'profile', label: t('onboarding.step5') },
            ] as const
          ).map((st) => (
            <Chip
              key={st.id}
              interactive
              active={step === st.id}
              onClick={() => {
                if (st.id !== 'profile' || verifiedUid) setStep(st.id);
              }}
              className="justify-center"
            >
              {st.label}
            </Chip>
          ))}
        </nav>

        {/* STEP 1: Auto-Detected Language */}
        {step === 'language' && (
          <Card padding="lg" className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h1 className="text-2xl font-bold text-[#1A2419]">{t('chooseLanguage')}</h1>
                <p className="text-sm text-[#526050]">{t('changeLanguageLater')}</p>
              </div>
              <Button
                variant="secondary"
                size="compact"
                onClick={() => voice.speakText(t('onboarding.languageListenScript'))}
              >
                <Volume2 className="w-4 h-4 shrink-0" />
                <span>{t('listen')}</span>
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {SUPPORTED_LANGUAGES.map((lang) => {
                const selected = language === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setLanguage(lang.code as LanguageCode)}
                    className={`min-h-[68px] rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                      selected
                        ? 'border-[#1B5E20] bg-[#1B5E20]/10 ring-2 ring-[#1B5E20]'
                        : 'border-[#E2DFD5] bg-[#FAF6EC]/70 hover:border-[#1B5E20]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-lg font-bold text-[#1A2419]">{lang.nativeName}</span>
                      {selected && <Check className="w-5 h-5 shrink-0 text-[#1B5E20]" />}
                    </div>
                    <div className="mt-1 text-xs text-[#526050]">{lang.englishName}</div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {IS_DEMO_ENABLED ? (
                <Button variant="ghost" onClick={() => enterDemoMode('demo_farmer_landed', language)}>
                  {t('onboarding.exploreDemo')}
                </Button>
              ) : (
                <div />
              )}
              <Button data-voice-target="onboarding-continue" onClick={() => setStep('intro')}>
                <span>{t('common.continue')}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Button>
            </div>
          </Card>
        )}

        {/* STEP 2: Skippable 3-Card Intro */}
        {step === 'intro' && (
          <Card padding="lg" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-[#1A2419]">{t('tagline')}</h1>
                <p className="text-sm text-[#526050]">{t('onboarding.introSubtitle')}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() =>
                    voice.speakText(
                      `${t('tagline')}. ${INTRO_SLIDES.map((s) => `${t(s.titleKey)}: ${t(s.bodyKey)}`).join('. ')}`
                    )
                  }
                >
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>{t('listen')}</span>
                </Button>
                <Button variant="ghost" size="compact" data-voice-target="onboarding-skip-intro" onClick={() => setStep('auth')}>
                  {t('onboarding.skipIntro')}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4">
              {INTRO_SLIDES.map((s) => {
                const Icon = s.icon;
                return (
                  <Card key={s.id} variant="tint" className="space-y-2">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#1B5E20]/10 text-[#1B5E20]">
                      <Icon className="w-6 h-6" />
                    </div>
                    <h2 className="text-base font-bold text-[#1A2419]">{t(s.titleKey)}</h2>
                    <p className="text-sm text-[#526050]">{t(s.bodyKey)}</p>
                  </Card>
                );
              })}
            </div>

            <div className="flex flex-wrap justify-between gap-3">
              <Button variant="secondary" onClick={() => setStep('language')}>
                {t('common.back')}
              </Button>
              <Button onClick={() => setStep('auth')}>
                <span>{t('onboarding.signInCta')}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Button>
            </div>
          </Card>
        )}

        {/* STEP 3: Phone OTP + Email Link + Email/Password + Google + Helper Mode + Demo Shortcuts */}
        {step === 'auth' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card padding="lg" className={`${IS_DEMO_ENABLED ? 'lg:col-span-7' : 'lg:col-span-12 max-w-2xl mx-auto w-full'} space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <Chip interactive active={authTab === 'phone'} onClick={() => { setAuthTab('phone'); setAuthError(null); }}>
                    {t('onboarding.authTabPhone')}
                  </Chip>
                  <Chip interactive active={authTab === 'email_link'} onClick={() => { setAuthTab('email_link'); setAuthError(null); }}>
                    {t('onboarding.authTabEmailLink')}
                  </Chip>
                  <Chip interactive active={authTab === 'email_password'} onClick={() => { setAuthTab('email_password'); setAuthError(null); }}>
                    {t('onboarding.authTabEmailPass')}
                  </Chip>
                </div>
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() =>
                    voice.speakText(
                      `${t('onboarding.step3')}. ${t('onboarding.authTabPhone')}, ${t('onboarding.authTabEmailLink')}, ${t('onboarding.authTabEmailPass')}.`
                    )
                  }
                >
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>{t('listen')}</span>
                </Button>
              </div>

              {authTab === 'phone' && (
                <>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#1B5E20]">
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>{t('onboarding.phoneHeader')}</span>
                  </div>
                  <h1 className="text-2xl font-bold text-[#1A2419]">{t('onboarding.verifyPhoneTitle')}</h1>
                  <p className="text-sm text-[#526050]">{t('onboarding.verifyPhoneDesc')}</p>

                  <Field label={t('phoneLabel')}>
                    <div className="flex items-center gap-2">
                      <span className="min-h-[48px] inline-flex items-center rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] px-3 text-sm font-mono-num">
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, ''))}
                        placeholder="9876543210"
                        className={`${INPUT_CLASS} font-mono-num`}
                      />
                    </div>
                  </Field>

                  {!confirmationResult ? (
                    <Button fullWidth disabled={authBusy} onClick={handleSendOtp}>
                      {authBusy ? t('onboarding.sendingOtp') : t('sendOtp')}
                    </Button>
                  ) : (
                    <div className="space-y-3">
                      <Field label={t('onboarding.enterSmsOtp')}>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otpInput}
                          onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                          placeholder="123456"
                          className={`${INPUT_CLASS} font-mono-num tracking-widest`}
                        />
                      </Field>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          disabled={authBusy || otpInput.length < 6}
                          onClick={handleVerifyOtp}
                          className="flex-1"
                        >
                          {t('verifyOtp')}
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={resendTimer > 0}
                          onClick={handleSendOtp}
                        >
                          {resendTimer > 0 ? `${t('resendIn')} ${resendTimer}s` : t('onboarding.resend')}
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {authTab === 'email_link' && (
                <div className="space-y-3">
                  <h1 className="text-2xl font-bold text-[#1A2419]">{t('onboarding.authTabEmailLink')}</h1>
                  <Field label={t('onboarding.emailLabel')}>
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="name@bmsit.in"
                      className={INPUT_CLASS}
                    />
                  </Field>
                  {pendingEmailLink ? (
                    <Button fullWidth disabled={authBusy} onClick={handleCompleteEmailLink}>
                      {t('onboarding.completeEmailLinkBtn')}
                    </Button>
                  ) : (
                    <Button fullWidth disabled={authBusy} onClick={handleSendEmailLink}>
                      {t('onboarding.sendEmailLinkBtn')}
                    </Button>
                  )}
                  {emailLinkSent && emailStatusMsg && (
                    <Card variant="tint" padding="sm" className="text-sm text-[#1B5E20]">
                      {emailStatusMsg}
                    </Card>
                  )}
                </div>
              )}

              {authTab === 'email_password' && (
                <div className="space-y-3">
                  <h1 className="text-2xl font-bold text-[#1A2419]">{t('onboarding.authTabEmailPass')}</h1>
                  <Field label={t('onboarding.emailLabel')}>
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="name@company.com"
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label={t('onboarding.passwordLabel')}>
                    <input
                      type="password"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={authBusy} onClick={() => handleEmailPasswordAuth('signin')} className="flex-1">
                      {t('onboarding.signInEmailBtn')}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={authBusy}
                      onClick={() => handleEmailPasswordAuth('signup')}
                      className="flex-1"
                    >
                      {t('onboarding.createAccountEmailBtn')}
                    </Button>
                  </div>
                  <Button variant="ghost" size="compact" disabled={authBusy} onClick={handlePasswordReset}>
                    {t('onboarding.forgotPasswordBtn')}
                  </Button>
                  {emailStatusMsg && (
                    <Card variant="tint" padding="sm" className="text-sm text-[#1B5E20]">
                      {emailStatusMsg}
                    </Card>
                  )}
                </div>
              )}

              {authError && (
                <Card variant="danger" padding="sm">
                  <div className="text-sm text-[#C62828]">{authError}</div>
                </Card>
              )}

              {/* Post-OTP Helper Toggle */}
              <Card variant="tint" padding="sm" className="space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={helpingToggle}
                    onChange={(e) => {
                      setHelpingToggle(e.target.checked);
                      setHelperConsentVerifiedAt(null);
                      setHelperOtpSent(false);
                    }}
                    className="mt-1 h-5 w-5 accent-[#1B5E20]"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-[#1A2419]">
                      <Users className="w-4 h-4 shrink-0 text-[#1B5E20]" />
                      <span>{t('onboarding.helperTitle')}</span>
                    </div>
                    <p className="text-xs text-[#526050]">{t('onboarding.helperDesc')}</p>
                  </div>
                </label>

                {helpingToggle && (
                  <div className="space-y-2.5 pt-1 border-t border-[#E2DFD5]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <Field label={t('onboarding.helperNameLabel')}>
                        <input
                          type="text"
                          value={helperFarmerName}
                          onChange={(e) => setHelperFarmerName(e.target.value)}
                          placeholder={t('onboarding.helperNamePlaceholder')}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label={t('onboarding.helperPhoneLabel')}>
                        <input
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={helperFarmerPhone}
                          onChange={(e) => setHelperFarmerPhone(e.target.value.replace(/\D/g, ''))}
                          placeholder="9900000001"
                          className={`${INPUT_CLASS} font-mono-num`}
                        />
                      </Field>
                    </div>
                    {!helperConsentVerifiedAt ? (
                      !helperOtpSent ? (
                        <Button size="compact" variant="secondary" onClick={handleSendHelperOtp}>
                          {t('onboarding.sendHelperOtp')}
                        </Button>
                      ) : (
                        <div className="flex flex-wrap items-end gap-2">
                          <Field label={t('onboarding.helperOtpLabel')} className="flex-1 min-w-[140px]">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={helperOtpInput}
                              onChange={(e) => setHelperOtpInput(e.target.value.replace(/\D/g, ''))}
                              placeholder="123456"
                              className={`${INPUT_CLASS} font-mono-num`}
                            />
                          </Field>
                          <Button size="compact" onClick={handleVerifyHelperOtp}>
                            {t('onboarding.verifyHelperOtp')}
                          </Button>
                        </div>
                      )
                    ) : (
                      <Chip tone="green">
                        <Check className="w-4 h-4 shrink-0" /> {t('onboarding.helperOtpVerified')}
                      </Chip>
                    )}
                    {helperError && <div className="text-xs text-[#C62828]">{helperError}</div>}
                  </div>
                )}
              </Card>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button variant="secondary" disabled={authBusy} onClick={handleGoogleSignIn}>
                  {t('onboarding.googleSignIn')}
                </Button>
                {verifiedUid && (
                  <Button onClick={() => setStep('intent')}>
                    {t('common.continue')} <ArrowRight className="w-4 h-4 shrink-0" />
                  </Button>
                )}
              </div>
            </Card>

            {/* Clearly-labeled Demo Sandbox Shortcuts (dev-only) */}
            {IS_DEMO_ENABLED && (
            <Card variant="tint" padding="lg" className="lg:col-span-5 space-y-3">
              <Chip tone="amber">{t('onboarding.demoSandboxChip')}</Chip>
              <h2 className="text-lg font-bold text-[#1A2419]">{t('onboarding.demoSandboxTitle')}</h2>
              <p className="text-xs text-[#526050]">{t('onboarding.demoSandboxDesc')}</p>
              <div className="grid grid-cols-1 gap-2.5">
                <Button fullWidth onClick={() => enterDemoMode('demo_farmer_landed', language)}>
                  {t('onboarding.demoFarmerLanded')}
                </Button>
                <Button
                  fullWidth
                  variant="secondary"
                  onClick={() => enterDemoMode('demo_farmer_landless', language)}
                >
                  {t('onboarding.demoFarmerLandless')}
                </Button>
                <Button
                  fullWidth
                  variant="secondary"
                  onClick={() => enterDemoMode('demo_landowner', language)}
                >
                  {t('onboarding.demoLandowner')}
                </Button>
                <Button
                  fullWidth
                  variant="secondary"
                  onClick={() => enterDemoMode('demo_company_user', language)}
                >
                  {t('onboarding.demoCompanyVerified')}
                </Button>
                <Button
                  fullWidth
                  variant="ghost"
                  onClick={() => enterDemoMode('demo_company_pending', language)}
                >
                  {t('onboarding.demoCompanyPending')}
                </Button>
              </div>
            </Card>
            )}
          </div>
        )}

        {/* STEP 4: New User Only — "What do you want to do first?" */}
        {step === 'intent' && (
          <Card padding="lg" className="space-y-5">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-[#1A2419]">{t('howWillYouUse')}</h1>
              <p className="text-sm text-[#526050]">{t('onboarding.intentSubtitle')}</p>
            </div>

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4">
              {INTENT_CARDS.map((card) => {
                const selected = selectedIntent === card.intent;
                return (
                  <Card
                    key={card.intent}
                    padding="sm"
                    variant={selected ? 'highlight' : 'default'}
                    className="flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <img
                        src={card.img}
                        alt={t(card.titleKey)}
                        referrerPolicy="no-referrer"
                        className="w-full h-36 rounded-xl object-cover"
                      />
                      {card.badgeKey && (
                        <Chip tone="amber">
                          <Building2 className="w-3.5 h-3.5 shrink-0" /> {t(card.badgeKey)}
                        </Chip>
                      )}
                      <h2 className="text-base font-bold text-[#1A2419]">{t(card.titleKey)}</h2>
                      <p className="text-sm text-[#526050]">{t(card.descKey)}</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button
                        variant="ghost"
                        size="compact"
                        onClick={() => voice.speakText(`${t(card.titleKey)}. ${t(card.descKey)}`)}
                      >
                        <Headphones className="w-4 h-4 shrink-0" />
                        <span>{t('listen')}</span>
                      </Button>
                      <Button
                        size="compact"
                        variant={selected ? 'primary' : 'secondary'}
                        onClick={() => {
                          setSelectedIntent(card.intent);
                          setStep('profile');
                        }}
                      >
                        {selected ? t('onboarding.selected') : t('onboarding.choose')}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          </Card>
        )}

        {/* STEP 5: Minimal Profile + DPDP Consent with Audio */}
        {step === 'profile' && (
          <Card padding="lg" className="max-w-2xl mx-auto">
            <form onSubmit={handleFinishProfile} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1B5E20]">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>{t('onboarding.profileHeader')}</span>
                </div>
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() => voice.speakText(t('onboarding.profileListenScript'))}
                >
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>{t('listen')}</span>
                </Button>
              </div>

              <h1 className="text-2xl font-bold text-[#1A2419]">{t('onboarding.completeProfileTitle')}</h1>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {selectedIntent === 'company' && (
                  <>
                    <Field label={t('onboarding.companyLegalNameLabel')} className="sm:col-span-2">
                      <input
                        required
                        type="text"
                        value={companyLegalName}
                        onChange={(e) => setCompanyLegalName(e.target.value)}
                        placeholder={t('onboarding.companyLegalNameLabel')}
                        className={INPUT_CLASS}
                      />
                    </Field>
                    {!verifiedPhone && (
                      <Field label={t('onboarding.companyContactPhoneLabel')} className="sm:col-span-2">
                        <input
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={phoneInput}
                          onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, ''))}
                          placeholder="9876543210"
                          className={`${INPUT_CLASS} font-mono-num`}
                        />
                      </Field>
                    )}
                  </>
                )}

                <Field label={t('onboarding.fullNameLabel')} className="sm:col-span-2">
                  <div className="flex gap-2">
                    <input
                      required
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder={t('onboarding.fullNamePlaceholder')}
                      className={INPUT_CLASS}
                    />
                    <Button
                      variant="secondary"
                      size="compact"
                      aria-label={t('onboarding.speakNameAria')}
                      onClick={() =>
                        voice.listening ? voice.stopListening() : voice.startListening()
                      }
                    >
                      <Mic className="w-4 h-4 shrink-0" />
                      <span>{voice.listening ? t('common.stop') : t('common.speak')}</span>
                    </Button>
                  </div>
                </Field>

                <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="compact"
                    disabled={gpsBusy}
                    onClick={handleUseCurrentLocation}
                  >
                    <LocateFixed className="w-4 h-4 shrink-0" />
                    <span>{gpsBusy ? t('common.detecting_location') : t('common.use_current_location')}</span>
                  </Button>
                  {gpsNotice && (
                    <span className="text-xs text-[#1B5E20] font-medium">{gpsNotice}</span>
                  )}
                </div>

                <Field label={t('onboarding.stateLabel')}>
                  <select
                    value={stateName}
                    onChange={(e) => {
                      const next = LGD_LOCATIONS.find((s) => s.state === e.target.value) || LGD_LOCATIONS[0];
                      setStateName(next.state);
                      setDistrictName(next.districts[0].name);
                      setTalukName(next.districts[0].taluks[0].name);
                      setVillageName(next.districts[0].taluks[0].villages[0]);
                    }}
                    className={INPUT_CLASS}
                  >
                    {!LGD_LOCATIONS.some((s) => s.state === stateName) && stateName && (
                      <option value={stateName}>{stateName}</option>
                    )}
                    {LGD_LOCATIONS.map((s) => (
                      <option key={s.state} value={s.state}>
                        {s.state}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label={t('onboarding.districtLabel')}>
                  <select
                    value={districtName}
                    onChange={(e) => {
                      const nextD =
                        currentStateObj.districts.find((d) => d.name === e.target.value) ||
                        currentStateObj.districts[0];
                      setDistrictName(nextD.name);
                      setTalukName(nextD.taluks[0].name);
                      setVillageName(nextD.taluks[0].villages[0]);
                    }}
                    className={INPUT_CLASS}
                  >
                    {!currentStateObj.districts.some((d) => d.name === districtName) && districtName && (
                      <option value={districtName}>{districtName}</option>
                    )}
                    {currentStateObj.districts.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label={t('onboarding.talukLabel')}>
                  <select
                    value={talukName}
                    onChange={(e) => {
                      const nextT =
                        currentDistrictObj.taluks.find((tk) => tk.name === e.target.value) ||
                        currentDistrictObj.taluks[0];
                      setTalukName(nextT.name);
                      setVillageName(nextT.villages[0]);
                    }}
                    className={INPUT_CLASS}
                  >
                    {!currentDistrictObj.taluks.some((tk) => tk.name === talukName) && talukName && (
                      <option value={talukName}>{talukName}</option>
                    )}
                    {currentDistrictObj.taluks.map((tk) => (
                      <option key={tk.name} value={tk.name}>
                        {tk.name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label={t('onboarding.villageLabel')}>
                  <select
                    value={villageName}
                    onChange={(e) => setVillageName(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {!currentTalukObj.villages.some((v) => v === villageName) && villageName && (
                      <option value={villageName}>{villageName}</option>
                    )}
                    {currentTalukObj.villages.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <Card variant="tint" padding="sm" className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#1B5E20]">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{t('onboarding.dpdpTitle')}</span>
                </div>
                <p className="text-xs text-[#526050]">{t('onboarding.dpdpDesc')}</p>
                <label className="flex items-start gap-2.5 pt-1 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-1 h-5 w-5 accent-[#1B5E20]"
                  />
                  <span>{t('onboarding.dpdpCheckbox')}</span>
                </label>
              </Card>

              <Button type="submit" fullWidth disabled={!consentChecked || !nameInput.trim()}>
                {t('onboarding.finishEnter')}
              </Button>
            </form>
          </Card>
        )}
        </Screen>
      </main>
    </div>
  );
};
