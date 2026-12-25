import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Crown,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X
} from 'lucide-react';
import type { Locale } from '../../shared/i18n.js';
import { useLocale } from '../hooks/useLocale.js';

export type ProModalLicensePlan = 'free' | 'pro_yearly' | 'pro_lifetime';
export type ProModalLicenseStatus = 'free' | 'active' | 'grace_offline' | 'expired' | 'invalid';
export type ProModalFeatureId =
  | 'multi_brand_tv'
  | 'unlimited_shows'
  | 'unlimited_custom_shortcuts'
  | 'macros'
  | 'custom_themes'
  | 'wol';

export interface ProLicensePublicState {
  plan: ProModalLicensePlan;
  status: ProModalLicenseStatus;
  isPro: boolean;
  maskedKey: string | null;
  activationId?: string | null;
  activatedAt?: number | null;
  lastValidatedAt?: number | null;
  expiresAt?: number | null;
  offlineGraceUntil?: number | null;
  entitlements?: {
    isPro: boolean;
    maxTrackedShows: number | null;
    maxCustomShortcuts: number | null;
    multiBrandTv: boolean;
    macros: boolean;
    customThemes: boolean;
    wakeOnLan: boolean;
  };
  error?: string | null;
}

export interface ProUpgradeModalProps {
  open: boolean;
  onClose: () => void;
  locale?: Locale;
  license?: ProLicensePublicState | null;
  onLicenseChange?: (next: ProLicensePublicState) => void;
  checkoutUrl?: string;
  highlightedFeature?: ProModalFeatureId | null;
}

type PricingTierId = 'early_lifetime' | 'yearly' | 'lifetime';

const DEFAULT_CHECKOUT_URL = 'https://screenmote.com/pro';

interface CopyBundle {
  badge: string;
  title: string;
  subtitle: string;
  closeLabel: string;
  pricingHeading: string;
  earlyLifetimeTitle: string;
  earlyLifetimeBadge: string;
  earlyLifetimePrice: string;
  earlyLifetimeNote: string;
  yearlyTitle: string;
  yearlyPrice: string;
  yearlyNote: string;
  lifetimeTitle: string;
  lifetimePrice: string;
  lifetimeNote: string;
  checkoutCta: string;
  checkoutSubnote: string;
  comparisonHeading: string;
  colFeature: string;
  colFree: string;
  colPro: string;
  features: Array<{
    id: ProModalFeatureId | 'core';
    label: string;
    free: string;
    pro: string;
  }>;
  activateHeading: string;
  activateHint: string;
  keyLabel: string;
  keyPlaceholder: string;
  activateBtn: string;
  activatingBtn: string;
  activeTitle: string;
  graceTitle: string;
  planLifetime: string;
  planYearly: string;
  keyDisplayLabel: string;
  graceDaysLeft: (days: number) => string;
  deactivateBtn: string;
  deactivateConfirmPrompt: string;
  deactivateConfirmBtn: string;
  cancelBtn: string;
  deactivatingBtn: string;
  emptyKeyError: string;
  genericError: string;
}

