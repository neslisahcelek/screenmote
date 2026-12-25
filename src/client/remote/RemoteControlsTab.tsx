import React, { useEffect, useId, useRef, useState } from 'react';
import {
  BookmarkCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Hash,
  Home,
  Info,
  Minus,
  Monitor,
  Pause,
  Play,
  Plus,
  Power,
  Radio,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Tv,
  Undo2,
  Volume2,
  VolumeX,
  Wifi,
  X
} from 'lucide-react';
import type { Locale } from '../../shared/i18n.js';
import type {
  ActiveTabCandidate,
  NavigationDirection,
  PlayerStatus,
  ValidatedClientMessage,
  VestelKeyName,
  VestelProtocolVariant,
  VestelTvStatus
} from '../../shared/types.js';
import { useLocale } from '../hooks/useLocale.js';
import {
  SMART_TV_BRAND_OPTIONS,
  connectSmartTv,
  discoverSmartTvDevices,
  fetchSmartTvStatus,
  formatTvStatusLabel,
  getBrandMeta,
  getSmartTvCopy,
  isValidLanTvHost,
  mapNavigationToSmartTvKey,
  mapVestelKeyToSmartTvKey,
  sendSmartTvKey,
  setSmartTvVolume,
  supportsAbsoluteVolume,
  type DiscoveredTvDevice,
  type SmartTvBrand,
  type SmartTvKey,
  type SmartTvManagerStatus
} from './smartTvClient.js';

interface RemoteControlsTabProps {
  vestelTv?: VestelTvStatus;
  playerStatus: PlayerStatus;
  volume: number;
  muted: boolean;
  activeTabCandidate?: ActiveTabCandidate | null;
  locale?: Locale;
  sendCommand: (msg: ValidatedClientMessage) => void;
  triggerFeedback: (label: string) => void;
}

const DEFAULT_VESTEL_STATUS: VestelTvStatus = {
  configuredHost: null,
  discoveredHost: null,
  activeHost: null,
  connected: false,
  discovering: false,
  protocolVariant: 'auto',
  detectedVariant: null,
  keepAwakeEnabled: false,
  keepAwakeIntervalMinutes: 45,
  lastKeepAwakeAt: null,
  lastError: null,
  favoriteChannels: [],
  volume: 20,
  muted: false,
  volumeSynced: false
};

