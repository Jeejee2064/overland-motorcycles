'use client'

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import { useTranslations, useLocale } from 'next-intl';
import { shopWhatsappLink } from '@/lib/whatsapp';
import {
  Check, AlertCircle, MessageCircle, ChevronRight, ChevronLeft,
  Edit2, CreditCard, Tag, X, Loader2, MapPin,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import Navigation from '../../../components/Navigation';
import Footer from '../../../components/Footer';
import BookingCalendar from '../../../components/BookingCalendar';
import CFMotoCalendar from '../../../components/CFMotoCalendar';
import RebookRequest from '../../../components/booking/RebookRequest';
import { useRebookPrefill } from '../../../components/booking/useRebookPrefill';
import { checkBikesAvailableByModel } from '@/lib/supabase/bookings';
import { DEFAULT_PRICING, fetchPricingData, tiersForRental, computeRentalPrice, computeQuote, promoAmount } from '@/lib/pricing';
import { trackEvent, getSessionId, getVisitorId } from '@/lib/analytics/track';
import PhoneInput from 'react-phone-number-input';
import 'react-phone-number-input/style.css';

// ─── Modal ────────────────────────────────────────────────────
const Modal = ({ isOpen, onClose, type, message, onConfirm, t }) => {
  const locale = useLocale();
  if (!isOpen) return null;

  const modalTypes = {
    error:   { icon: AlertCircle,   iconColor: 'text-red-500',    bgColor: 'bg-red-50',    borderColor: 'border-red-200',    buttonColor: 'bg-red-500 hover:bg-red-600' },
    warning: { icon: AlertCircle,   iconColor: 'text-yellow-500', bgColor: 'bg-yellow-50', borderColor: 'border-yellow-200', buttonColor: 'bg-yellow-500 hover:bg-yellow-600' },
    info:    { icon: MessageCircle, iconColor: 'text-blue-500',   bgColor: 'bg-blue-50',   borderColor: 'border-blue-200',   buttonColor: 'bg-blue-500 hover:bg-blue-600' },
    contact: { icon: MessageCircle, iconColor: 'text-green-500',  bgColor: 'bg-green-50',  borderColor: 'border-green-200',  buttonColor: 'bg-green-500 hover:bg-green-600' },
  };

  const config = modalTypes[type] || modalTypes.info;
  const Icon   = config.icon;
  const title  = type === 'error' ? t('modalError')
    : type === 'warning' ? t('modalWarning')
    : type === 'contact' ? t('modalContact')
    : t('modalInfo');

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 20 }}
        className="bg-gray-900 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-gray-700"
      >
        <div className={`p-6 ${config.bgColor} ${config.borderColor} border-b`}>
          <div className="flex items-center gap-3">
            <Icon className={config.iconColor} size={28} />
            <h3 className="text-xl font-bold text-gray-900">{title}</h3>
          </div>
        </div>
        <div className="p-6">
          <p className="text-gray-300 leading-relaxed">{message}</p>
        </div>
        <div className="p-6 bg-gray-800/50 flex gap-3">
          {type === 'contact' && (
            <a href={shopWhatsappLink(locale)} target="_blank" rel="noopener noreferrer"
              className="flex-1 px-6 py-3 bg-green-500 hover:bg-green-600 text-white rounded-xl font-semibold transition text-center">
              {t('modalWhatsApp')}
            </a>
          )}
          {onConfirm && (
            <button onClick={() => { onConfirm(); onClose(); }}
              className={`flex-1 px-6 py-3 ${config.buttonColor} text-white rounded-xl font-semibold transition`}>
              {t('modalConfirm')}
            </button>
          )}
          <button onClick={onClose}
            className="px-6 py-3 bg-gray-700 hover:bg-gray-600 text-white rounded-xl font-semibold transition">
            {type === 'contact' ? t('modalGoBack') : t('modalClose')}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

// ─── Progress dots ────────────────────────────────────────────
const ProgressDots = ({ currentStep, totalSteps }) => (
  <div className="flex items-center justify-center gap-2 mb-4">
    {[...Array(totalSteps)].map((_, index) => {
      const step = index + 1;
      return (
        <motion.div key={step} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: index * 0.1 }}>
          <div className={`w-2 h-2 rounded-full transition duration-300 ${
            step === currentStep ? 'bg-yellow-400 scale-125' : step < currentStep ? 'bg-yellow-400/50' : 'bg-gray-600'
          }`} />
        </motion.div>
      );
    })}
  </div>
);