const COPY: Record<Locale, CopyBundle> = {
  en: {
    badge: 'ScreenMote Pro',
    title: 'Upgrade to ScreenMote Pro',
    subtitle: 'Unlock unlimited living-room control, smart TV protocols, and offline-ready licensing.',
    closeLabel: 'Close upgrade dialog',
    pricingHeading: 'Choose your plan',
    earlyLifetimeTitle: 'Early Lifetime',
    earlyLifetimeBadge: 'Early Bird',
    earlyLifetimePrice: '$12.99',
    earlyLifetimeNote: 'One-time · Limited launch offer',
    yearlyTitle: 'Annual',
    yearlyPrice: '$14.99/yr',
    yearlyNote: 'All updates & support',
    lifetimeTitle: 'Lifetime',
    lifetimePrice: '$24.99',
    lifetimeNote: 'Standard one-time license',
    checkoutCta: 'Get ScreenMote Pro',
    checkoutSubnote: 'Secure checkout via Polar.sh · 14-day offline Wi-Fi grace included',
    comparisonHeading: 'Free vs Pro',
    colFeature: 'Feature',
    colFree: 'Free',
    colPro: 'Pro',
    features: [
      {
        id: 'core',
        label: '60fps Trackpad, Media & YouTube Remote',
        free: 'Included',
        pro: 'Included'
      },
      {
        id: 'unlimited_shows',
        label: 'Continue Watching Show Tracker',
        free: 'Up to 2 shows',
        pro: 'Unlimited'
      },
      {
        id: 'unlimited_custom_shortcuts',
        label: 'Custom Web App Shortcuts',
        free: 'Up to 6 apps',
        pro: 'Unlimited'
      },
      {
        id: 'multi_brand_tv',
        label: 'Multi-Brand Smart TV Control (LG, Samsung, Sony, Vestel)',
        free: '—',
        pro: 'Included'
      },
      {
        id: 'macros',
        label: 'One-Tap Cinema & Night Macros',
        free: '—',
        pro: 'Included'
      },
      {
        id: 'custom_themes',
        label: 'Custom Ambient Themes',
        free: '—',
        pro: 'Included'
      },
      {
        id: 'wol',
        label: 'Wake-on-LAN PC & TV Power',
        free: '—',
        pro: 'Included'
      }
    ],
    activateHeading: 'Already have a license key?',
    activateHint: 'Paste the key from your Polar.sh receipt to activate on this computer.',
    keyLabel: 'License Key',
    keyPlaceholder: 'SM-XXXX-XXXX-XXXX',
    activateBtn: 'Activate Key',
    activatingBtn: 'Activating…',
    activeTitle: 'ScreenMote Pro is Active',
    graceTitle: 'ScreenMote Pro (Offline Grace)',
    planLifetime: 'Pro Lifetime',
    planYearly: 'Pro Annual',
    keyDisplayLabel: 'License',
    graceDaysLeft: (days) =>
      `Offline cache active · ${days} ${days === 1 ? 'day' : 'days'} remaining before online check`,
    deactivateBtn: 'Deactivate License',
    deactivateConfirmPrompt: 'Remove this license from this computer? You can re-activate it later.',
    deactivateConfirmBtn: 'Remove License',
    cancelBtn: 'Cancel',
    deactivatingBtn: 'Removing…',
    emptyKeyError: 'Please enter a valid license key.',
    genericError: 'Could not verify the license key. Please check it and try again.'
  },
  tr: {
    badge: 'ScreenMote Pro',
    title: "ScreenMote Pro'ya Yükselt",
    subtitle: 'Sınırsız oturma odası kontrolü, çoklu TV protokolleri ve çevrimdışı destekli lisansın kilidini açın.',
    closeLabel: 'Yükseltme penceresini kapat',
    pricingHeading: 'Planınızı seçin',
    earlyLifetimeTitle: 'Erken Ömür Boyu',
    earlyLifetimeBadge: 'Lansman Fırsatı',
    earlyLifetimePrice: '$12.99',
    earlyLifetimeNote: 'Tek seferlik · Sınırlı lansman fiyatı',
    yearlyTitle: 'Yıllık',
    yearlyPrice: '$14.99/yr',
    yearlyNote: 'Tüm güncellemeler dahil',
    lifetimeTitle: 'Ömür Boyu',
    lifetimePrice: '$24.99',
    lifetimeNote: 'Standart tek seferlik lisans',
    checkoutCta: 'ScreenMote Pro Satın Al',
    checkoutSubnote: 'Polar.sh ile güvenli ödeme · 14 gün çevrimdışı yerel Wi-Fi toleransı dahil',
    comparisonHeading: 'Ücretsiz vs Pro',
    colFeature: 'Özellik',
    colFree: 'Ücretsiz',
    colPro: 'Pro',
    features: [
      {
        id: 'core',
        label: '60fps Trackpad, Medya ve YouTube Kumandası',
        free: 'Dahil',
        pro: 'Dahil'
      },
      {
        id: 'unlimited_shows',
        label: 'Dizi İzleme Takibi',
        free: 'En fazla 2 dizi',
        pro: 'Sınırsız'
      },
      {
        id: 'unlimited_custom_shortcuts',
        label: 'Özel Web Uygulaması Kısayolları',
        free: 'En fazla 6 kısayol',
        pro: 'Sınırsız'
      },
      {
        id: 'multi_brand_tv',
        label: 'Çoklu Akıllı TV Kontrolü (LG, Samsung, Sony, Vestel)',
        free: '—',
        pro: 'Dahil'
      },
      {
        id: 'macros',
        label: 'Tek Dokunuş Sinema & Gece Makroları',
        free: '—',
        pro: 'Dahil'
      },
      {
        id: 'custom_themes',
        label: 'Özel Ortam Temaları',
        free: '—',
        pro: 'Dahil'
      },
      {
        id: 'wol',
        label: 'Wake-on-LAN Bilgisayar & TV Açma',
        free: '—',
        pro: 'Dahil'
      }
    ],
    activateHeading: 'Zaten bir lisans anahtarınız var mı?',
    activateHint: 'Bu bilgisayarda etkinleştirmek için Polar.sh faturanızdaki anahtarı yapıştırın.',
    keyLabel: 'Lisans Anahtarı',
    keyPlaceholder: 'SM-XXXX-XXXX-XXXX',
    activateBtn: 'Anahtarı Etkinleştir',
    activatingBtn: 'Etkinleştiriliyor…',
    activeTitle: 'ScreenMote Pro Etkin',
    graceTitle: 'ScreenMote Pro (Çevrimdışı Tolerans)',
    planLifetime: 'Pro Ömür Boyu',
    planYearly: 'Pro Yıllık',
    keyDisplayLabel: 'Lisans',
    graceDaysLeft: (days) =>
      `Çevrimdışı önbellek etkin · Çevrimiçi doğrulama için ${days} gün kaldı`,
    deactivateBtn: 'Lisansı Kaldır',
    deactivateConfirmPrompt: 'Lisans bu bilgisayardan kaldırılsın mı? Daha sonra tekrar etkinleştirebilirsiniz.',
    deactivateConfirmBtn: 'Lisansı Kaldır',
    cancelBtn: 'Vazgeç',
    deactivatingBtn: 'Kaldırılıyor…',
    emptyKeyError: 'Lütfen geçerli bir lisans anahtarı girin.',
    genericError: 'Lisans anahtarı doğrulanamadı. Lütfen kontrol edip tekrar deneyin.'
  }
};

function sanitizeCheckoutUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return DEFAULT_CHECKOUT_URL;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // fall through
  }
  return DEFAULT_CHECKOUT_URL;
}

function isLicensePayload(value: unknown): value is ProLicensePublicState {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.plan === 'string' && typeof v.status === 'string' && typeof v.isPro === 'boolean';
}

const PRO_MODAL_STYLES = `
:where(.sm-pro-dialog) {
  margin: auto;
  padding: 0;
  width: min(640px, calc(100vw - 2rem));
  max-height: min(88dvh, 780px);
  border: 1px solid var(--border-strong, rgba(255, 255, 255, 0.16));
  border-radius: 1.25rem;
  background: var(--bg-surface, #1c2027);
  color: var(--text-main, #e2e4e8);
  box-shadow: var(--shadow-elevated, 0 20px 48px rgba(0, 0, 0, 0.45));
  overflow: auto;
}
:where(.sm-pro-dialog:modal) {
  overscroll-behavior: contain;
}
:where(.sm-pro-dialog::backdrop) {
  background: rgba(12, 15, 20, 0.62);
  backdrop-filter: blur(8px);
  overflow: hidden;
  overscroll-behavior: contain;
}
:where(.sm-pro-shell) {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding: 1.5rem;
}
:where(.sm-pro-header) {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}
:where(.sm-pro-header-copy) {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
:where(.sm-pro-badge) {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  width: fit-content;
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--accent-primary, #6b9eb8);
  background: var(--accent-primary-soft, rgba(107, 158, 184, 0.16));
}
:where(.sm-pro-title) {
  margin: 0;
  font-size: 1.35rem;
  line-height: 1.25;
  font-weight: 700;
}
:where(.sm-pro-subtitle) {
  margin: 0;
  font-size: 0.92rem;
  line-height: 1.45;
  color: var(--text-muted, #969faa);
}
:where(.sm-pro-close-btn) {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 999px;
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.12));
  background: var(--bg-elevated, rgba(255, 255, 255, 0.06));
  color: var(--text-main, #e2e4e8);
  cursor: pointer;
}
:where(.sm-pro-close-btn:focus-visible),
:where(.sm-pro-tier-card:focus-visible),
:where(.sm-pro-cta:focus-visible),
:where(.sm-pro-btn:focus-visible),
:where(.sm-pro-input:focus-visible) {
  outline: 2px solid var(--border-focus, #6b9eb8);
  outline-offset: 2px;
}
:where(.sm-pro-section-title) {
  margin: 0 0 0.65rem;
  font-size: 0.82rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted, #969faa);
}
:where(.sm-pro-pricing-grid) {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.65rem;
}
@media (max-width: 560px) {
  :where(.sm-pro-pricing-grid) {
    grid-template-columns: 1fr;
  }
}
:where(.sm-pro-tier-card) {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.3rem;
  padding: 0.9rem;
  border-radius: 0.9rem;
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.12));
  background: var(--bg-deep, rgba(255, 255, 255, 0.03));
  color: inherit;
  text-align: start;
  cursor: pointer;
}
:where(.sm-pro-tier-card[data-selected='true']) {
  border-color: var(--accent-primary, #6b9eb8);
  background: var(--accent-primary-soft, rgba(107, 158, 184, 0.14));
}
:where(.sm-pro-tier-pill) {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.15rem 0.45rem;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 700;
  color: #fff;
  background: var(--accent-primary, #3b6b82);
}
:where(.sm-pro-tier-name) {
  font-size: 0.88rem;
  font-weight: 600;
}
:where(.sm-pro-tier-price) {
  font-size: 1.3rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}
:where(.sm-pro-tier-note) {
  font-size: 0.76rem;
  color: var(--text-muted, #969faa);
}
:where(.sm-pro-cta-wrap) {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
:where(.sm-pro-cta) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  width: 100%;
  min-height: 2.85rem;
  padding: 0.7rem 1.15rem;
  border-radius: 0.85rem;
  border: 0;
  background: var(--accent-primary, #3b6b82);
  color: #ffffff;
  font-size: 0.96rem;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
:where(.sm-pro-cta-subnote) {
  margin: 0;
  font-size: 0.78rem;
  text-align: center;
  color: var(--text-muted, #969faa);
}
:where(.sm-pro-table) {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.86rem;
}
:where(.sm-pro-table th),
:where(.sm-pro-table td) {
  padding: 0.55rem 0.65rem;
  border-bottom: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.08));
  text-align: start;
}
:where(.sm-pro-table th) {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text-muted, #969faa);
}
:where(.sm-pro-table tr[data-highlighted='true']) {
  background: var(--accent-primary-soft, rgba(107, 158, 184, 0.12));
}
:where(.sm-pro-col-pro) {
  font-weight: 600;
  color: var(--accent-primary, #6b9eb8);
}
:where(.sm-pro-activate-box) {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1rem;
  border-radius: 0.95rem;
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.1));
  background: var(--bg-deep, rgba(255, 255, 255, 0.03));
}
:where(.sm-pro-activate-form) {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
}
:where(.sm-pro-input) {
  flex: 1 1 210px;
  min-height: 2.6rem;
  padding: 0.55rem 0.8rem;
  border-radius: 0.7rem;
  border: 1px solid var(--border-strong, rgba(255, 255, 255, 0.2));
  background: var(--bg-surface, #1c2027);
  color: var(--text-main, #e2e4e8);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.92rem;
}
:where(.sm-pro-btn) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 2.6rem;
  padding: 0.55rem 1rem;
  border-radius: 0.7rem;
  border: 1px solid var(--border-strong, rgba(255, 255, 255, 0.16));
  background: var(--bg-elevated, rgba(255, 255, 255, 0.08));
  color: var(--text-main, #e2e4e8);
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
}
:where(.sm-pro-btn-primary) {
  border-color: transparent;
  background: var(--accent-primary, #3b6b82);
  color: #ffffff;
}
:where(.sm-pro-btn-danger) {
  border-color: transparent;
  background: var(--accent-warm-soft, rgba(204, 101, 90, 0.18));
  color: var(--accent-warm, #cc655a);
}
:where(.sm-pro-btn:disabled) {
  opacity: 0.6;
  cursor: not-allowed;
}
:where(.sm-pro-status-card) {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  border-radius: 0.95rem;
  border: 1px solid color-mix(in oklab, var(--accent-success, #56a382) 40%, transparent);
  background: color-mix(in oklab, var(--accent-success, #56a382) 10%, transparent);
}
:where(.sm-pro-status-card[data-grace='true']) {
  border-color: color-mix(in oklab, var(--accent-warning, #d6994c) 45%, transparent);
  background: color-mix(in oklab, var(--accent-warning, #d6994c) 12%, transparent);
}
:where(.sm-pro-status-row) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
}
:where(.sm-pro-status-heading) {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-weight: 700;
  font-size: 0.98rem;
}
:where(.sm-pro-masked-key) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.86rem;
  color: var(--text-muted, #969faa);
}
:where(.sm-pro-confirm-row) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.6rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.1));
}
:where(.sm-pro-confirm-actions) {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
:where(.sm-pro-error) {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0;
  font-size: 0.84rem;
  color: var(--accent-warm, #cc655a);
}
@media (prefers-reduced-motion: reduce) {
  :where(.sm-pro-dialog),
  :where(.sm-pro-dialog::backdrop) {
    transition: none;
    animation: none;
  }
}
`;