export function RemoteControlsTab({
  vestelTv = DEFAULT_VESTEL_STATUS,
  playerStatus,
  volume,
  muted,
  activeTabCandidate,
  locale: localeProp,
  sendCommand,
  triggerFeedback
}: RemoteControlsTabProps) {
  const { locale: hookLocale } = useLocale();
  const locale: Locale = localeProp ?? hookLocale;
  const copy = getSmartTvCopy(locale);

  const [selectedBrand, setSelectedBrand] = useState<SmartTvBrand>('vestel');
  const [smartTvStatus, setSmartTvStatus] = useState<SmartTvManagerStatus | null>(null);
  const [discoveredDevices, setDiscoveredDevices] = useState<DiscoveredTvDevice[]>([]);
  const [isDiscoveringSmartTv, setIsDiscoveringSmartTv] = useState(false);
  const [isConnectingSmartTv, setIsConnectingSmartTv] = useState(false);
  const [smartTvError, setSmartTvError] = useState<string | null>(null);
  const [ipValidationError, setIpValidationError] = useState<string | null>(null);
  const [ipTouched, setIpTouched] = useState(false);

  const [dpadTarget, setDpadTarget] = useState<'tv' | 'pc'>('tv');
  const [showSettings, setShowSettings] = useState(false);
  const [showNumPad, setShowNumPad] = useState(false);
  const [showAddChannel, setShowAddChannel] = useState(false);
  const [dismissedErrorText, setDismissedErrorText] = useState<string | null>(null);

  const [hostInput, setHostInput] = useState(
    vestelTv.configuredHost ?? vestelTv.activeHost ?? ''
  );
  const [channelDigits, setChannelDigits] = useState('');
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelNumber, setNewChannelNumber] = useState('');
  const [confirmPowerOff, setConfirmPowerOff] = useState(false);

  // Optimistic local slider values while dragging so range thumbs track finger 1:1
  const [tvDraftVolume, setTvDraftVolume] = useState<number | null>(null);
  const [pcDraftVolume, setPcDraftVolume] = useState<number | null>(null);
  const tvLastSentAtRef = useRef<number>(0);
  const tvPendingCommitRef = useRef<number | null>(null);
  const pcLastSentAtRef = useRef<number>(0);
  const ipInputRef = useRef<HTMLInputElement | null>(null);
  const userChoseBrandRef = useRef<boolean>(false);

  const tvSliderId = useId();
  const pcSliderId = useId();
  const ipInputId = useId();
  const ipHintId = useId();
  const ipErrorId = useId();
  const protocolSelectId = useId();
  const keepAwakeSelectId = useId();

  const brandMeta = getBrandMeta(selectedBrand);
  const isVestelSelected = selectedBrand === 'vestel';
  const activeAdapterStatus = smartTvStatus?.adapters?.[selectedBrand] ?? null;

  const activeHost = isVestelSelected
    ? vestelTv.activeHost ?? activeAdapterStatus?.host ?? null
    : activeAdapterStatus?.host ?? null;
  const isTvConnected = isVestelSelected
    ? Boolean(vestelTv.connected || activeAdapterStatus?.connected)
    : Boolean(activeAdapterStatus?.connected);
  const isDiscovering = isVestelSelected
    ? Boolean(vestelTv.discovering || isDiscoveringSmartTv)
    : isDiscoveringSmartTv;

  const serverTvVolume = isVestelSelected
    ? vestelTv.volume ?? 20
    : activeAdapterStatus?.volume ?? 20;
  const serverTvMuted = isVestelSelected
    ? Boolean(vestelTv.muted)
    : Boolean(activeAdapterStatus?.muted);
  const displayTvVolume = tvDraftVolume ?? serverTvVolume;
  const displayPcVolume = pcDraftVolume ?? volume;
  const hasAbsoluteVolume = supportsAbsoluteVolume(selectedBrand);

  // Load initial multi-brand Smart TV status from backend
  useEffect(() => {
    let cancelled = false;
    void fetchSmartTvStatus().then((res) => {
      if (cancelled || !res.ok || !res.status) return;
      setSmartTvStatus(res.status);
      if (res.status.discoveredDevices.length > 0) {
        setDiscoveredDevices(res.status.discoveredDevices);
      }
      if (!userChoseBrandRef.current && res.status.activeBrand) {
        setSelectedBrand(res.status.activeBrand);
        const adapterHost = res.status.adapters[res.status.activeBrand]?.host;
        if (adapterHost) {
          setHostInput(adapterHost);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync host input cleanly when switching brands
  const handleSelectBrand = (brand: SmartTvBrand) => {
    userChoseBrandRef.current = true;
    setSelectedBrand(brand);
    setSmartTvError(null);
    setIpValidationError(null);
    setIpTouched(false);
    setConfirmPowerOff(false);
    setTvDraftVolume(null);

    if (brand === 'vestel') {
      setHostInput(
        vestelTv.configuredHost ??
          vestelTv.activeHost ??
          smartTvStatus?.adapters.vestel?.host ??
          ''
      );
      return;
    }

    setHostInput(smartTvStatus?.adapters[brand]?.host ?? '');
    if (!smartTvStatus?.adapters[brand]?.host) {
      setShowSettings(true);
    }
  };

  useEffect(() => {
    if (!isVestelSelected) return;
    if (vestelTv.configuredHost) {
      setHostInput(vestelTv.configuredHost);
    } else if (vestelTv.discoveredHost && !hostInput) {
      setHostInput(vestelTv.discoveredHost);
    }
  }, [isVestelSelected, vestelTv.configuredHost, vestelTv.discoveredHost]);

  const rawError = isVestelSelected
    ? smartTvError ?? vestelTv.lastError
    : smartTvError ?? activeAdapterStatus?.lastError ?? null;

  useEffect(() => {
    if (rawError && rawError !== dismissedErrorText) {
      setDismissedErrorText(null);
    }
  }, [rawError, dismissedErrorText]);

  useEffect(() => {
    if (!confirmPowerOff) return;
    const timer = window.setTimeout(() => setConfirmPowerOff(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmPowerOff]);

  useEffect(() => {
    return () => {
      if (tvPendingCommitRef.current !== null) {
        window.clearTimeout(tvPendingCommitRef.current);
      }
    };
  }, []);

  const ensureNonVestelActive = async (): Promise<boolean> => {
    if (isVestelSelected) return true;
    if (smartTvStatus?.activeBrand === selectedBrand && smartTvStatus.activeHost) {
      return true;
    }
    const candidateHost = activeHost ?? hostInput.trim();
    if (!candidateHost || !isValidLanTvHost(candidateHost)) {
      setShowSettings(true);
      setIpValidationError(copy.ipValidationError);
      ipInputRef.current?.focus();
      return false;
    }
    const res = await connectSmartTv(selectedBrand, candidateHost);
    if (res.status) setSmartTvStatus(res.status);
    if (!res.ok) {
      setSmartTvError(
        res.error ??
          copy.connectFailedFallback
            .replace('{brand}', brandMeta.label)
            .replace('{host}', candidateHost)
      );
      return false;
    }
    setSmartTvError(null);
    return true;
  };

  const dispatchSmartTvKey = async (key: SmartTvKey, label?: string) => {
    const ready = await ensureNonVestelActive();
    if (!ready) return;

    const res = await sendSmartTvKey(key);
    if (res.status) setSmartTvStatus(res.status);
    if (!res.ok) {
      const msg = res.error ?? copy.commandFailedFallback;
      setSmartTvError(msg);
      triggerFeedback(msg);
      return;
    }
    setSmartTvError(null);
    if (label) triggerFeedback(label);
  };

  const sendTvKey = (key: VestelKeyName, label?: string) => {
    if (isVestelSelected) {
      sendCommand({ type: 'TV_REMOTE_KEY', key });
      if (label) triggerFeedback(label);
      return;
    }
    const mapped = mapVestelKeyToSmartTvKey(key);
    if (!mapped) return;
    void dispatchSmartTvKey(mapped, label);
  };

  const commitTvVolume = (nextVal: number, immediate = false) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVal)));

    const dispatch = () => {
      if (isVestelSelected) {
        sendCommand({ type: 'TV_SET_VOLUME', volume: clamped });
      } else if (hasAbsoluteVolume) {
        void ensureNonVestelActive().then((ready) => {
          if (!ready) return;
          void setSmartTvVolume(clamped).then((res) => {
            if (res.status) setSmartTvStatus(res.status);
            if (!res.ok && res.error) setSmartTvError(res.error);
          });
        });
      }
    };

    const now = Date.now();
    if (immediate || now - tvLastSentAtRef.current >= 95) {
      if (tvPendingCommitRef.current !== null) {
        window.clearTimeout(tvPendingCommitRef.current);
        tvPendingCommitRef.current = null;
      }
      tvLastSentAtRef.current = now;
      dispatch();
      return;
    }

    if (tvPendingCommitRef.current !== null) {
      window.clearTimeout(tvPendingCommitRef.current);
    }
    tvPendingCommitRef.current = window.setTimeout(() => {
      tvPendingCommitRef.current = null;
      tvLastSentAtRef.current = Date.now();
      dispatch();
    }, 100);
  };

  const handleTvSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!hasAbsoluteVolume) return;
    const nextVal = Number(e.target.value);
    setTvDraftVolume(nextVal);
    commitTvVolume(nextVal, false);
  };

  const handleTvSliderRelease = () => {
    if (!hasAbsoluteVolume) return;
    if (tvDraftVolume !== null) {
      commitTvVolume(tvDraftVolume, true);
      setTvDraftVolume(null);
    }
  };

  const handlePcSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = Number(e.target.value);
    setPcDraftVolume(nextVal);
    const now = Date.now();
    if (now - pcLastSentAtRef.current >= 45) {
      pcLastSentAtRef.current = now;
      sendCommand({ type: 'SET_VOLUME', volume: nextVal });
    }
  };

  const handlePcSliderRelease = () => {
    if (pcDraftVolume !== null) {
      sendCommand({ type: 'SET_VOLUME', volume: pcDraftVolume });
      setPcDraftVolume(null);
    }
  };

  const handleDiscoverAll = async () => {
    setIsDiscoveringSmartTv(true);
    setSmartTvError(null);
    if (isVestelSelected) {
      sendCommand({ type: 'TV_DISCOVER' });
    }
    triggerFeedback(copy.statusSearching);
    try {
      const res = await discoverSmartTvDevices();
      if (res.status) setSmartTvStatus(res.status);
      const found = res.devices ?? [];
      setDiscoveredDevices(found);
      if (found.length > 0) {
        setShowSettings(true);
        triggerFeedback(copy.discoveredCountToast.replace('{count}', String(found.length)));
      } else {
        triggerFeedback(copy.noDiscoveredToast);
      }
    } finally {
      setIsDiscoveringSmartTv(false);
    }
  };

  const handleConnectHost = async (brand: SmartTvBrand, rawHost: string) => {
    const trimmed = rawHost.trim();
    const targetMeta = getBrandMeta(brand);

    if (!trimmed) {
      if (brand === 'vestel') {
        sendCommand({ type: 'TV_SET_CONFIG', host: null });
        setIpValidationError(null);
        setSmartTvError(null);
        triggerFeedback('TV IP');
        return;
      }
      setIpValidationError(copy.ipValidationError);
      ipInputRef.current?.focus();
      return;
    }

    if (!isValidLanTvHost(trimmed)) {
      setIpValidationError(copy.ipValidationError);
      ipInputRef.current?.focus();
      return;
    }

    setIpValidationError(null);
    setSmartTvError(null);
    setIsConnectingSmartTv(true);
    userChoseBrandRef.current = true;
    setSelectedBrand(brand);
    setHostInput(trimmed);

    try {
      if (brand === 'vestel') {
        sendCommand({ type: 'TV_SET_CONFIG', host: trimmed });
      }
      const res = await connectSmartTv(brand, trimmed);
      if (res.status) setSmartTvStatus(res.status);
      if (!res.ok) {
        const msg =
          res.error ??
          copy.connectFailedFallback
            .replace('{brand}', targetMeta.label)
            .replace('{host}', trimmed);
        setSmartTvError(msg);
        triggerFeedback(msg);
        return;
      }
      triggerFeedback(
        copy.connectedToast.replace('{brand}', targetMeta.label).replace('{host}', trimmed)
      );
    } finally {
      setIsConnectingSmartTv(false);
    }
  };

  const handleSaveHostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleConnectHost(selectedBrand, hostInput);
  };

  const handleDpad = (dir: NavigationDirection) => {
    if (dpadTarget === 'tv') {
      if (isVestelSelected) {
        const map: Record<NavigationDirection, VestelKeyName> = {
          UP: 'UP',
          DOWN: 'DOWN',
          LEFT: 'LEFT',
          RIGHT: 'RIGHT',
          SELECT: 'OK'
        };
        sendTvKey(map[dir], dir === 'SELECT' ? 'TV OK' : undefined);
      } else {
        void dispatchSmartTvKey(
          mapNavigationToSmartTvKey(dir),
          dir === 'SELECT' ? `${brandMeta.shortLabel} OK` : undefined
        );
      }
    } else {
      sendCommand({ type: 'NAVIGATE', direction: dir });
      if (dir === 'SELECT') triggerFeedback('PC OK');
    }
  };

  const handleBack = () => {
    if (dpadTarget === 'tv') {
      sendTvKey('BACK', copy.backLabel);
    } else {
      sendCommand({ type: 'COMMAND', action: 'GO_BACK' });
      triggerFeedback(copy.backLabel);
    }
  };

  const handleTuneInputDigits = () => {
    const num = Number(channelDigits);
    if (!Number.isInteger(num) || num < 1 || num > 9999) {
      triggerFeedback(copy.channelDigitsError);
      return;
    }
    sendCommand({ type: 'TV_TUNE_CHANNEL', channelNumber: num });
    triggerFeedback(`CH ${num}`);
    setChannelDigits('');
  };

  const handleSaveFavorite = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(newChannelNumber);
    if (!newChannelName.trim() || !Number.isInteger(num) || num < 1 || num > 9999) {
      triggerFeedback(copy.channelAddError);
      return;
    }
    sendCommand({
      type: 'TV_SAVE_FAVORITE_CHANNEL',
      name: newChannelName.trim(),
      channelNumber: num
    });
    triggerFeedback(`${num} - ${newChannelName.trim()}`);
    setNewChannelName('');
    setNewChannelNumber('');
    setShowAddChannel(false);
  };

  const visibleError = rawError && rawError !== dismissedErrorText ? rawError : null;
  const statusText = formatTvStatusLabel(
    {
      brand: selectedBrand,
      host: activeHost,
      connected: isTvConnected,
      discovering: isDiscovering
    },
    locale
  );

  const lastKeepAwakeLabel = vestelTv.lastKeepAwakeAt
    ? new Date(vestelTv.lastKeepAwakeAt).toLocaleTimeString(locale === 'tr' ? 'tr-TR' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit'
      })
    : null;

  return (
    <div className="remote-tab-pane kumanda-pane">
      {/* 1. Apple HIG Segmented Brand Selector (LG, Samsung, Android TV, Vestel) */}
      <div
        className="smarttv-brand-bar"
        role="group"
        aria-label={copy.brandSelectorAria}
      >
        {SMART_TV_BRAND_OPTIONS.map((opt) => {
          const isSelected = selectedBrand === opt.brand;
          const adapterOnline =
            opt.brand === 'vestel'
              ? Boolean(vestelTv.connected || smartTvStatus?.adapters.vestel?.connected)
              : Boolean(smartTvStatus?.adapters[opt.brand]?.connected);
          return (
            <button
              key={opt.brand}
              type="button"
              className={`smarttv-brand-seg ${isSelected ? 'is-active' : ''}`}
              aria-pressed={isSelected}
              onClick={() => handleSelectBrand(opt.brand)}
            >
              <span
                className={`smarttv-brand-dot ${adapterOnline ? 'is-online' : ''}`}
                aria-hidden="true"
              />
              <span>{opt.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* 2. Compact TV Connection & Power Header */}
      <div className="kumanda-tv-bar">
        <div className="kumanda-tv-status">
          <span
            className={`vestel-status-dot ${
              isTvConnected ? 'is-online' : activeHost ? 'is-standby' : 'is-offline'
            }`}
            aria-hidden="true"
          />
          <span className="kumanda-tv-host">{statusText}</span>
          {!activeHost && !isDiscovering && (
            <button
              type="button"
              className="kumanda-pill-btn is-accent"
              onClick={() => void handleDiscoverAll()}
            >
              <Search size={12} strokeWidth={2.4} aria-hidden="true" />
              <span>{copy.discoverBtn}</span>
            </button>
          )}
        </div>

        <div className="kumanda-tv-actions">
          {isVestelSelected && (
            <button
              type="button"
              className={`kumanda-pill-btn ${vestelTv.keepAwakeEnabled ? 'is-active' : ''}`}
              title={copy.keepAwakeTitle}
              aria-pressed={vestelTv.keepAwakeEnabled}
              onClick={() => {
                const next = !vestelTv.keepAwakeEnabled;
                sendCommand({ type: 'TV_SET_CONFIG', keepAwakeEnabled: next });
                triggerFeedback(
                  next ? copy.keepAwakeEnabledToast : copy.keepAwakeDisabledToast
                );
              }}
            >
              <Sparkles size={12} strokeWidth={2.3} aria-hidden="true" />
              <span>{vestelTv.keepAwakeEnabled ? copy.keepAwakeOn : copy.keepAwakeOff}</span>
            </button>
          )}

          <button
            type="button"
            className={`kumanda-icon-btn ${showSettings ? 'is-active' : ''}`}
            aria-label={copy.settingsAria}
            aria-expanded={showSettings}
            onClick={() => setShowSettings((prev) => !prev)}
          >
            <SlidersHorizontal size={15} strokeWidth={2.2} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`kumanda-icon-btn is-power ${confirmPowerOff ? 'is-confirm' : ''}`}
            aria-label={confirmPowerOff ? copy.powerConfirmLabel : copy.powerLabel}
            onClick={() => {
              if (!confirmPowerOff) {
                setConfirmPowerOff(true);
                triggerFeedback(copy.powerConfirmToast);
                return;
              }
              setConfirmPowerOff(false);
              sendTvKey('POWER', copy.powerSentToast);
            }}
          >
            <Power size={15} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Dismissible compact error notice */}
      {visibleError && (
        <div className="kumanda-error-pill" role="alert">
          <span>{visibleError}</span>
          <button
            type="button"
            className="kumanda-error-close"
            aria-label={copy.dismissErrorAria}
            onClick={() => {
              setDismissedErrorText(visibleError);
              setSmartTvError(null);
            }}
          >
            <X size={13} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Collapsible Multi-Brand Smart TV Connection & Discovery Panel */}
      {showSettings && (
        <section className="kumanda-settings-drawer" aria-label={copy.settingsAria}>
          <div className="kumanda-settings-top">
            <strong>{copy.settingsTitle.replace('{brand}', brandMeta.label)}</strong>
            <button
              type="button"
              className="remote-btn remote-btn-accent remote-btn-sm"
              disabled={isDiscovering}
              onClick={() => void handleDiscoverAll()}
            >
              <Search size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>{isDiscovering ? copy.discoveringBtn : copy.scanNetworkBtn}</span>
            </button>
          </div>

          <form className="smarttv-connect-form" onSubmit={handleSaveHostSubmit} noValidate>
            <label htmlFor={ipInputId} className="smarttv-field-label">
              {copy.ipLabel}
            </label>
            <span id={ipHintId} className="smarttv-field-hint">
              {brandMeta.pairingHint[locale]}
            </span>
            <div className="vestel-ip-form">
              <input
                ref={ipInputRef}
                id={ipInputId}
                type="text"
                inputMode="decimal"
                className="remote-search-input vestel-ip-input"
                placeholder={copy.ipPlaceholder}
                value={hostInput}
                aria-describedby={ipValidationError ? `${ipHintId} ${ipErrorId}` : ipHintId}
                aria-invalid={ipValidationError ? 'true' : undefined}
                onChange={(e) => {
                  const val = e.target.value;
                  setHostInput(val);
                  if (ipValidationError && (!val.trim() || isValidLanTvHost(val))) {
                    setIpValidationError(null);
                  }
                }}
                onBlur={() => {
                  setIpTouched(true);
                  const val = hostInput.trim();
                  if (val && !isValidLanTvHost(val)) {
                    setIpValidationError(copy.ipValidationError);
                  }
                }}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="done"
              />
              <button
                type="submit"
                className="remote-btn remote-btn-accent remote-btn-sm"
                disabled={isConnectingSmartTv}
              >
                {isConnectingSmartTv
                  ? copy.connectingBtn
                  : isVestelSelected
                    ? copy.saveBtn
                    : copy.connectBtn}
              </button>
            </div>
            {ipTouched || ipValidationError ? (
              ipValidationError ? (
                <p id={ipErrorId} className="smarttv-field-error" role="alert">
                  {ipValidationError}
                </p>
              ) : null
            ) : null}
          </form>

          {discoveredDevices.length > 0 && (
            <div className="smarttv-discovered-wrap">
              <span className="smarttv-discovered-title">{copy.discoveredHeading}</span>
              <div className="smarttv-discovered-list">
                {discoveredDevices.map((device) => {
                  const meta = getBrandMeta(device.brand);
                  const isCurrent =
                    selectedBrand === device.brand && activeHost === device.host;
                  return (
                    <button
                      key={`${device.brand}:${device.host}`}
                      type="button"
                      className={`smarttv-device-chip ${isCurrent ? 'is-active' : ''}`}
                      onClick={() => void handleConnectHost(device.brand, device.host)}
                    >
                      <Wifi size={13} strokeWidth={2.2} aria-hidden="true" />
                      <span className="smarttv-device-meta">
                        <strong>{device.name || meta.label}</strong>
                        <small>
                          {meta.shortLabel} · {device.host}
                          {device.requiresPairing ? ` · ${copy.pairingRequiredTag}` : ''}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isVestelSelected && (
            <>
              <div className="kumanda-settings-grid">
                <label htmlFor={protocolSelectId} className="kumanda-field">
                  <span>{copy.protocolLabel}</span>
                  <select
                    id={protocolSelectId}
                    className="vestel-select"
                    value={vestelTv.protocolVariant}
                    onChange={(e) => {
                      sendCommand({
                        type: 'TV_SET_CONFIG',
                        protocolVariant: e.target.value as VestelProtocolVariant
                      });
                      triggerFeedback(`${copy.protocolLabel}: ${e.target.value}`);
                    }}
                  >
                    <option value="auto">{copy.protocolAuto}</option>
                    <option value="vr_remote">VR Remote (:56789)</option>
                    <option value="smartcenter">SmartCenter (:56789)</option>
                    <option value="raw_tcp">TCP (:4660)</option>
                  </select>
                </label>

                <label htmlFor={keepAwakeSelectId} className="kumanda-field">
                  <span>{copy.keepAwakeIntervalLabel}</span>
                  <select
                    id={keepAwakeSelectId}
                    className="vestel-select"
                    value={vestelTv.keepAwakeIntervalMinutes}
                    onChange={(e) => {
                      sendCommand({
                        type: 'TV_SET_CONFIG',
                        keepAwakeIntervalMinutes: Number(e.target.value)
                      });
                      triggerFeedback(`${e.target.value} ${copy.minutesSuffix}`);
                    }}
                  >
                    <option value={30}>30 {copy.minutesSuffix}</option>
                    <option value={45}>45 {copy.minutesSuffix}</option>
                    <option value={60}>60 {copy.minutesSuffix}</option>
                    <option value={90}>90 {copy.minutesSuffix}</option>
                  </select>
                </label>
              </div>

              <div className="kumanda-settings-footer">
                <span>
                  {lastKeepAwakeLabel
                    ? `${copy.lastSignalLabel}: ${lastKeepAwakeLabel}`
                    : brandMeta.pairingHint[locale]}
                </span>
                <button
                  type="button"
                  className="kumanda-pill-btn"
                  onClick={() => {
                    sendCommand({ type: 'TV_DISMISS_SLEEP_PROMPT', strategy: 'right_ok' });
                    triggerFeedback(copy.dismissSleepRightOkToast);
                  }}
                >
                  {copy.dismissSleepRightOk}
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* 3. PRIMARY CARD AT TOP: TV & PC Volume Controls */}
      <section className="kumanda-volume-card" aria-label={copy.volumeCardAria}>
        {/* TV Volume */}
        <div className="kumanda-vol-block">
          <div className="kumanda-vol-header">
            <label htmlFor={hasAbsoluteVolume ? tvSliderId : undefined} className="kumanda-vol-label">
              <Tv size={14} strokeWidth={2.3} aria-hidden="true" />
              <span>{copy.tvVolumeLabel}</span>
            </label>
            <div className="kumanda-vol-controls">
              <button
                type="button"
                className="kumanda-step-btn"
                aria-label={copy.tvVolumeDownAria}
                onClick={() => sendTvKey('VOL_DOWN')}
              >
                <Minus size={14} strokeWidth={2.5} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`kumanda-mute-pill ${serverTvMuted ? 'is-muted' : ''}`}
                aria-label={serverTvMuted ? copy.tvUnmuteAria : copy.tvMuteAria}
                aria-pressed={serverTvMuted}
                onClick={() =>
                  sendTvKey('MUTE', serverTvMuted ? copy.tvUnmuteAria : copy.tvMuteAria)
                }
              >
                {serverTvMuted ? (
                  <VolumeX size={13} strokeWidth={2.3} aria-hidden="true" />
                ) : (
                  <Volume2 size={13} strokeWidth={2.3} aria-hidden="true" />
                )}
                <span>
                  {serverTvMuted
                    ? copy.mutedLabel
                    : hasAbsoluteVolume
                      ? `${displayTvVolume}%`
                      : copy.tvMuteAria.split(' ')[0]}
                </span>
              </button>
              <button
                type="button"
                className="kumanda-step-btn"
                aria-label={copy.tvVolumeUpAria}
                onClick={() => sendTvKey('VOL_UP')}
              >
                <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
              </button>
            </div>
          </div>
          {hasAbsoluteVolume ? (
            <input
              id={tvSliderId}
              type="range"
              min={0}
              max={100}
              value={displayTvVolume}
              className="remote-range-slider"
              aria-label={copy.tvVolumeLabel}
              aria-valuetext={serverTvMuted ? copy.mutedLabel : `${displayTvVolume}%`}
              style={
                {
                  '--attr-min': 0,
                  '--attr-max': 100,
                  '--control-value': displayTvVolume
                } as React.CSSProperties
              }
              onChange={handleTvSliderChange}
              onPointerUp={handleTvSliderRelease}
              onTouchEnd={handleTvSliderRelease}
              onBlur={handleTvSliderRelease}
            />
          ) : (
            <p className="smarttv-vol-hint">
              {copy.keyBasedVolumeHint.replace('{brand}', brandMeta.label)}
            </p>
          )}
        </div>

        {/* PC Volume */}
        <div className="kumanda-vol-block kumanda-vol-block-secondary">
          <div className="kumanda-vol-header">
            <label htmlFor={pcSliderId} className="kumanda-vol-label">
              <Monitor size={14} strokeWidth={2.3} aria-hidden="true" />
              <span>{copy.pcVolumeLabel}</span>
            </label>
            <div className="kumanda-vol-controls">
              <button
                type="button"
                className={`kumanda-mute-pill ${muted ? 'is-muted' : ''}`}
                aria-label={muted ? copy.pcUnmuteAria : copy.pcMuteAria}
                aria-pressed={muted}
                onClick={() => sendCommand({ type: 'COMMAND', action: 'TOGGLE_MUTE' })}
              >
                {muted ? (
                  <VolumeX size={13} strokeWidth={2.3} aria-hidden="true" />
                ) : (
                  <Volume2 size={13} strokeWidth={2.3} aria-hidden="true" />
                )}
                <span>{muted ? copy.mutedLabel : `${displayPcVolume}%`}</span>
              </button>
            </div>
          </div>
          <input
            id={pcSliderId}
            type="range"
            min={0}
            max={100}
            value={displayPcVolume}
            className="remote-range-slider"
            aria-label={copy.pcVolumeLabel}
            aria-valuetext={muted ? copy.mutedLabel : `${displayPcVolume}%`}
            style={
              {
                '--attr-min': 0,
                '--attr-max': 100,
                '--control-value': displayPcVolume
              } as React.CSSProperties
            }
            onChange={handlePcSliderChange}
            onPointerUp={handlePcSliderRelease}
            onTouchEnd={handlePcSliderRelease}
            onBlur={handlePcSliderRelease}
          />
        </div>
      </section>

      {/* 4. Compact Quick Actions Strip */}
      <div className="kumanda-quick-strip">
        <button
          type="button"
          className="kumanda-quick-btn"
          onClick={() => sendTvKey('SOURCE', copy.sourceLabel)}
        >
          <Monitor size={17} strokeWidth={2.2} aria-hidden="true" />
          <span>{copy.sourceLabel}</span>
        </button>

        <button
          type="button"
          className="kumanda-quick-btn"
          onClick={() => {
            if (isVestelSelected || dpadTarget === 'pc') {
              sendCommand({ type: 'COMMAND', action: 'TOGGLE_PLAY' });
              triggerFeedback(copy.playLabel);
            } else {
              void dispatchSmartTvKey('PLAY_PAUSE', copy.playLabel);
            }
          }}
        >
          {playerStatus === 'playing' ? (
            <Pause size={17} strokeWidth={2.2} fill="currentColor" aria-hidden="true" />
          ) : (
            <Play size={17} strokeWidth={2.2} fill="currentColor" aria-hidden="true" />
          )}
          <span>{copy.playLabel}</span>
        </button>

        {isVestelSelected ? (
          <button
            type="button"
            className="kumanda-quick-btn is-accent"
            onClick={() => {
              sendCommand({ type: 'TV_DISMISS_SLEEP_PROMPT', strategy: 'exit' });
              triggerFeedback(copy.dismissSleepExitToast);
            }}
          >
            <ShieldAlert size={17} strokeWidth={2.2} aria-hidden="true" />
            <span>{copy.dismissAlertLabel}</span>
          </button>
        ) : (
          <button
            type="button"
            className="kumanda-quick-btn is-accent"
            onClick={() => void dispatchSmartTvKey('HOME', copy.homeLabel)}
          >
            <Home size={17} strokeWidth={2.2} aria-hidden="true" />
            <span>{copy.homeLabel}</span>
          </button>
        )}

        <button
          type="button"
          className="kumanda-quick-btn"
          onClick={() => {
            if (isVestelSelected) {
              sendCommand({ type: 'COMMAND', action: 'GO_HOME' });
              triggerFeedback(copy.homeLabel);
            } else {
              void dispatchSmartTvKey('MENU', copy.menuLabel);
            }
          }}
        >
          {isVestelSelected ? (
            <Home size={17} strokeWidth={2.2} aria-hidden="true" />
          ) : (
            <Tv size={17} strokeWidth={2.2} aria-hidden="true" />
          )}
          <span>{isVestelSelected ? copy.homeLabel : copy.menuLabel}</span>
        </button>
      </div>

      {/* 5. Compact D-Pad Navigation Card */}
      <section className="remote-dpad-card kumanda-dpad-compact">
        <div className="kumanda-dpad-header">
          <button type="button" className="kumanda-corner-btn" onClick={handleBack}>
            <Undo2 size={14} strokeWidth={2.2} aria-hidden="true" /> {copy.backLabel}
          </button>

          <div
            className="kumanda-target-switch"
            role="group"
            aria-label={copy.dpadTargetAria}
          >
            <button
              type="button"
              className={dpadTarget === 'tv' ? 'is-active' : ''}
              aria-pressed={dpadTarget === 'tv'}
              onClick={() => setDpadTarget('tv')}
            >
              TV
            </button>
            <button
              type="button"
              className={dpadTarget === 'pc' ? 'is-active' : ''}
              aria-pressed={dpadTarget === 'pc'}
              onClick={() => setDpadTarget('pc')}
            >
              PC
            </button>
          </div>

          <button
            type="button"
            className="kumanda-corner-btn"
            onClick={() =>
              isVestelSelected
                ? sendTvKey('EXIT', copy.exitLabel)
                : void dispatchSmartTvKey('HOME', copy.homeLabel)
            }
          >
            {isVestelSelected ? (
              <>
                <X size={14} strokeWidth={2.2} aria-hidden="true" /> {copy.exitLabel}
              </>
            ) : (
              <>
                <Home size={14} strokeWidth={2.2} aria-hidden="true" /> {copy.homeLabel}
              </>
            )}
          </button>
        </div>

        <div className="remote-dpad-grid kumanda-dpad-grid-compact">
          <div />
          <button
            type="button"
            className="remote-dpad-btn"
            aria-label={copy.upAria}
            onClick={() => handleDpad('UP')}
          >
            <ChevronUp size={24} strokeWidth={2.5} aria-hidden="true" />
          </button>
          <div />

          <button
            type="button"
            className="remote-dpad-btn"
            aria-label={copy.leftAria}
            onClick={() => handleDpad('LEFT')}
          >
            <ChevronLeft size={24} strokeWidth={2.5} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="remote-dpad-btn remote-dpad-ok"
            aria-label={copy.okAria}
            onClick={() => handleDpad('SELECT')}
          >
            OK
          </button>
          <button
            type="button"
            className="remote-dpad-btn"
            aria-label={copy.rightAria}
            onClick={() => handleDpad('RIGHT')}
          >
            <ChevronRight size={24} strokeWidth={2.5} aria-hidden="true" />
          </button>

          <div />
          <button
            type="button"
            className="remote-dpad-btn"
            aria-label={copy.downAria}
            onClick={() => handleDpad('DOWN')}
          >
            <ChevronDown size={24} strokeWidth={2.5} aria-hidden="true" />
          </button>
          <div />
        </div>

        {isVestelSelected ? (
          <div className="kumanda-subkeys-row">
            <button
              type="button"
              className="kumanda-subkey-btn"
              onClick={() => sendTvKey('MENU', copy.menuLabel)}
            >
              <Tv size={13} strokeWidth={2.2} aria-hidden="true" /> {copy.menuLabel}
            </button>
            <button
              type="button"
              className="kumanda-subkey-btn"
              onClick={() => sendTvKey('INFO', copy.infoLabel)}
            >
              <Info size={13} strokeWidth={2.2} aria-hidden="true" /> {copy.infoLabel}
            </button>
            <button
              type="button"
              className="kumanda-subkey-btn"
              onClick={() => sendTvKey('TV_DTV', 'TV/DTV')}
            >
              <Radio size={13} strokeWidth={2.2} aria-hidden="true" /> TV/DTV
            </button>
            <button
              type="button"
              className={`kumanda-subkey-btn ${showNumPad ? 'is-active' : ''}`}
              aria-pressed={showNumPad}
              onClick={() => setShowNumPad((prev) => !prev)}
            >
              <Hash size={13} strokeWidth={2.2} aria-hidden="true" /> 123
            </button>
          </div>
        ) : (
          <div className="kumanda-subkeys-row smarttv-subkeys-row">
            <button
              type="button"
              className="kumanda-subkey-btn"
              onClick={() => void dispatchSmartTvKey('MENU', copy.menuLabel)}
            >
              <Tv size={13} strokeWidth={2.2} aria-hidden="true" /> {copy.menuLabel}
            </button>
            <button
              type="button"
              className="kumanda-subkey-btn"
              onClick={() => void dispatchSmartTvKey('SOURCE', copy.sourceLabel)}
            >
              <Monitor size={13} strokeWidth={2.2} aria-hidden="true" /> {copy.sourceLabel}
            </button>
            <button
              type="button"
              className="kumanda-subkey-btn"
              onClick={() => void dispatchSmartTvKey('PLAY_PAUSE', copy.playLabel)}
            >
              <Play size={13} strokeWidth={2.2} aria-hidden="true" /> {copy.playLabel}
            </button>
          </div>
        )}
      </section>

      {/* Collapsible 0-9 Number Pad (Vestel) */}
      {isVestelSelected && showNumPad && (
        <section className="vestel-card">
          <div className="vestel-channel-entry">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={9999}
              className="remote-search-input vestel-ip-input"
              placeholder={copy.channelDigitsPlaceholder}
              aria-label={copy.channelDigitsPlaceholder}
              value={channelDigits}
              onChange={(e) => setChannelDigits(e.target.value)}
            />
            <button
              type="button"
              className="remote-btn remote-btn-accent remote-btn-sm"
              onClick={handleTuneInputDigits}
            >
              {copy.goBtn}
            </button>
          </div>

          <div className="vestel-numpad-grid">
            {(['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const).map((digit) => (
              <button
                key={digit}
                type="button"
                className="vestel-numpad-btn"
                onClick={() => sendTvKey(`NUM_${digit}` as VestelKeyName, digit)}
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              className="vestel-numpad-btn vestel-numpad-fn"
              onClick={() => sendTvKey('BACK', copy.backLabel)}
            >
              {copy.backLabel}
            </button>
            <button
              type="button"
              className="vestel-numpad-btn"
              onClick={() => sendTvKey('NUM_0', '0')}
            >
              0
            </button>
            <button
              type="button"
              className="vestel-numpad-btn vestel-numpad-ok"
              onClick={() => sendTvKey('OK', 'OK')}
            >
              OK
            </button>
          </div>
        </section>
      )}

      {/* 6. Unified Channels Card (CH +/- for all brands; Favorites for Vestel) */}
      <section className="kumanda-fav-section">
        <div className="kumanda-fav-header">
          <span className="kumanda-deck-label">{copy.channelsLabel}</span>
          <div className="kumanda-ch-inline">
            <button
              type="button"
              className="kumanda-ch-step-btn"
              aria-label={copy.prevChannelAria}
              onClick={() => sendTvKey('CH_DOWN', 'CH -')}
            >
              <ChevronDown size={15} strokeWidth={2.5} aria-hidden="true" />
              <span>CH−</span>
            </button>
            <button
              type="button"
              className="kumanda-ch-step-btn"
              aria-label={copy.nextChannelAria}
              onClick={() => sendTvKey('CH_UP', 'CH +')}
            >
              <ChevronUp size={15} strokeWidth={2.5} aria-hidden="true" />
              <span>CH+</span>
            </button>
            {isVestelSelected && (
              <button
                type="button"
                className="kumanda-pill-btn"
                aria-expanded={showAddChannel}
                onClick={() => setShowAddChannel((prev) => !prev)}
              >
                <Plus size={12} strokeWidth={2.4} aria-hidden="true" /> {copy.addChannelBtn}
              </button>
            )}
          </div>
        </div>

        {isVestelSelected && showAddChannel && (
          <form className="vestel-add-channel-form" onSubmit={handleSaveFavorite}>
            <input
              type="text"
              maxLength={40}
              className="remote-search-input vestel-ip-input"
              placeholder={copy.channelNamePlaceholder}
              aria-label={copy.channelNamePlaceholder}
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
            />
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={9999}
              className="remote-search-input vestel-ch-num-input"
              placeholder={copy.channelNoPlaceholder}
              aria-label={copy.channelNoPlaceholder}
              value={newChannelNumber}
              onChange={(e) => setNewChannelNumber(e.target.value)}
            />
            <button type="submit" className="remote-btn remote-btn-accent remote-btn-sm">
              {copy.addChannelBtn}
            </button>
          </form>
        )}

        {isVestelSelected && vestelTv.favoriteChannels.length > 0 && (
          <div className="vestel-fav-grid">
            {vestelTv.favoriteChannels.map((ch) => (
              <div key={ch.id} className="vestel-fav-chip">
                <button
                  type="button"
                  className="vestel-fav-btn"
                  onClick={() => {
                    sendCommand({ type: 'TV_TUNE_CHANNEL', channelNumber: ch.channelNumber });
                    triggerFeedback(`${ch.channelNumber} - ${ch.name}`);
                  }}
                >
                  <span className="vestel-fav-num">{ch.channelNumber}</span>
                  <span className="vestel-fav-name">{ch.name}</span>
                </button>
                <button
                  type="button"
                  className="vestel-fav-del"
                  aria-label={copy.deleteChannelAria.replace('{name}', ch.name)}
                  onClick={() => {
                    sendCommand({ type: 'TV_DELETE_FAVORITE_CHANNEL', id: ch.id });
                    triggerFeedback(ch.name);
                  }}
                >
                  <Trash2 size={13} strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active TV Episode / Save Progress Prompt */}
      {activeTabCandidate && (
        <div className="remote-active-tab-card">
          <header className="remote-active-tab-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <Tv size={16} strokeWidth={2.2} aria-hidden="true" />
              {copy.activeTabHeading}
            </span>
            <span>{copy.liveBadge}</span>
          </header>
          <div className="remote-active-tab-title">
            {activeTabCandidate.title || activeTabCandidate.url}
          </div>
          <button
            type="button"
            className="remote-btn remote-btn-accent remote-btn-full"
            onClick={() => {
              sendCommand({
                type: 'SAVE_PROGRESS',
                url: activeTabCandidate.url,
                title: activeTabCandidate.title
              });
              triggerFeedback(copy.progressSavedToast);
            }}
          >
            <BookmarkCheck size={16} strokeWidth={2.2} aria-hidden="true" />
            {copy.saveProgressBtn}
          </button>
        </div>
      )}
    </div>
  );
}
