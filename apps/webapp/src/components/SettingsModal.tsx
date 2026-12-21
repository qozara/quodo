import React, { useState } from 'react';
import { Cloud, Cpu, Palette, RefreshCw, Sparkles, X } from 'lucide-react';
import { useOptionalGoogleAuthSession } from '@qozara/google-auth/react';
import { AGENT_BRIDGE_LOCALES, AgentSetupWizard } from '@qozara/pwa-agent-bridge';
import { VersionCheckControl } from '@qozara/pwa-update';
import { AiKeyEncryptionService } from '@quodo/ai-services';
import type { QuodoAiProviderPreference } from '@quodo/domain-core';
import { useQuodo } from '../context/QuodoContext.js';
import { getQuodoAppVersion } from '../hooks/usePwaUpdate.js';

export const SettingsModal: React.FC = () => {
  const {
    isSettingsOpen,
    setIsSettingsOpen,
    userSettings,
    updateUserSettings,
    locale,
    t,
    syncState,
    connectGoogleDrive,
    disconnectCloudStorage,
    syncNow,
  } = useQuodo();
  const googleAuth = useOptionalGoogleAuthSession();

  const [rawApiKey, setRawApiKey] = useState('');
  const [byokProvider, setByokProvider] = useState(userSettings.byokProvider ?? 'gemini');
  const [keySavedToast, setKeySavedToast] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  if (!isSettingsOpen) return null;

  const runSafeAction = async (fn: () => Promise<unknown>) => {
    setSettingsError(null);
    try {
      await fn();
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : t.settings.actionErrorGeneric);
    }
  };

  const handleSaveByokKey = async () => {
    if (!rawApiKey.trim()) return;
    await runSafeAction(async () => {
      const proxyUrl =
        (import.meta.env.VITE_AI_PROXY_URL as string | undefined) || 'https://ai.qozara.org';
      const encrypted = await AiKeyEncryptionService.encryptApiKey(
        rawApiKey.trim(),
        proxyUrl,
        () => googleAuth?.getValidAccessToken() ?? null
      );
      await updateUserSettings({
        aiProvider: 'byok',
        byokProvider,
        encryptedApiKey: encrypted,
      });
      setRawApiKey('');
      setKeySavedToast(true);
      setTimeout(() => setKeySavedToast(false), 2000);
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.settings.title}
      data-testid="settings-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90vh] w-full max-w-xl space-y-5 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-900 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
        <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold">{t.settings.title}</h2>
            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-700 dark:text-amber-400">
              {t.app.canaryBadge}
            </span>
          </div>
          <button
            type="button"
            data-testid="settings-close-btn"
            onClick={() => setIsSettingsOpen(false)}
            aria-label={t.settings.closeBtn}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {settingsError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300"
          >
            {settingsError}
          </div>
        )}

        {/* 1. Appearance & Language */}
        <section className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Palette className="h-4 w-4 text-amber-500 dark:text-amber-400" />
            <span>{t.settings.appearanceSection}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="text-zinc-600 dark:text-zinc-400">{t.settings.themeLabel}</span>
              <select
                data-testid="select-theme"
                value={userSettings.theme}
                onChange={(e) =>
                  void updateUserSettings({
                    theme: e.target.value as 'light' | 'dark' | 'system',
                  })
                }
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                <option value="dark">{t.settings.themeDark}</option>
                <option value="light">{t.settings.themeLight}</option>
                <option value="system">{t.settings.themeSystem}</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-zinc-600 dark:text-zinc-400">{t.settings.languageLabel}</span>
              <select
                data-testid="select-locale"
                value={userSettings.locale}
                onChange={(e) =>
                  void updateUserSettings({
                    locale: e.target.value as 'en' | 'es' | 'system',
                  })
                }
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                <option value="en">{t.settings.langEn}</option>
                <option value="es">{t.settings.langEs}</option>
                <option value="system">{t.settings.themeSystem}</option>
              </select>
            </label>
          </div>
        </section>

        {/* 2. Cloud Storage Sync */}
        <section className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Cloud className="h-4 w-4 text-sky-500 dark:text-sky-400" />
              <span>{t.settings.storageSection}</span>
            </div>
            <span className="rounded bg-zinc-200 px-2 py-0.5 text-[11px] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {syncState}
            </span>
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{t.sync.driveDesc}</p>
          {userSettings.active_cloud_provider === 'google-drive-sheets' ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="btn-sync-now"
                onClick={() => void syncNow()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-sky-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t.sync.syncNowBtn}
              </button>
              <button
                type="button"
                data-testid="btn-disconnect-drive"
                onClick={() => void disconnectCloudStorage()}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                {t.sync.disconnectDriveBtn}
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="btn-connect-drive"
              onClick={() => void runSafeAction(connectGoogleDrive)}
              className="rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-sky-400"
            >
              {t.sync.connectDriveBtn}
            </button>
          )}
        </section>

        {/* 3. Qozara Intelligence (In-App AI) */}
        <section className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Cpu className="h-4 w-4 text-purple-500 dark:text-purple-400" />
            <span>{t.ai.sectionTitle}</span>
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{t.ai.sectionDesc}</p>

          <select
            data-testid="select-ai-provider"
            value={userSettings.aiProvider}
            onChange={(e) =>
              void updateUserSettings({
                aiProvider: e.target.value as QuodoAiProviderPreference,
              })
            }
            className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="cloud">{t.ai.modeCloud}</option>
            <option value="byok">{t.ai.modeByok}</option>
            <option value="local">{t.ai.modeLocal}</option>
            <option value="disabled">{t.ai.modeDisabled}</option>
          </select>

          {userSettings.aiProvider === 'cloud' && googleAuth && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
              <div>
                <div className="font-semibold">{t.ai.googleAccountLabel}</div>
                <div className="text-zinc-500 dark:text-zinc-400">
                  {googleAuth.user?.email ?? t.ai.errorAuthRequired}
                </div>
              </div>
              {googleAuth.isAuthenticated && !googleAuth.isExpired ? (
                <button
                  type="button"
                  data-testid="btn-ai-google-signout"
                  onClick={() => googleAuth.signOut()}
                  className="rounded-md border border-zinc-300 px-2.5 py-1 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  {t.ai.signOutGoogleBtn}
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="btn-ai-google-signin"
                  onClick={() => void runSafeAction(() => googleAuth.signInForIdentity())}
                  className="rounded-md bg-purple-500 px-2.5 py-1 font-semibold text-zinc-950 hover:bg-purple-400"
                >
                  {t.ai.signInGoogleBtn}
                </button>
              )}
            </div>
          )}

          {userSettings.aiProvider === 'byok' && (
            <div className="space-y-2 text-xs">
              <div className="flex gap-2">
                <select
                  value={byokProvider}
                  onChange={(e) => setByokProvider(e.target.value)}
                  className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                >
                  <option value="gemini">Gemini</option>
                  <option value="openai">OpenAI</option>
                </select>
                <input
                  type="password"
                  value={rawApiKey}
                  onChange={(e) => setRawApiKey(e.target.value)}
                  placeholder={t.ai.byokKeyPlaceholder}
                  className="flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleSaveByokKey()}
                className="rounded-lg bg-purple-500 px-3 py-1.5 font-semibold text-zinc-950 hover:bg-purple-400"
              >
                {keySavedToast ? '✓' : t.ai.saveKeyBtn}
              </button>
            </div>
          )}
        </section>

        {/* 4. External AI Agents & Shortcuts (@qozara/pwa-agent-bridge) */}
        <section className="rounded-xl border border-amber-500/35 bg-amber-500/[0.06] p-4 dark:border-amber-500/25 dark:bg-zinc-900/60">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
            <Sparkles className="h-4 w-4" />
            <span>{t.settings.agentBridgeSection}</span>
          </div>
          <AgentSetupWizard
            labels={AGENT_BRIDGE_LOCALES[locale]}
            showDiagnostics={true}
            onSampleTriggered={() => setIsSettingsOpen(false)}
          />
        </section>

        {/* 5. Canary About & App Updates (@qozara/pwa-update) */}
        <section className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="font-semibold">{t.settings.aboutSection}</div>
          <p className="text-zinc-600 dark:text-zinc-400">{t.app.canaryNotice}</p>
          <div className="flex gap-4 text-[11px] text-zinc-600 underline dark:text-zinc-400">
            <a
              href="https://qozara.org/legal/quodo/privacy.html"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.settings.privacyPolicy}
            </a>
            <a
              href="https://qozara.org/legal/quodo/tos.html"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.settings.termsOfService}
            </a>
          </div>
          <VersionCheckControl
            version={getQuodoAppVersion()}
            labels={{
              versionLabel: t.settings.versionLabel,
              checkForUpdates: t.settings.checkForUpdates,
              checking: t.settings.checkingForUpdates,
              updateNow: t.settings.updateNow,
              updating: t.settings.updating,
              upToDate: t.settings.upToDate,
              updateAvailable: t.settings.updateAvailable,
              offline: t.settings.updateOffline,
              error: t.settings.updateError,
            }}
            classNames={{
              root: 'mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-2 dark:border-zinc-800',
              checkButton:
                'rounded-lg border border-zinc-300 px-3 py-1.5 font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800',
              updateButton:
                'rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-zinc-950 hover:bg-amber-400',
            }}
          />
        </section>
      </div>
    </div>
  );
};
