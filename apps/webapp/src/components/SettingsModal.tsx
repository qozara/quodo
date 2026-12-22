import React, { useState } from 'react';
import { Cloud, Cpu, Palette, Sparkles } from 'lucide-react';
import { useOptionalGoogleAuthSession } from '@qozara/google-auth/react';
import { AGENT_BRIDGE_LOCALES, AgentSetupWizard } from '@qozara/pwa-kit/agent-bridge';
import { AiIntelligenceSection, type AiProviderMode } from '@qozara/pwa-kit/ai';
import {
  AboutUpdatesSection,
  AppearanceLanguageSection,
  PWA_SHELL_LOCALES,
  SettingsSection,
  SettingsShell,
  UserIdentityCard,
} from '@qozara/pwa-kit/shell';
import { StorageConnectionSection } from '@qozara/pwa-kit/sync';
import { VersionCheckControl } from '@qozara/pwa-kit/update';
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
    isOnline,
    connectGoogleDrive,
    disconnectCloudStorage,
    syncNow,
    tasks,
  } = useQuodo();
  const googleAuth = useOptionalGoogleAuthSession();

  const [settingsError, setSettingsError] = useState<string | null>(null);
  const shellLabels = PWA_SHELL_LOCALES[locale];

  const runSafeAction = async (fn: () => Promise<unknown>) => {
    setSettingsError(null);
    try {
      await fn();
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : t.settings.actionErrorGeneric);
    }
  };

  const handleSaveByokKey = async (providerId: string, rawKey: string) => {
    const proxyUrl =
      (import.meta.env.VITE_AI_PROXY_URL as string | undefined) || 'https://ai.qozara.org';
    const encrypted = await AiKeyEncryptionService.encryptApiKey(
      rawKey,
      proxyUrl,
      () => googleAuth?.getValidAccessToken() ?? null
    );
    await updateUserSettings({
      aiProvider: 'byok',
      byokProvider: providerId,
      encryptedApiKey: encrypted,
    });
  };

  const handleClearByokKey = async () => {
    await updateUserSettings({
      encryptedApiKey: undefined,
    });
  };

  const isDriveConnected = userSettings.active_cloud_provider === 'google-drive-sheets';
  const isGoogleSignedIn = Boolean(googleAuth?.isAuthenticated && !googleAuth.isExpired);

  return (
    <SettingsShell
      variant="modal"
      isOpen={isSettingsOpen}
      onClose={() => setIsSettingsOpen(false)}
      title={t.settings.title}
      headerExtra={
        <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-700 dark:text-amber-400">
          {t.app.canaryBadge}
        </span>
      }
      labels={shellLabels.common}
      testId="settings-modal"
    >
      {settingsError && (
        <div role="alert" className="qzs-error-box" style={{ marginTop: 0 }}>
          {settingsError}
        </div>
      )}

      <UserIdentityCard
        name={googleAuth?.user?.name}
        email={googleAuth?.user?.email}
        avatarUrl={googleAuth?.user?.picture}
        isConnected={isDriveConnected}
        labels={shellLabels.identity}
      />

      <AppearanceLanguageSection
        collapsible
        defaultOpen={false}
        theme={userSettings.theme}
        onThemeChange={(theme) => void updateUserSettings({ theme })}
        locale={userSettings.locale}
        onLocaleChange={(nextLocale) => void updateUserSettings({ locale: nextLocale })}
        icon={<Palette className="h-4 w-4 text-amber-500 dark:text-amber-400" />}
        labels={{
          ...shellLabels.appearance,
          title: t.settings.appearanceSection,
          themeLabel: t.settings.themeLabel,
          themeDark: t.settings.themeDark,
          themeLight: t.settings.themeLight,
          themeSystem: t.settings.themeSystem,
          languageLabel: t.settings.languageLabel,
          languageEn: t.settings.langEn,
          languageEs: t.settings.langEs,
        }}
        testId="appearance-section"
      />

      <StorageConnectionSection
        collapsible
        defaultOpen={false}
        providers={[
          {
            id: 'google-drive-sheets',
            name: 'Google Drive & Sheets',
            description: t.sync.driveDesc,
            isConnected: isDriveConnected,
            requiresReconnect: isDriveConnected && syncState === 'auth_failed',
            accountEmail: isDriveConnected ? googleAuth?.user?.email : undefined,
          },
        ]}
        localItemSummary={`${tasks.length} tasks`}
        isOnline={isOnline}
        onConnectProvider={() => void runSafeAction(connectGoogleDrive)}
        onReconnectProvider={() => void runSafeAction(connectGoogleDrive)}
        onDisconnectProvider={() => void disconnectCloudStorage()}
        privacyUrl="https://qozara.org/legal/quodo/privacy.html"
        termsUrl="https://qozara.org/legal/quodo/tos.html"
        icon={<Cloud className="h-4 w-4 text-sky-500 dark:text-sky-400" />}
        labels={{
          ...shellLabels.storage,
          title: t.settings.storageSection,
          connectButton: t.sync.connectDriveBtn,
          disconnectButton: t.sync.disconnectDriveBtn,
        }}
        extraContent={
          isDriveConnected ? (
            <div className="qzs-actions">
              <button
                type="button"
                data-testid="btn-sync-now"
                disabled={!isOnline || syncState === 'syncing'}
                onClick={() => void syncNow()}
                className="qzs-btn qzs-btn-primary qzs-btn-sm"
              >
                {t.sync.syncNowBtn}
              </button>
            </div>
          ) : null
        }
        testId="storage-section"
      />

      <AiIntelligenceSection
        collapsible
        defaultOpen={false}
        provider={userSettings.aiProvider as AiProviderMode}
        onProviderChange={(aiProvider) =>
          void updateUserSettings({ aiProvider: aiProvider as QuodoAiProviderPreference })
        }
        availableProviders={['cloud', 'byok', 'local', 'disabled']}
        isOnline={isOnline}
        googleAccount={
          googleAuth
            ? {
                isSignedIn: isGoogleSignedIn,
                email: googleAuth.user?.email,
                name: googleAuth.user?.name,
                onSignIn: () => void runSafeAction(() => googleAuth.signInForIdentity()),
                onSignOut: () => googleAuth.signOut(),
              }
            : undefined
        }
        byokProviders={[
          { id: 'gemini', label: 'Google Gemini' },
          { id: 'openai', label: 'OpenAI' },
        ]}
        byokProvider={userSettings.byokProvider ?? 'gemini'}
        hasByokKey={Boolean(userSettings.encryptedApiKey)}
        onSaveByokKey={handleSaveByokKey}
        onClearByokKey={handleClearByokKey}
        icon={<Cpu className="h-4 w-4 text-purple-500 dark:text-purple-400" />}
        labels={{
          ...shellLabels.ai,
          title: t.ai.sectionTitle,
          description: t.ai.sectionDesc,
          providers: {
            ...shellLabels.ai.providers,
            cloud: t.ai.modeCloud,
            byok: t.ai.modeByok,
            local: t.ai.modeLocal,
            disabled: t.ai.modeDisabled,
          },
          googleCardTitle: t.ai.googleAccountLabel,
          googleCardDisconnected: t.ai.errorAuthRequired,
          googleSignIn: t.ai.signInGoogleBtn,
          googleSignOut: t.ai.signOutGoogleBtn,
          byokKeyPlaceholder: t.ai.byokKeyPlaceholder,
          byokSaveButton: t.ai.saveKeyBtn,
        }}
        testId="ai-section"
      />

      <SettingsSection
        collapsible
        defaultOpen={false}
        title={t.settings.agentBridgeSection}
        icon={<Sparkles className="h-4 w-4 text-amber-500 dark:text-amber-400" />}
        testId="agent-bridge-section"
      >
        <AgentSetupWizard
          labels={AGENT_BRIDGE_LOCALES[locale]}
          showDiagnostics={true}
          onSampleTriggered={() => setIsSettingsOpen(false)}
        />
      </SettingsSection>

      <AboutUpdatesSection
        collapsible
        defaultOpen={false}
        appName={`${t.app.name} (${t.app.canaryBadge})`}
        appId="quodo"
        version={getQuodoAppVersion()}
        labels={{
          ...shellLabels.about,
          title: t.settings.aboutSection,
          privacyLabel: t.settings.privacyPolicy,
          termsLabel: t.settings.termsOfService,
        }}
        extraContent={<p className="qzs-muted" style={{ margin: 0 }}>{t.app.canaryNotice}</p>}
        updateControl={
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
              root: 'flex flex-wrap items-center justify-between gap-2 pt-2',
              checkButton: 'qzs-btn qzs-btn-sm',
              updateButton: 'qzs-btn qzs-btn-primary qzs-btn-sm',
            }}
          />
        }
        testId="about-section"
      />
    </SettingsShell>
  );
};