export function ProUpgradeModal({
  open,
  onClose,
  locale: localeProp,
  license,
  onLicenseChange,
  checkoutUrl,
  highlightedFeature = null
}: ProUpgradeModalProps) {
  const { locale: hookLocale } = useLocale();
  const locale: Locale = localeProp ?? hookLocale;
  const copy = COPY[locale];

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const keyInputId = useId();

  const [selectedTier, setSelectedTier] = useState<PricingTierId>('early_lifetime');
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [localLicense, setLocalLicense] = useState<ProLicensePublicState | null>(license ?? null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [confirmingDeactivate, setConfirmingDeactivate] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (license !== undefined) {
      setLocalLicense(license);
    }
  }, [license]);

  // Synchronize open prop with native top-layer <dialog>.showModal() / .close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      setErrorMessage(null);
      setConfirmingDeactivate(false);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Native close event syncing + reset returnValue per Modern Web Guidance
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  // Safari fallback for <dialog closedby="any"> using pointerdown + pointerup outside bounds
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const safeCheckoutUrl = useMemo(() => sanitizeCheckoutUrl(checkoutUrl), [checkoutUrl]);
  const activeLicense = localLicense;
  const isPro = Boolean(activeLicense?.isPro);
  const isOfflineGrace = activeLicense?.status === 'grace_offline';

  const graceDaysRemaining = useMemo(() => {
    if (!isOfflineGrace || !activeLicense?.offlineGraceUntil) return null;
    const msLeft = Math.max(0, activeLicense.offlineGraceUntil - Date.now());
    return Math.max(1, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
  }, [isOfflineGrace, activeLicense?.offlineGraceUntil]);

  const handleActivateSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = licenseKeyInput.trim();
    if (!trimmed) {
      setErrorMessage(copy.emptyKeyError);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/license/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: trimmed })
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; state?: ProLicensePublicState; error?: string }
        | ProLicensePublicState
        | null;

      const nextState =
        data && 'state' in data && isLicensePayload(data.state)
          ? data.state
          : isLicensePayload(data)
            ? data
            : null;

      if (!response.ok || (data && 'ok' in data && data.ok === false)) {
        const msg =
          (data && 'error' in data && typeof data.error === 'string' && data.error) ||
          nextState?.error ||
          copy.genericError;
        setErrorMessage(msg);
        if (nextState) {
          setLocalLicense(nextState);
          onLicenseChange?.(nextState);
        }
        return;
      }

      if (nextState) {
        setLocalLicense(nextState);
        onLicenseChange?.(nextState);
      }
      setLicenseKeyInput('');
      setConfirmingDeactivate(false);
    } catch {
      setErrorMessage(copy.genericError);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeactivate = async () => {
    setIsDeactivating(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/license/deactivate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; state?: ProLicensePublicState; error?: string }
        | ProLicensePublicState
        | null;

      const nextState =
        data && 'state' in data && isLicensePayload(data.state)
          ? data.state
          : isLicensePayload(data)
            ? data
            : {
                plan: 'free' as const,
                status: 'free' as const,
                isPro: false,
                maskedKey: null
              };

      if (!response.ok) {
        const msg =
          (data && 'error' in data && typeof data.error === 'string' && data.error) ||
          copy.genericError;
        setErrorMessage(msg);
        return;
      }

      setLocalLicense(nextState);
      onLicenseChange?.(nextState);
      setConfirmingDeactivate(false);
    } catch {
      setErrorMessage(copy.genericError);
    } finally {
      setIsDeactivating(false);
    }
  };

  return (
    <>
      <style>{PRO_MODAL_STYLES}</style>
      <dialog
        ref={dialogRef}
        className="sm-pro-dialog"
        aria-labelledby={titleId}
        {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
      >
        <div className="sm-pro-shell">
          <header className="sm-pro-header">
            <div className="sm-pro-header-copy">
              <span className="sm-pro-badge">
                <Crown size={14} aria-hidden="true" />
                {copy.badge}
              </span>
              <h1 id={titleId} className="sm-pro-title">
                {copy.title}
              </h1>
              <p className="sm-pro-subtitle">{copy.subtitle}</p>
            </div>
            <button
              type="button"
              className="sm-pro-close-btn"
              aria-label={copy.closeLabel}
              onClick={() => dialogRef.current?.close()}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>

          {isPro && activeLicense ? (
            <section className="sm-pro-status-card" data-grace={isOfflineGrace ? 'true' : 'false'}>
              <div className="sm-pro-status-row">
                <div className="sm-pro-status-heading">
                  {isOfflineGrace ? (
                    <WifiOff size={18} aria-hidden="true" />
                  ) : (
                    <ShieldCheck size={18} aria-hidden="true" />
                  )}
                  <span>{isOfflineGrace ? copy.graceTitle : copy.activeTitle}</span>
                </div>
                <span className="sm-pro-badge">
                  {activeLicense.plan === 'pro_yearly' ? copy.planYearly : copy.planLifetime}
                </span>
              </div>

              {activeLicense.maskedKey && (
                <div className="sm-pro-masked-key">
                  {copy.keyDisplayLabel}: {activeLicense.maskedKey}
                </div>
              )}

              {isOfflineGrace && graceDaysRemaining !== null && (
                <p className="sm-pro-subtitle">{copy.graceDaysLeft(graceDaysRemaining)}</p>
              )}

              {!confirmingDeactivate ? (
                <div className="sm-pro-status-row">
                  <button
                    type="button"
                    className="sm-pro-btn sm-pro-btn-danger"
                    onClick={() => setConfirmingDeactivate(true)}
                  >
                    {copy.deactivateBtn}
                  </button>
                </div>
              ) : (
                <div className="sm-pro-confirm-row">
                  <span className="sm-pro-subtitle">{copy.deactivateConfirmPrompt}</span>
                  <div className="sm-pro-confirm-actions">
                    <button
                      type="button"
                      className="sm-pro-btn"
                      autoFocus
                      disabled={isDeactivating}
                      onClick={() => setConfirmingDeactivate(false)}
                    >
                      {copy.cancelBtn}
                    </button>
                    <button
                      type="button"
                      className="sm-pro-btn sm-pro-btn-danger"
                      disabled={isDeactivating}
                      onClick={handleDeactivate}
                    >
                      {isDeactivating ? copy.deactivatingBtn : copy.deactivateConfirmBtn}
                    </button>
                  </div>
                </div>
              )}
            </section>
          ) : (
            <section className="sm-pro-pricing-section" aria-label={copy.pricingHeading}>
              <h2 className="sm-pro-section-title">{copy.pricingHeading}</h2>
              <div className="sm-pro-pricing-grid">
                <button
                  type="button"
                  className="sm-pro-tier-card"
                  data-selected={selectedTier === 'early_lifetime' ? 'true' : 'false'}
                  aria-pressed={selectedTier === 'early_lifetime'}
                  onClick={() => setSelectedTier('early_lifetime')}
                >
                  <span className="sm-pro-tier-pill">
                    <Sparkles size={11} aria-hidden="true" />
                    {copy.earlyLifetimeBadge}
                  </span>
                  <span className="sm-pro-tier-name">{copy.earlyLifetimeTitle}</span>
                  <span className="sm-pro-tier-price">{copy.earlyLifetimePrice}</span>
                  <span className="sm-pro-tier-note">{copy.earlyLifetimeNote}</span>
                </button>

                <button
                  type="button"
                  className="sm-pro-tier-card"
                  data-selected={selectedTier === 'yearly' ? 'true' : 'false'}
                  aria-pressed={selectedTier === 'yearly'}
                  onClick={() => setSelectedTier('yearly')}
                >
                  <span className="sm-pro-tier-name">{copy.yearlyTitle}</span>
                  <span className="sm-pro-tier-price">{copy.yearlyPrice}</span>
                  <span className="sm-pro-tier-note">{copy.yearlyNote}</span>
                </button>

                <button
                  type="button"
                  className="sm-pro-tier-card"
                  data-selected={selectedTier === 'lifetime' ? 'true' : 'false'}
                  aria-pressed={selectedTier === 'lifetime'}
                  onClick={() => setSelectedTier('lifetime')}
                >
                  <span className="sm-pro-tier-name">{copy.lifetimeTitle}</span>
                  <span className="sm-pro-tier-price">{copy.lifetimePrice}</span>
                  <span className="sm-pro-tier-note">{copy.lifetimeNote}</span>
                </button>
              </div>

              <div className="sm-pro-cta-wrap" style={{ marginTop: '0.85rem' }}>
                <a
                  className="sm-pro-cta"
                  href={safeCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>{copy.checkoutCta}</span>
                  <ExternalLink size={16} aria-hidden="true" />
                </a>
                <p className="sm-pro-cta-subnote">{copy.checkoutSubnote}</p>
              </div>
            </section>
          )}

          <section className="sm-pro-comparison" aria-label={copy.comparisonHeading}>
            <h2 className="sm-pro-section-title">{copy.comparisonHeading}</h2>
            <table className="sm-pro-table">
              <thead>
                <tr>
                  <th scope="col">{copy.colFeature}</th>
                  <th scope="col">{copy.colFree}</th>
                  <th scope="col">{copy.colPro}</th>
                </tr>
              </thead>
              <tbody>
                {copy.features.map((row) => (
                  <tr
                    key={row.id}
                    data-highlighted={highlightedFeature && row.id === highlightedFeature ? 'true' : 'false'}
                  >
                    <td>{row.label}</td>
                    <td>{row.free}</td>
                    <td className="sm-pro-col-pro">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        <Check size={14} aria-hidden="true" />
                        {row.pro}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {!isPro && (
            <section className="sm-pro-activate-box" aria-label={copy.activateHeading}>
              <div className="sm-pro-status-heading">
                <KeyRound size={16} aria-hidden="true" />
                <span>{copy.activateHeading}</span>
              </div>
              <p className="sm-pro-subtitle">{copy.activateHint}</p>

              <form className="sm-pro-activate-form" onSubmit={handleActivateSubmit}>
                <label className="sm-pro-sr-only" htmlFor={keyInputId} style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>
                  {copy.keyLabel}
                </label>
                <input
                  id={keyInputId}
                  type="text"
                  className="sm-pro-input"
                  value={licenseKeyInput}
                  onChange={(e) => setLicenseKeyInput(e.target.value)}
                  placeholder={copy.keyPlaceholder}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isSubmitting}
                />
                <button
                  type="submit"
                  className="sm-pro-btn sm-pro-btn-primary"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? copy.activatingBtn : copy.activateBtn}
                </button>
              </form>
            </section>
          )}

          {errorMessage && (
            <p className="sm-pro-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{errorMessage}</span>
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}

export default ProUpgradeModal;