// ─── PromoCodeInput ───────────────────────────────────────────
const PromoCodeInput = ({ appliedPromo, onApply, onRemove, totalBeforeDiscount, t }) => {
  const [code, setCode]       = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const inputRef = useRef(null);

  const handleApply = async () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    setLoading(true);
    setError('');
    try {
      const res  = await fetch('/api/validate-promo-code', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed, totalBeforeDiscount }),
      });
      const data = await res.json();
      if (data.valid) {
        onApply({ code: trimmed, ...data });
        setCode('');
      } else {
        setError(data.error || 'Invalid promo code.');
      }
    } catch {
      setError('Could not validate code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = () => {
    onRemove();
    setCode('');
    setError('');
  };

  if (appliedPromo) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between bg-green-500/10 border border-green-500/50 rounded-xl px-4 py-3"
      >
        <div className="flex items-center gap-2">
          <Tag size={16} className="text-green-400" />
          <span className="text-green-400 font-bold text-sm">{appliedPromo.code}</span>
          <span className="text-green-300 text-xs">
            −{appliedPromo.discountValue}% (−${appliedPromo.discountAmount.toFixed(2)})
          </span>
        </div>
        <button type="button" aria-label={t('removePromo')} onClick={handleRemove} className="text-gray-400 hover:text-red-400 transition-colors ml-2">
          <X size={16} />
        </button>
      </motion.div>
    );
  }

  return (
    <div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Tag size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            name="promoCode"
            autoComplete="off"
            spellCheck={false}
            aria-label={t('promoPlaceholder')}
            value={code}
            onChange={(e) => { setCode(e.target.value.toUpperCase()); setError(''); }}
            onKeyDown={(e) => e.key === 'Enter' && handleApply()}
            placeholder={t('promoPlaceholder')}
            className="w-full pl-9 pr-3 py-3 rounded-xl border-2 border-gray-700 bg-gray-900/50 text-white outline-none focus:border-yellow-400 transition text-sm uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal"
          />
        </div>
        <motion.button
          onClick={handleApply}
          disabled={!code.trim() || loading}
          whileHover={code.trim() && !loading ? { scale: 1.03 } : {}}
          whileTap={code.trim() && !loading ? { scale: 0.97 } : {}}
          className={`px-5 py-3 rounded-xl font-bold text-sm transition flex items-center gap-2 ${
            code.trim() && !loading
              ? 'bg-yellow-400 text-gray-900 hover:bg-yellow-300'
              : 'bg-gray-700 text-gray-500 cursor-not-allowed'
          }`}
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : 'Apply'}
        </motion.button>
      </div>
      <AnimatePresence>
        {error && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="text-red-400 text-xs mt-1.5 flex items-center gap-1"
          >
            <AlertCircle size={12} /> {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
};

// ─── Main page ────────────────────────────────────────────────
const BookingPage = () => {
  const t = useTranslations('BookingPage');

  const LOCATIONS = {
    'Panama City': {
      id: 'Panama City',
      label: t('locationPanamaCityLabel'),
      models: ['Himalayan', 'CFMoto700'],
    },
    'Playa Coronado': {
      id: 'Playa Coronado',
      label: t('locationCoronadoLabel'),
      models: ['Himalayan'],
    },
  };

  const MODELS = {
    Himalayan: {
      id: 'Himalayan',
      label:      t('modelHimalayanLabel'),
      shortLabel: t('modelHimalayanShort'),
      cc: '450cc',
      maxBikes: 6,
      image: '/himalayan.jpg',
      specs: [t('modelHimalayanSpec1'), t('modelHimalayanSpec2'), t('modelHimalayanSpec3')],
    },
    CFMoto700: {
      id: 'CFMoto700',
      label:      t('modelCFMotoLabel'),
      shortLabel: t('modelCFMotoShort'),
      cc: '700cc',
      maxBikes: 1,
      image: '/CFMoto.jpeg',
      specs: [t('modelCFMotoSpec1'), t('modelCFMotoSpec2'), t('modelCFMotoSpec3')],
    },
  };

  const [pricingTables, setPricingTables]       = useState(DEFAULT_PRICING);
  const [pricingPeriods, setPricingPeriods]     = useState([]);
  useEffect(() => { fetchPricingData().then(d => { setPricingTables(d.pricing); setPricingPeriods(d.periods); }); }, []);

  const [currentStep, setCurrentStep]             = useState(1);
  const [selectedLocation, setSelectedLocation]   = useState(null);
  const [selectedModel, setSelectedModel]         = useState(null);
  const [startDate, setStartDate]                 = useState('');
  const [endDate, setEndDate]                     = useState('');
  const [validationError, setValidationError]     = useState('');
  const [availabilityError, setAvailabilityError] = useState('');
  const [isSubmitting, setIsSubmitting]           = useState(false);
  const [acceptedTerms, setAcceptedTerms]         = useState(false);
  const [appliedPromo, setAppliedPromo]           = useState(null);
  const [additionalRiders, setAdditionalRiders]   = useState([]);
  const [modal, setModal] = useState({ isOpen: false, type: 'info', message: '', onConfirm: null });
  const [formData, setFormData] = useState({
    firstName: '', lastName: '', email: '', phone: '',
    country: '', bikeQuantity: '1', specialRequests: '', hearAboutUs: '',
  });

  const searchParams = useSearchParams();

  // Returning customer arriving through a "book again" link.
  const rebook = useRebookPrefill((customer) => setFormData(prev => ({ ...prev, ...customer })));
  const forgetCustomer = () => {
    setFormData(prev => ({ ...prev, firstName: '', lastName: '', email: '', phone: '', country: '' }));
    rebook.reset();
  };
  const rebookSelection = {
    location: selectedLocation, model: selectedModel, start: startDate, end: endDate, bikes: formData.bikeQuantity,
  };

  useEffect(() => {
    const start    = searchParams.get('start');
    const end      = searchParams.get('end');
    const bikes    = searchParams.get('bikes');
    const model    = searchParams.get('model');
    const location = searchParams.get('location');

    const hasLocation = location && LOCATIONS[location];
    if (hasLocation) setSelectedLocation(location);

    // Le modèle de l'URL n'est accepté que s'il est compatible avec le lieu
    // (ex. ?location=Playa Coronado&model=CFMoto700 est une combinaison invalide —
    // on ignore le modèle et on renvoie l'utilisateur choisir un modèle valide).
    const modelValidForLocation = model && MODELS[model] && (!hasLocation || LOCATIONS[location].models.includes(model));

    if (modelValidForLocation) {
      setSelectedModel(model);
      if (hasLocation) {
        if (start && end) {
          setCurrentStep(5);
        } else {
          setCurrentStep(model === 'CFMoto700' ? 4 : 3);
        }
      } else {
        setCurrentStep(1);
      }
    } else if (hasLocation) {
      setCurrentStep(2);
    }
    if (start) setStartDate(start);
    if (end)   setEndDate(end);
    if (bikes) setFormData(prev => ({ ...prev, bikeQuantity: bikes }));
    if (start && end) validateDates(start, end);
  }, [searchParams]);

  // Si le lieu change pour un endroit qui n'offre pas le modèle déjà choisi
  // (ex. Playa Coronado + CFMoto700), on réinitialise le modèle et on renvoie
  // l'utilisateur à l'étape de sélection du modèle s'il était déjà plus loin.
  useEffect(() => {
    if (selectedLocation && selectedModel && !LOCATIONS[selectedLocation].models.includes(selectedModel)) {
      setSelectedModel(null);
      setCurrentStep(prev => (prev > 2 ? 2 : prev));
    }
  }, [selectedLocation]);

  const showModal  = (type, message, onConfirm = null) => setModal({ isOpen: true, type, message, onConfirm });
  const closeModal = () => setModal({ isOpen: false, type: 'info', message: '', onConfirm: null });

  const currentModelConfig = selectedModel ? MODELS[selectedModel] : null;

  const parseLocalDate = (dateStr) => {
    if (!dateStr) return new Date();
    const [y, m, d] = dateStr.split('-');
    return new Date(parseInt(y), parseInt(m) - 1, parseInt(d), 12, 0, 0);
  };

  const formatLocalDate = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const formatDisplayDate = (dateStr) => {
    if (!dateStr) return '';
    return parseLocalDate(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const validateDates = (start, end) => {
    if (!start || !end) { setValidationError(t('validationSelectDates')); return false; }
    const startD = parseLocalDate(start);
    const endD   = parseLocalDate(end);
    const minAdv = new Date(); minAdv.setHours(0,0,0,0); minAdv.setDate(minAdv.getDate() + 2);
    if (startD < minAdv) { setValidationError(''); showModal('contact', t('validation48Hours')); return false; }
    const days = Math.round((endD - startD) / (1000 * 60 * 60 * 24)) + 1;
    if (days < 2) { setValidationError(t('validationMinimum2Days')); return false; }
    setValidationError('');
    return true;
  };

  // Returns { ok, available } so callers can react immediately (popup, block
  // navigation, …) instead of relying on the (async) availabilityError state.
  const checkAvailability = async (start, end, qty) => {
    try {
      // Coronado is a hard location filter (only Coronado-stationed bikes count);
      // Panama City stays pooled/soft across the whole fleet, matching today's behavior.
      const locationFilter = selectedLocation === 'Playa Coronado' ? selectedLocation : null;
      const available = await checkBikesAvailableByModel(start, end, selectedModel, locationFilter);
      const needed    = parseInt(qty);
      if (available < needed) {
        setAvailabilityError(t('availabilityError', { available, model: currentModelConfig?.shortLabel ?? '' }));
        return { ok: false, available };
      }
      setAvailabilityError('');
      return { ok: true, available };
    } catch {
      setAvailabilityError(t('availabilityCheckFailed'));
      return { ok: false, available: null };
    }
  };

  const handleDateRangeChange = async (range) => {
    const start = formatLocalDate(range.startDate);
    const end   = formatLocalDate(range.endDate);
    setStartDate(start);
    setEndDate(end);
    setAppliedPromo(null); // reset promo when dates change
    if (start && end) {
      validateDates(start, end);
      await checkAvailability(start, end, formData.bikeQuantity);
    }
  };

  const handleChange = async (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (name === 'bikeQuantity') {
      setAppliedPromo(null); // reset promo when quantity changes
      if (startDate && endDate && selectedModel) {
        await checkAvailability(startDate, endDate, value);
      }
    }
  };

  // Bike quantity buttons on step 3 set formData directly (not via handleChange),
  // so re-check availability here too — otherwise bumping from 1 → 3 bikes after
  // dates are already picked slips through until the payment step.
  const handleBikeQuantitySelect = async (num) => {
    const qty = num.toString();
    setFormData(prev => ({ ...prev, bikeQuantity: qty }));
    setAppliedPromo(null);
    if (startDate && endDate) {
      await checkAvailability(startDate, endDate, qty);
    }
  };

  // Re-verify availability at the moment the user clicks Continue on the
  // calendar step, and surface it as a popup — catches both the case above
  // and someone else grabbing the last bike in the seconds since selection.
  const handleContinueFromDates = async () => {
    if (!canProceedStep5) return;
    const { ok, available } = await checkAvailability(startDate, endDate, formData.bikeQuantity);
    if (!ok) {
      showModal(
        'error',
        available !== null
          ? t('availabilityErrorSubmit', { available, model: currentModelConfig?.shortLabel ?? '' })
          : t('availabilityCheckFailed')
      );
      return;
    }
    setCurrentStep(5);
  };

  const calculateDays = () => {
    if (!startDate || !endDate) return 0;
    return Math.round(Math.abs(parseLocalDate(endDate) - parseLocalDate(startDate)) / (1000 * 60 * 60 * 24)) + 1;
  };

  const calculatePrice = () => {
    const days = calculateDays();
    if (days === 0) return 0;
    return computeRentalPrice(tiersForRental(pricingTables, pricingPeriods, selectedModel ?? 'Himalayan', startDate), days);
  };

  const rentalPrice      = calculatePrice();
  const numBikes         = selectedModel === 'CFMoto700' ? 1 : (parseInt(formData.bikeQuantity) || 1);
  const totalRentalPrice = rentalPrice * numBikes;

  // Promo applied to base rental before tax + fees (recomputed so that it follows
  // the current total, e.g. after a model change)
  const promoDiscount = appliedPromo
    ? promoAmount(appliedPromo.discountType, appliedPromo.discountValue, totalRentalPrice)
    : 0;
  const {
    discountedRental, itbmsTax, subtotalWithTax, cardFee,
    totalWithAllFees, totalDeposit, downPayment, remainingPayment,
  } = computeQuote({ rentalTotal: totalRentalPrice, promoDiscount, bikes: numBikes });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const locationFilter = selectedLocation === 'Playa Coronado' ? selectedLocation : null;
      const available = await checkBikesAvailableByModel(startDate, endDate, selectedModel, locationFilter);
      if (available < numBikes) {
        showModal('error', t('availabilityErrorSubmit', { available, model: currentModelConfig?.shortLabel ?? '' }));
        setIsSubmitting(false);
        return;
      }
      const response = await fetch('/api/create-paguelofacil-payment', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName:        formData.firstName,
          lastName:         formData.lastName,
          email:            formData.email,
          phone:            formData.phone,
          country:          formData.country,
          downPayment,
          startDate,
          endDate,
          bikeQuantity:    numBikes,
          motorcycleModel: selectedModel,
          pickupLocation:  selectedLocation,
          promoCode:       appliedPromo?.code ?? null,
          additionalRiders: additionalRiders.map(r => ({
            first_name: r.firstName,
            last_name:  r.lastName,
            email:      r.email,
            phone:      r.phone,
          })),
          analytics: {
            session_id: getSessionId(),
            visitor_id: getVisitorId(),
          },
        }),
      });
      const { url, error, code } = await response.json();
      if (code === 'PRICE_CHANGED' || code === 'PROMO_INVALID') {
        const fresh = await fetchPricingData();
        setPricingTables(fresh.pricing);
        setPricingPeriods(fresh.periods);
        setAppliedPromo(null);
        throw new Error(t('priceChanged'));
      }
      if (error) throw new Error(error);
      if (!url)  throw new Error(t('missingPaymentUrl'));
      window.location.href = url;
    } catch (error) {
      showModal('error', error.message || t('bookingError'));
      setIsSubmitting(false);
    }
  };

  const canProceedStep2 = selectedLocation !== null;
  const canProceedStep3 = selectedModel !== null;
  const canProceedStep5 = startDate && endDate && !validationError && !availabilityError;
  const canProceedStep6 =
    formData.firstName.trim() && formData.lastName.trim() && formData.email.trim() && formData.phone.trim() && formData.country.trim() &&
    additionalRiders.every(r => r.firstName.trim() && r.lastName.trim() && r.email.trim() && r.phone.trim());

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [currentStep]);

  useEffect(() => {
    trackEvent('funnel', `wizard_step_${currentStep}`, { step: currentStep });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep]);

  useEffect(() => {
    if (selectedModel === 'CFMoto700') { setAdditionalRiders([]); return; }
    const count = Math.max(0, (parseInt(formData.bikeQuantity) || 1) - 1);
    setAdditionalRiders(prev =>
      Array.from({ length: count }, (_, i) =>
        prev[i] || { firstName: '', lastName: '', email: '', phone: '' }
      )
    );
  }, [formData.bikeQuantity, selectedModel]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-black text-white">
      <Navigation />

      {modal.isOpen && (
        <Modal isOpen={modal.isOpen} onClose={closeModal} type={modal.type} message={modal.message} onConfirm={modal.onConfirm} t={t} />
      )}

      <div className="min-h-screen pt-24 pb-6 px-4 flex items-center justify-center">
        <div className="w-full max-w-4xl">
          <ProgressDots currentStep={currentStep} totalSteps={6} />

          {rebook.status === 'prefilled' && (
            <div role="status" className="mb-4 rounded-xl border border-green-500/40 bg-green-500/10 px-4 py-3 text-sm text-green-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>{t('rebookWelcome', { name: rebook.name })}</span>
              <button type="button" onClick={forgetCustomer} className="text-xs text-gray-300 underline underline-offset-4 hover:text-white">
                {t('rebookNotMe')}
              </button>
            </div>
          )}
          {rebook.status === 'invalid' && (
            <div role="alert" className="mb-4 rounded-xl border border-yellow-500/50 bg-yellow-500/10 px-4 py-3 text-sm text-yellow-300">
              {t('rebookInvalid')}
            </div>
          )}

          <AnimatePresence mode="wait">

            {/* ── STEP 1: Pickup Location ── */}
            {currentStep === 1 && (
              <motion.div key="step1" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} transition={{ duration: 0.4 }}>
                <div className="text-center mb-6">
                  <h2 className="text-2xl md:text-3xl font-black text-white mb-2">{t('step1Title')}</h2>
                  <p className="text-gray-400 text-sm md:text-base max-w-2xl mx-auto">{t('step1Subtitle')}</p>
                </div>

                <div className="grid md:grid-cols-2 gap-4 mb-6">
                  {Object.values(LOCATIONS).map((location) => (
                    <motion.button key={location.id} type="button" aria-pressed={selectedLocation === location.id}
                      onClick={() => setSelectedLocation(location.id)}
                      whileHover={{ scale: 1.02, y: -4 }} whileTap={{ scale: 0.98 }}
                      className={`relative rounded-2xl border-2 p-6 text-left transition ${
                        selectedLocation === location.id ? 'border-yellow-400 bg-yellow-400/10 shadow-xl shadow-yellow-400/20' : 'border-gray-700 bg-gray-800/50 hover:border-gray-500'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <MapPin size={28} className="text-yellow-400" />
                        {selectedLocation === location.id && (
                          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="bg-yellow-400 rounded-full p-1.5">
                            <Check size={16} className="text-gray-900" />
                          </motion.div>
                        )}
                      </div>
                      <h3 className="text-lg font-black text-white">{location.label}</h3>
                    </motion.button>
                  ))}
                </div>

                {rebook.status !== 'prefilled' && <RebookRequest selection={rebookSelection} />}

                <motion.button onClick={() => setCurrentStep(2)} disabled={!canProceedStep2}
                  whileHover={canProceedStep2 ? { scale: 1.02 } : {}} whileTap={canProceedStep2 ? { scale: 0.98 } : {}}
                  className={`w-full py-4 md:py-5 font-black text-lg md:text-xl rounded-2xl shadow-2xl transition flex items-center justify-center gap-3 ${
                    canProceedStep2 ? 'bg-gradient-to-r from-yellow-400 to-yellow-500 text-gray-900 hover:shadow-yellow-400/50' : 'bg-gray-700 text-gray-500 cursor-not-allowed'
                  }`}>
                  {t('stepContinue')} <ChevronRight size={24} />
                </motion.button>
              </motion.div>
            )}

            {/* ── STEP 2: Model Selection ── */}
            {currentStep === 2 && (
              <motion.div key="step2" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} transition={{ duration: 0.4 }}>
                <div className="text-center mb-6">
                  <h2 className="text-2xl md:text-3xl font-black text-white mb-2">{t('step2Title')}</h2>
                </div>

                <div className={`grid gap-4 mb-6 ${
                  Object.values(MODELS).filter(m => LOCATIONS[selectedLocation]?.models.includes(m.id)).length === 1
                    ? 'max-w-md mx-auto'
                    : 'md:grid-cols-2'
                }`}>
                  {Object.values(MODELS)
                    .filter(model => LOCATIONS[selectedLocation]?.models.includes(model.id))
                    .map((model) => (
                    <motion.button key={model.id} type="button" aria-pressed={selectedModel === model.id}
                      onClick={() => { setSelectedModel(model.id); setFormData(prev => ({ ...prev, bikeQuantity: '1' })); setAvailabilityError(''); setAppliedPromo(null); }}
                      whileHover={{ scale: 1.02, y: -4 }} whileTap={{ scale: 0.98 }}
                      className={`relative rounded-2xl border-2 overflow-hidden transition text-left ${
                        selectedModel === model.id ? 'border-yellow-400 shadow-xl shadow-yellow-400/20' : 'border-gray-700 hover:border-gray-500'
                      }`}
                    >
                      <div className="relative h-44 bg-gray-800 overflow-hidden">
                        <Image src={model.image} alt={model.label} fill className="object-cover"
                          onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                        <div className="absolute top-3 right-3 bg-yellow-400 text-gray-900 text-xs font-black px-2 py-1 rounded-lg">
                          {model.cc}
                        </div>
                        {selectedModel === model.id && (
                          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
                            className="absolute top-3 left-3 bg-yellow-400 rounded-full p-1.5">
                            <Check size={16} className="text-gray-900" />
                          </motion.div>
                        )}
                      </div>
                      <div className={`p-4 ${selectedModel === model.id ? 'bg-yellow-400/10' : 'bg-gray-800/50'}`}>
                        <h3 className="text-lg font-black text-white mb-1">{model.label}</h3>
                        <ul className="space-y-1">
                          {model.specs.map((spec, i) => (
                            <li key={i} className="text-xs text-gray-400 flex items-center gap-1.5">
                              <Check size={10} className="text-yellow-400 flex-shrink-0" />{spec}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </motion.button>
                  ))}
                </div>

                <div className="flex gap-4">
                  <motion.button onClick={() => setCurrentStep(1)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    className="px-6 md:px-8 py-4 md:py-5 bg-gray-700 hover:bg-gray-600 text-white font-bold text-base md:text-lg rounded-2xl transition flex items-center gap-2">
                    <ChevronLeft size={20} /><span className="hidden sm:inline">{t('stepBack')}</span>
                  </motion.button>
                  <motion.button onClick={() => setCurrentStep(selectedModel === 'CFMoto700' ? 4 : 3)} disabled={!canProceedStep3}
                    whileHover={canProceedStep3 ? { scale: 1.02 } : {}} whileTap={canProceedStep3 ? { scale: 0.98 } : {}}
                    className={`flex-1 py-4 md:py-5 font-black text-lg md:text-xl rounded-2xl shadow-2xl transition flex items-center justify-center gap-3 ${
                      canProceedStep3 ? 'bg-gradient-to-r from-yellow-400 to-yellow-500 text-gray-900 hover:shadow-yellow-400/50' : 'bg-gray-700 text-gray-500 cursor-not-allowed'
                    }`}>
                    {t('stepContinue')} <ChevronRight size={24} />
                  </motion.button>
                </div>
              </motion.div>
            )}

            {/* ── STEP 3: Bike Quantity ── */}
            {currentStep === 3 && (
              <motion.div key="step3-quantity" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} transition={{ duration: 0.4 }}>
                <div className="text-center mb-6">
                  <h2 className="text-2xl md:text-3xl font-black text-white mb-2">{t('howManyBikes')}</h2>
                  <div className="inline-flex items-center gap-2 bg-yellow-400/10 border border-yellow-400/30 rounded-full px-4 py-1.5 mt-2">
                    <span className="text-yellow-400 text-sm font-bold">{currentModelConfig?.label}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 md:grid-cols-6 gap-2 md:gap-3 mb-6">
                  {[1, 2, 3, 4, 5, 6].map((num) => (
                    <motion.button key={num} type="button" aria-pressed={formData.bikeQuantity === num.toString()}
                      onClick={() => handleBikeQuantitySelect(num)}
                      whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                      className={`relative p-3 rounded-xl border-2 transition ${
                        formData.bikeQuantity === num.toString()
                          ? 'border-yellow-400 bg-yellow-400/10 shadow-lg shadow-yellow-400/20'
                          : 'border-gray-700 bg-gray-800/50 hover:border-gray-600'
                      }`}>
                      <div className="text-2xl font-black text-yellow-400">{num}</div>
                      <div className="text-xs text-gray-400">{num === 1 ? t('bike') : t('bikes')}</div>
                      {formData.bikeQuantity === num.toString() && (
                        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
                          className="absolute -top-1.5 -right-1.5 bg-yellow-400 rounded-full p-0.5">
                          <Check size={12} className="text-gray-900" />
                        </motion.div>
                      )}
                    </motion.button>
                  ))}
                </div>

                {availabilityError && (
                  <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
                    className="mb-3 p-3 bg-red-500/10 border border-red-500/50 rounded-xl flex items-start gap-3">
                    <AlertCircle className="text-red-400 flex-shrink-0 mt-1" size={18} />
                    <p className="text-red-300 text-sm">{availabilityError}</p>
                  </motion.div>
                )}

                <div className="flex gap-4">
                  <motion.button onClick={() => setCurrentStep(2)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    className="px-6 md:px-8 py-4 md:py-5 bg-gray-700 hover:bg-gray-600 text-white font-bold text-base md:text-lg rounded-2xl transition flex items-center gap-2">
                    <ChevronLeft size={20} /><span className="hidden sm:inline">{t('stepBack')}</span>
                  </motion.button>
                  <motion.button onClick={() => setCurrentStep(4)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    className="flex-1 py-4 md:py-5 font-black text-lg md:text-xl rounded-2xl shadow-2xl transition flex items-center justify-center gap-3 bg-gradient-to-r from-yellow-400 to-yellow-500 text-gray-900 hover:shadow-yellow-400/50">
                    {t('stepContinue')} <ChevronRight size={24} />
                  </motion.button>
                </div>
              </motion.div>
            )}

            {/* ── STEP 4: Dates ── */}
            {currentStep === 4 && (
              <motion.div key="step4-dates" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} transition={{ duration: 0.4 }}>
                <div className="text-center mb-4">
                  <h2 className="text-2xl md:text-3xl font-black text-white mb-1">{t('step3Title')}</h2>
                  <div className="inline-flex items-center gap-2 bg-yellow-400/10 border border-yellow-400/30 rounded-full px-4 py-1.5 mt-2">
                    <span className="text-yellow-400 text-sm font-bold">{currentModelConfig?.label}</span>
                  </div>
                </div>

                <div className="mb-4">
                  {selectedModel === 'CFMoto700'
                    ? <CFMotoCalendar onDateRangeChange={handleDateRangeChange} />
                    : <BookingCalendar onDateRangeChange={handleDateRangeChange} location={selectedLocation} />
                  }
                </div>

                {availabilityError && (
                  <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
                    className="mb-3 p-3 bg-red-500/10 border border-red-500/50 rounded-xl flex items-start gap-3">
                    <AlertCircle className="text-red-400 flex-shrink-0 mt-1" size={18} />
                    <p className="text-red-300 text-sm">{availabilityError}</p>
                  </motion.div>
                )}

                {validationError && (
                  <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
                    className="mb-3 p-3 bg-yellow-500/10 border border-yellow-500/50 rounded-xl flex items-start gap-3">
                    <AlertCircle className="text-yellow-400 flex-shrink-0 mt-1" size={18} />
                    <p className="text-yellow-300 text-sm">{validationError}</p>
                  </motion.div>
                )}

                {calculateDays() > 0 && !validationError && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                    className="mb-4 bg-gradient-to-br from-yellow-400/10 to-yellow-500/5 rounded-xl p-4 border border-yellow-400/30">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs text-gray-400">{formatDisplayDate(startDate)} → {formatDisplayDate(endDate)}</div>
                        <div className="text-lg font-bold text-white mt-1">
                          {calculateDays()} {calculateDays() === 1 ? t('day') : t('days')}
                          {selectedModel === 'Himalayan' && ` × ${formData.bikeQuantity} ${parseInt(formData.bikeQuantity) === 1 ? t('bike') : t('bikes')}`}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-gray-400">{t('rentalPrice')}</div>
                        <div className="text-2xl font-black text-yellow-400">${totalRentalPrice.toFixed(2)}</div>
                      </div>
                    </div>
                  </motion.div>
                )}

                <div className="flex gap-4">
                  <motion.button onClick={() => setCurrentStep(selectedModel === 'CFMoto700' ? 2 : 3)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    className="px-6 md:px-8 py-4 md:py-5 bg-gray-700 hover:bg-gray-600 text-white font-bold text-base md:text-lg rounded-2xl transition flex items-center gap-2">
                    <ChevronLeft size={20} /><span className="hidden sm:inline">{t('stepBack')}</span>
                  </motion.button>
                  <motion.button onClick={handleContinueFromDates} disabled={!canProceedStep5}
                    whileHover={canProceedStep5 ? { scale: 1.02 } : {}} whileTap={canProceedStep5 ? { scale: 0.98 } : {}}
                    className={`flex-1 py-4 md:py-5 font-black text-lg md:text-xl rounded-2xl shadow-2xl transition flex items-center justify-center gap-3 ${
                      canProceedStep5 ? 'bg-gradient-to-r from-yellow-400 to-yellow-500 text-gray-900 hover:shadow-yellow-400/50' : 'bg-gray-700 text-gray-500 cursor-not-allowed'
                    }`}>
                    {t('stepContinue')} <ChevronRight size={24} />
                  </motion.button>
                </div>
              </motion.div>
            )}

            {/* ── STEP 5: Personal Information ── */}
            {currentStep === 5 && (
              <motion.div key="step5-info" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} transition={{ duration: 0.4 }}>
                <div className="text-center mb-6">
                  <h2 className="text-2xl md:text-3xl font-black text-white mb-2">{t('step4Title')}</h2>
                  <p className="text-gray-400 text-sm md:text-base max-w-2xl mx-auto">{t('step4Subtitle')}</p>
                </div>

                {rebook.status !== 'prefilled' && <RebookRequest selection={rebookSelection} initialEmail={formData.email} />}

                <div className="grid md:grid-cols-2 gap-4 mb-6">
                  {[
                    { label: t('firstName'), name: 'firstName', type: 'text',  placeholder: 'John' },
                    { label: t('lastName'),  name: 'lastName',  type: 'text',  placeholder: 'Doe' },
                    { label: t('email'),     name: 'email',     type: 'email', placeholder: 'john@example.com' },
                  ].map(({ label, name, type, placeholder }) => (
                    <div key={name}>
                      <label htmlFor={`booking-${name}`} className="block text-xs font-semibold text-gray-300 mb-1">{label} *</label>
                      <input id={`booking-${name}`} autoComplete={name === 'firstName' ? 'given-name' : name === 'lastName' ? 'family-name' : 'email'} type={type} name={name} value={formData[name]} onChange={handleChange} required
                        className="w-full px-3 py-3 rounded-xl border-2 border-gray-700 bg-gray-900/50 text-white outline-none focus:border-yellow-400 transition text-base"
                        placeholder={placeholder} />
                    </div>
                  ))}
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">{t('phone')} *</label>
                    <PhoneInput international defaultCountry="US" value={formData.phone}
                      onChange={(value) => handleChange({ target: { name: 'phone', value: value || '' } })}
                      className="phone-input-dark" />
                  </div>
                  <div>
                    <label htmlFor="booking-country" className="block text-xs font-semibold text-gray-300 mb-1">{t('country')} *</label>
                    <input id="booking-country" autoComplete="country-name" type="text" name="country" value={formData.country} onChange={handleChange} required
                      className="w-full px-3 py-3 rounded-xl border-2 border-gray-700 bg-gray-900/50 text-white outline-none focus:border-yellow-400 transition text-base"
                      placeholder="USA" />
                  </div>
                  <div>
                    <label htmlFor="booking-hearAboutUs" className="block text-xs font-semibold text-gray-300 mb-1">{t('hearAboutUs')}</label>
                    <select id="booking-hearAboutUs" name="hearAboutUs" value={formData.hearAboutUs} onChange={handleChange}
                      className="w-full px-3 py-3 rounded-xl border-2 border-gray-700 bg-gray-900/50 text-white outline-none focus:border-yellow-400 transition text-base">
                      <option value="">{t('selectOption')}</option>
                      <option value="google">{t('hearAboutOption1')}</option>
                      <option value="social">{t('hearAboutOption2')}</option>
                      <option value="friend">{t('hearAboutOption3')}</option>
                      <option value="blog">{t('hearAboutOption4')}</option>
                      <option value="other">{t('hearAboutOption5')}</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label htmlFor="booking-specialRequests" className="block text-xs font-semibold text-gray-300 mb-1">{t('specialRequests')}</label>
                    <textarea id="booking-specialRequests" name="specialRequests" value={formData.specialRequests} onChange={handleChange} rows={3}
                      className="w-full px-3 py-3 rounded-xl border-2 border-gray-700 bg-gray-900/50 text-white outline-none focus:border-yellow-400 transition text-base resize-none"
                      placeholder={t('specialRequestsPlaceholder')} />
                  </div>
                </div>

                {/* Additional riders */}
                {additionalRiders.length > 0 && (
                  <div className="mt-4">
                    <h3 className="text-sm font-bold text-yellow-400 mb-3">{t('additionalRidersTitle')}</h3>
                    {additionalRiders.map((rider, idx) => (
                      <div key={idx} className="mb-5 p-4 rounded-xl border border-gray-700 bg-gray-800/40">
                        <p className="text-xs font-semibold text-gray-400 mb-3">{t('riderLabel')} {idx + 2}</p>
                        <div className="grid md:grid-cols-2 gap-3">
                          {[
                            { label: t('firstName'), field: 'firstName', type: 'text',  placeholder: 'Jane' },
                            { label: t('lastName'),  field: 'lastName',  type: 'text',  placeholder: 'Doe' },
                            { label: t('email'),     field: 'email',     type: 'email', placeholder: 'jane@example.com' },
                          ].map(({ label, field, type, placeholder }) => (
                            <div key={field}>
                              <label htmlFor={`rider-${idx}-${field}`} className="block text-xs font-semibold text-gray-300 mb-1">{label} *</label>
                              <input
                                id={`rider-${idx}-${field}`}
                                type={type}
                                value={rider[field]}
                                onChange={(e) => {
                                  const updated = [...additionalRiders];
                                  updated[idx] = { ...updated[idx], [field]: e.target.value };
                                  setAdditionalRiders(updated);
                                }}
                                required
                                className="w-full px-3 py-3 rounded-xl border-2 border-gray-700 bg-gray-900/50 text-white outline-none focus:border-yellow-400 transition text-base"
                                placeholder={placeholder}
                              />
                            </div>
                          ))}
                          <div>
                            <label className="block text-xs font-semibold text-gray-300 mb-1">{t('phone')} *</label>
                            <PhoneInput
                              international
                              defaultCountry="US"
                              value={rider.phone}
                              onChange={(value) => {
                                const updated = [...additionalRiders];
                                updated[idx] = { ...updated[idx], phone: value || '' };
                                setAdditionalRiders(updated);
                              }}
                              className="phone-input-dark"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-4">
                  <motion.button onClick={() => setCurrentStep(4)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    className="px-6 md:px-8 py-4 md:py-5 bg-gray-700 hover:bg-gray-600 text-white font-bold text-base md:text-lg rounded-2xl transition flex items-center gap-2">
                    <ChevronLeft size={20} /><span className="hidden sm:inline">{t('stepBack')}</span>
                  </motion.button>
                  <motion.button onClick={() => setCurrentStep(6)} disabled={!canProceedStep6}
                    whileHover={canProceedStep6 ? { scale: 1.02 } : {}} whileTap={canProceedStep6 ? { scale: 0.98 } : {}}
                    className={`flex-1 py-4 md:py-5 font-black text-lg md:text-xl rounded-2xl shadow-2xl transition flex items-center justify-center gap-3 ${
                      canProceedStep6 ? 'bg-gradient-to-r from-yellow-400 to-yellow-500 text-gray-900 hover:shadow-yellow-400/50' : 'bg-gray-700 text-gray-500 cursor-not-allowed'
                    }`}>
                    {t('stepContinue')} <ChevronRight size={24} />
                  </motion.button>
                </div>
              </motion.div>
            )}

            {/* ── STEP 6: Review & Pay ── */}
            {currentStep === 6 && (
              <motion.div key="step6-review" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} transition={{ duration: 0.4 }}>
                <div className="text-center mb-6">
                  <h2 className="text-2xl md:text-3xl font-black text-white mb-2">{t('summaryTitle')}</h2>
                  <p className="text-gray-400 text-sm md:text-base max-w-2xl mx-auto">{t('summarySubtitle')}</p>
                </div>

                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                  className="bg-gradient-to-br from-gray-800 to-gray-900 rounded-2xl p-4 md:p-6 border border-yellow-400/30 mb-6">

                  {/* Bikes & dates */}
                  <div className="flex items-center justify-between mb-4 pb-4 border-b border-gray-700">
                    <h3 className="text-lg font-black text-white">{t('summaryMotorcycles')} & {t('summaryDates')}</h3>
                    <button onClick={() => setCurrentStep(2)}
                      className="p-2 rounded-lg bg-yellow-400/10 hover:bg-yellow-400/20 text-yellow-400 transition text-xs flex items-center gap-1">
                      <Edit2 size={14} /><span className="hidden sm:inline">{t('stepChange')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4 pb-4 border-b border-gray-700">
                    <div>
                      <div className="text-xs text-gray-400">{t('summaryLocation')}</div>
                      <div className="text-sm font-black text-yellow-400">{LOCATIONS[selectedLocation]?.label}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">{t('summaryModel')}</div>
                      <div className="text-sm font-black text-yellow-400">{currentModelConfig?.shortLabel}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">{t('summaryMotorcycles')}</div>
                      <div className="text-xl font-black text-yellow-400">{numBikes}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">{t('duration')}</div>
                      <div className="text-xl font-black text-yellow-400">{calculateDays()} {t('days')}</div>
                    </div>
                    <div className="col-span-2 md:col-span-1">
                      <div className="text-xs text-gray-400">{t('summaryDates')}</div>
                      <div className="text-sm font-bold text-white">{formatDisplayDate(startDate)} → {formatDisplayDate(endDate)}</div>
                    </div>
                  </div>

                  {/* Contact info */}
                  <div className="flex items-center justify-between mb-3 pb-3 border-b border-gray-700">
                    <h3 className="text-base font-black text-white">{t('summaryContact')}</h3>
                    <button onClick={() => setCurrentStep(5)}
                      className="p-2 rounded-lg bg-yellow-400/10 hover:bg-yellow-400/20 text-yellow-400 transition text-xs flex items-center gap-1">
                      <Edit2 size={14} /><span className="hidden sm:inline">{t('stepChange')}</span>
                    </button>
                  </div>
                  <div className={`grid grid-cols-2 gap-2 text-xs ${additionalRiders.length === 0 ? 'mb-4 pb-4 border-b border-gray-700' : 'mb-2'}`}>
                    <div><span className="text-gray-400">{t('firstName')}: </span><span className="text-white font-semibold">{formData.firstName} {formData.lastName}</span></div>
                    <div><span className="text-gray-400">{t('email')}: </span><span className="text-white font-semibold truncate">{formData.email}</span></div>
                    <div><span className="text-gray-400">{t('phone')}: </span><span className="text-white font-semibold">{formData.phone}</span></div>
                    <div><span className="text-gray-400">{t('country')}: </span><span className="text-white font-semibold">{formData.country}</span></div>
                  </div>
                  {additionalRiders.length > 0 && (
                    <div className="mt-1 mb-4 pb-4 border-b border-gray-700 space-y-1 text-xs">
                      {additionalRiders.map((rider, idx) => (
                        <div key={idx}>
                          <span className="text-gray-400">{t('riderLabel')} {idx + 2}: </span>
                          <span className="text-white font-semibold">{rider.firstName} {rider.lastName}</span>
                          <span className="text-gray-500 ml-2">{rider.email}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* ── Promo Code ── */}
                  <div className="mb-4 pb-4 border-b border-gray-700">
                    <h3 className="text-sm font-bold text-gray-300 mb-2 flex items-center gap-2">
                      <Tag size={14} className="text-yellow-400" /> Promo Code
                    </h3>
                    <PromoCodeInput
                      t={t}
                      appliedPromo={appliedPromo && { ...appliedPromo, discountAmount: promoDiscount }}
                      onApply={setAppliedPromo}
                      onRemove={() => setAppliedPromo(null)}
                      totalBeforeDiscount={totalRentalPrice}
                    />
                  </div>

                  {/* Price breakdown */}
                  <h3 className="text-base font-black text-yellow-400 mb-3">{t('summaryPaymentTitle')}</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-400">{t('summaryRentalCost')}</span>
                      <span className="text-white font-bold">${totalRentalPrice.toFixed(2)}</span>
                    </div>

                    <AnimatePresence>
                      {appliedPromo && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="flex justify-between"
                        >
                          <span className="text-green-400 flex items-center gap-1 text-sm">
                            <Tag size={12} /> {appliedPromo.code} (−{appliedPromo.discountValue}%)
                          </span>
                          <span className="text-green-400 font-bold">−${promoDiscount.toFixed(2)}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div className="flex justify-between text-xs">
                      <span className="text-gray-500">{t('summaryTax')}</span>
                      <span className="text-gray-400">+${itbmsTax.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-xs pb-2 border-b border-gray-700">
                      <span className="text-gray-500">{t('summaryCardFee')}</span>
                      <span className="text-gray-400">+${cardFee.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-2 bg-yellow-400/10 rounded-lg px-3">
                      <span className="font-bold text-yellow-400">{t('summaryTotal')}</span>
                      <span className="text-xl font-black text-yellow-400">${totalWithAllFees.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Payment schedule */}
                  <div className="grid md:grid-cols-2 gap-3 mt-4">
                    <div className="bg-green-500/10 border border-green-500 rounded-xl p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-green-400 text-sm">{t('downPaymentLabel')}</span>
                        <span className="text-xl font-black text-green-400">${downPayment.toFixed(2)}</span>
                      </div>
                      <p className="text-xs text-green-300 mt-1">{t('downPaymentNote')}</p>
                    </div>
                    <div className="bg-blue-500/10 border border-blue-400 rounded-xl p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-blue-300 text-sm">{t('atPickupLabel')}</span>
                        <span className="text-xl font-black text-blue-300">${(remainingPayment + totalDeposit).toFixed(2)}</span>
                      </div>
                      <div className="space-y-1 text-xs">
                        <div className="flex justify-between text-gray-400">
                          <span>{t('remainingRentalLabel')}</span>
                          <span className="text-gray-300">${remainingPayment.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-gray-400">
                          <span>{t('refundableDepositLabel')}</span>
                          <span className="text-gray-300">${totalDeposit.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>

                {/* Terms */}
                <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700 mb-6">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-1 w-5 h-5 rounded border-2 border-gray-600 text-yellow-400 focus:ring-2 focus:ring-yellow-400/20 cursor-pointer transition flex-shrink-0" />
                    <span className="text-gray-300 leading-relaxed text-sm">
                      {t('agreement.prefix')}{' '}
                      <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-yellow-400 hover:text-yellow-300 underline font-semibold">{t('agreement.terms')}</a>{' '}
                      {t('agreement.and')}{' '}
                      <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-yellow-400 hover:text-yellow-300 underline font-semibold">{t('agreement.privacy')}</a>
                      {t('agreement.suffix')}
                    </span>
                  </label>
                </div>

                <div className="flex gap-4">
                  <motion.button onClick={() => setCurrentStep(5)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    className="px-6 md:px-8 py-4 md:py-5 bg-gray-700 hover:bg-gray-600 text-white font-bold text-base md:text-lg rounded-2xl transition flex items-center gap-2">
                    <ChevronLeft size={20} /><span className="hidden sm:inline">{t('stepBack')}</span>
                  </motion.button>
                  <motion.button onClick={handleSubmit} disabled={!acceptedTerms || isSubmitting}
                    whileHover={acceptedTerms && !isSubmitting ? { scale: 1.02 } : {}}
                    whileTap={acceptedTerms && !isSubmitting ? { scale: 0.98 } : {}}
                    className={`flex-1 py-4 md:py-5 font-black text-base md:text-lg rounded-2xl shadow-2xl transition flex items-center justify-center gap-3 ${
                      acceptedTerms && !isSubmitting
                        ? 'bg-gradient-to-r from-green-400 to-green-500 text-gray-900 hover:shadow-green-400/50'
                        : 'bg-gray-700 text-gray-500 cursor-not-allowed'
                    }`}>
                    {isSubmitting ? (
                      <>
                        <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        {t('processing')}
                      </>
                    ) : (
                      <>
                        <CreditCard size={20} className="hidden md:block" />
                        {t('stepPayment')} (${downPayment.toFixed(2)})
                        <ChevronRight size={24} />
                      </>
                    )}
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default BookingPage;