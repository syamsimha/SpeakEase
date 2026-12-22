import {
  Check,
  Pencil,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from '../context/useApp';
import {
  isValidEmail,
  isValidPhoneNumber,
  isValidTelegramChatId,
} from '../services/emergency';
import {
  registerCaregiverFcmTokenApi,
  requestBrowserPushToken,
} from '../services/firebaseClient';
import type { CaregiverSlotNumber, EmergencyCaregiver } from '../types';

function CaregiverSlotCard({
  caregiver,
  onSave,
  onClear,
}: {
  caregiver: EmergencyCaregiver;
  onSave: (cg: EmergencyCaregiver) => Promise<boolean>;
  onClear: (slot: CaregiverSlotNumber) => Promise<boolean>;
}) {
  const { t, showToast } = useApp();
  const isRegistered = Boolean(caregiver.name.trim() && caregiver.phone.trim());
  const [isEditing, setIsEditing] = useState(!isRegistered);
  const [name, setName] = useState(caregiver.name);
  const [phone, setPhone] = useState(caregiver.phone);
  const [email, setEmail] = useState(caregiver.email ?? '');
  const [telegramChatId, setTelegramChatId] = useState(caregiver.telegramChatId ?? '');
  const [notificationConsent, setNotificationConsent] = useState(
    Boolean(caregiver.notificationConsent),
  );
  const [fcmToken, setFcmToken] = useState(caregiver.fcmToken ?? '');
  const [pushLoading, setPushLoading] = useState(false);
  const [pushFeedback, setPushFeedback] = useState('');
  const [error, setError] = useState('');

  const handleEnablePush = async () => {
    if (!notificationConsent) {
      setPushFeedback('Enable caregiver notification consent first.');
      return;
    }
    setPushLoading(true);
    setPushFeedback('');
    const tokenRes = await requestBrowserPushToken();
    if (tokenRes.ok === false) {
      setPushFeedback(tokenRes.error);
      setPushLoading(false);
      return;
    }
    const regRes = await registerCaregiverFcmTokenApi({
      slot: caregiver.slot,
      fcmToken: tokenRes.token,
      notificationConsent: true,
    });
    if (!regRes.ok) {
      setPushFeedback(regRes.error ?? 'Failed to register push token with backend.');
      setPushLoading(false);
      return;
    }
    setFcmToken(tokenRes.token);
    await onSave({
      slot: caregiver.slot,
      name: name.trim() || caregiver.name,
      phone: phone.trim() || caregiver.phone,
      email: email.trim() || undefined,
      telegramChatId: telegramChatId.trim() || undefined,
      fcmToken: tokenRes.token,
      notificationConsent: true,
    });
    setPushFeedback('Browser push notifications enabled for this caregiver slot.');
    setPushLoading(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();
    const trimmedChatId = telegramChatId.trim();

    if (!trimmedName || !trimmedPhone) {
      setError(t.emergency.missingNameOrPhoneError);
      return;
    }
    if (!isValidPhoneNumber(trimmedPhone)) {
      setError(t.emergency.invalidPhoneError);
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setError('Please enter a valid caregiver email address.');
      return;
    }
    if (!isValidTelegramChatId(trimmedChatId)) {
      setError('Telegram Chat ID must be a numeric ID (5 to 20 digits).');
      return;
    }

    setError('');
    const ok = await onSave({
      slot: caregiver.slot,
      name: trimmedName,
      phone: trimmedPhone,
      email: trimmedEmail || undefined,
      telegramChatId: trimmedChatId || undefined,
      fcmToken: fcmToken || caregiver.fcmToken,
      notificationConsent,
    });
    if (ok) {
      showToast(t.emergency.contactSavedToast, 'success');
      setIsEditing(false);
    }
  };

  const handleClear = async () => {
    const ok = await onClear(caregiver.slot);
    if (ok) {
      setName('');
      setPhone('');
      setEmail('');
      setTelegramChatId('');
      setNotificationConsent(false);
      setError('');
      setIsEditing(true);
      showToast(t.emergency.contactClearedToast, 'info');
    }
  };

  const slotTitle = `${t.emergency.caregiverSlot} ${caregiver.slot}`;
  const nameInputId = `caregiver-slot-${caregiver.slot}-name`;
  const phoneInputId = `caregiver-slot-${caregiver.slot}-phone`;
  const emailInputId = `caregiver-slot-${caregiver.slot}-email`;
  const telegramInputId = `caregiver-slot-${caregiver.slot}-telegram`;
  const consentInputId = `caregiver-slot-${caregiver.slot}-consent`;

  return (
    <div
      className={`se-card rounded-2xl border-2 p-4 space-y-3 ${
        isRegistered
          ? 'border-[var(--se-border)] bg-[var(--se-surface)]'
          : 'border-dashed border-[var(--se-border)] bg-[var(--se-surface-soft)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm font-extrabold ${
              isRegistered
                ? 'bg-[var(--se-success-soft)] text-[var(--se-success)] border border-emerald-300'
                : 'bg-[var(--se-surface)] text-[var(--se-accent)] border border-[var(--se-border)]'
            }`}
          >
            {caregiver.slot}
          </span>
          <h3 className="text-base font-extrabold text-[var(--se-text)]">
            {slotTitle}
          </h3>
        </div>
        {isRegistered && !isEditing && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-[var(--se-success-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--se-success)]">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.emergency.registeredCountLabel}</span>
          </span>
        )}
      </div>

      {isEditing ? (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
          <div>
            <label
              htmlFor={nameInputId}
              className="mb-1 block text-sm font-semibold text-[var(--se-text-muted)]"
            >
              {slotTitle} — {t.emergency.caregiverNameLabel}
            </label>
            <input
              id={nameInputId}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.emergency.caregiverNamePlaceholder}
              className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2.5 text-base text-[var(--se-text)]"
            />
          </div>

          <div>
            <label
              htmlFor={phoneInputId}
              className="mb-1 block text-sm font-semibold text-[var(--se-text-muted)]"
            >
              {slotTitle} — {t.emergency.caregiverPhoneLabel}
            </label>
            <input
              id={phoneInputId}
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t.emergency.caregiverPhonePlaceholder}
              className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2.5 text-base text-[var(--se-text)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={emailInputId}
                className="mb-1 block text-xs font-semibold text-[var(--se-text-muted)]"
              >
                Email (optional — Resend)
              </label>
              <input
                id={emailInputId}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="caregiver@example.com"
                className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3 py-2 text-sm text-[var(--se-text)]"
              />
            </div>
            <div>
              <label
                htmlFor={telegramInputId}
                className="mb-1 block text-xs font-semibold text-[var(--se-text-muted)]"
              >
                Telegram Chat ID (optional)
              </label>
              <input
                id={telegramInputId}
                type="text"
                inputMode="numeric"
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder="e.g. 123456789"
                className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3 py-2 text-sm text-[var(--se-text)]"
              />
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-2.5">
            <input
              id={consentInputId}
              type="checkbox"
              checked={notificationConsent}
              onChange={(e) => setNotificationConsent(e.target.checked)}
              className="mt-0.5 h-5 w-5 accent-[var(--se-accent)] shrink-0"
            />
            <label htmlFor={consentInputId} className="text-xs font-semibold text-[var(--se-text)]">
              Caregiver consents to receive emergency alerts via Telegram, Email, or Push.
            </label>
          </div>

          {notificationConsent && (
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={pushLoading}
                onClick={() => void handleEnablePush()}
                className="se-btn rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3 py-1.5 text-xs font-bold text-[var(--se-accent)] hover:bg-[var(--se-surface-soft)] disabled:opacity-60"
              >
                {pushLoading
                  ? 'Requesting push token…'
                  : fcmToken
                    ? 'Refresh Browser Push Token'
                    : 'Enable Browser Push Alerts (FCM)'}
              </button>
              {pushFeedback && (
                <p className="text-xs text-[var(--se-text-muted)]">{pushFeedback}</p>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm font-semibold text-[var(--se-danger)]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              aria-label={`${t.emergency.saveContactBtn} (${slotTitle})`}
              className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-4 py-2 text-sm font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{t.emergency.saveContactBtn}</span>
            </button>

            {isRegistered && (
              <button
                type="button"
                onClick={() => {
                  setName(caregiver.name);
                  setPhone(caregiver.phone);
                  setError('');
                  setIsEditing(false);
                }}
                className="se-btn se-btn-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2 text-sm font-bold text-[var(--se-text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>{t.emergency.cancelBtn}</span>
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-3.5 py-2.5">
            <p className="text-base font-bold text-[var(--se-text)]">
              {caregiver.name}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--se-text-muted)]">
              <Phone className="h-4 w-4 text-[var(--se-accent)]" aria-hidden="true" />
              <span>{caregiver.phone}</span>
            </p>
            {(caregiver.email || caregiver.telegramChatId) && (
              <p className="mt-1 text-xs text-[var(--se-text-muted)]">
                {[
                  caregiver.email ? `Email: ${caregiver.email}` : '',
                  caregiver.telegramChatId ? `Telegram: ${caregiver.telegramChatId}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}{' '}
                ({caregiver.notificationConsent ? 'Consent granted' : 'Consent pending'})
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              aria-label={`${t.emergency.editContactBtn}: ${slotTitle}`}
              className="se-btn se-btn-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>{t.emergency.editContactBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleClear()}
              aria-label={`${t.emergency.clearSlotBtn}: ${slotTitle}`}
              className="se-btn se-btn-target inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-[var(--se-danger-soft)] px-3.5 py-2 text-sm font-bold text-[var(--se-danger)] hover:bg-red-100"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>{t.emergency.clearSlotBtn}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function UserContactForm({
  initialName,
  initialPhone,
  onSave,
}: {
  initialName: string;
  initialPhone: string;
  onSave: (contact: { name: string; phone: string }) => Promise<boolean>;
}) {
  const { t, showToast } = useApp();
  const [userName, setUserName] = useState(initialName);
  const [userPhone, setUserPhone] = useState(initialPhone);
  const [userError, setUserError] = useState('');

  const handleSaveUserContact = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedPhone = userPhone.trim();
    if (trimmedPhone && !isValidPhoneNumber(trimmedPhone)) {
      setUserError(t.emergency.invalidPhoneError);
      return;
    }
    setUserError('');
    const ok = await onSave({
      name: userName.trim(),
      phone: trimmedPhone,
    });
    if (ok) {
      showToast(t.emergency.userContactSavedToast, 'success');
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSaveUserContact(e)}
      className="rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-4 space-y-3"
      noValidate
    >
      <div>
        <h3 className="text-base font-bold text-[var(--se-text)]">
          {t.emergency.userContactTitle}
        </h3>
        <p className="text-sm text-[var(--se-text-muted)]">
          {t.emergency.userContactDesc}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="emergency-user-name"
            className="mb-1 block text-sm font-semibold text-[var(--se-text-muted)]"
          >
            {t.emergency.userNameLabel}
          </label>
          <input
            id="emergency-user-name"
            type="text"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            placeholder={t.emergency.userNamePlaceholder}
            className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2.5 text-base text-[var(--se-text)]"
          />
        </div>

        <div>
          <label
            htmlFor="emergency-user-phone"
            className="mb-1 block text-sm font-semibold text-[var(--se-text-muted)]"
          >
            {t.emergency.userPhoneLabel}
          </label>
          <input
            id="emergency-user-phone"
            type="tel"
            inputMode="tel"
            value={userPhone}
            onChange={(e) => setUserPhone(e.target.value)}
            placeholder={t.emergency.userPhonePlaceholder}
            className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2.5 text-base text-[var(--se-text)]"
          />
        </div>
      </div>

      {userError && (
        <p role="alert" className="text-sm font-semibold text-[var(--se-danger)]">
          {userError}
        </p>
      )}

      <button
        type="submit"
        className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-4 py-2.5 text-sm font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
      >
        <Save className="h-4 w-4" aria-hidden="true" />
        <span>{t.emergency.saveUserContactBtn}</span>
      </button>
    </form>
  );
}

export function CaregiverNetworkSection() {
  const {
    t,
    emergencyNetwork,
    saveEmergencyCaregiver,
    clearEmergencyCaregiver,
    saveEmergencyUserContact,
  } = useApp();

  return (
    <section
      aria-labelledby="emergency-network-heading"
      className="se-card rounded-3xl border-2 border-red-200 bg-[var(--se-surface)] p-5 shadow-xs space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="emergency-network-heading"
            className="flex items-center gap-2 text-xl font-extrabold text-[var(--se-text)]"
          >
            <UserCheck className="h-6 w-6 text-[var(--se-danger)] shrink-0" aria-hidden="true" />
            <span>{t.emergency.networkTitle}</span>
          </h2>
          <p className="mt-1 text-sm text-[var(--se-text-muted)]">
            {t.emergency.networkSubtitle}
          </p>
        </div>
      </div>

      {/* 4 Caregiver Registration Slots */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {emergencyNetwork.caregivers.map((caregiver) => (
          <CaregiverSlotCard
            key={`${caregiver.slot}-${caregiver.name}-${caregiver.phone}`}
            caregiver={caregiver}
            onSave={saveEmergencyCaregiver}
            onClear={clearEmergencyCaregiver}
          />
        ))}
      </div>

      {/* Optional User Contact Information */}
      <UserContactForm
        key={`${emergencyNetwork.userContact.name}-${emergencyNetwork.userContact.phone}`}
        initialName={emergencyNetwork.userContact.name}
        initialPhone={emergencyNetwork.userContact.phone}
        onSave={saveEmergencyUserContact}
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3 text-xs text-[var(--se-text-muted)]">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--se-accent)] mt-0.5" aria-hidden="true" />
        <p>{t.emergency.securityNotice}</p>
      </div>
    </section>
  );
}
