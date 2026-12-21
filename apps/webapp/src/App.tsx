import React, { useMemo, useState } from 'react';
import { GoogleOAuthProvider } from '@react-oauth/google';
import {
  GoogleAuthSessionProvider,
  StandaloneGoogleAuthSessionProvider,
  useOptionalGoogleAuthSession,
} from '@qozara/google-auth/react';
import {
  AGENT_BRIDGE_LOCALES,
  AgentBridgeProvider,
  AgentIngressBanner,
  AgentPasteButton,
} from '@qozara/pwa-kit/agent-bridge';
import {
  ConfirmDialogProvider,
  PWA_SHELL_LOCALES,
  PwaErrorBoundary,
} from '@qozara/pwa-kit/shell';
import { DatabaseRecoveryScreen, SyncStatusBadge } from '@qozara/pwa-kit/sync';
import { PwaUpdateBanner } from '@qozara/pwa-kit/update';
import { classifyAiError, QuodoTaskAiService } from '@quodo/ai-services';
import { formatLocalDate, parseQuickTaskInput, type TaskItem } from '@quodo/domain-core';
import {
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  FlaskConical,
  FolderPlus,
  Inbox,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import {
  buildQuodoAgentActions,
  QUODO_PROMPT_OPTIONS,
} from './agent/quodoAgentActions.js';
import { BatchTaskReviewModal } from './components/BatchTaskReviewModal.js';
import { CompleteTaskConfirmModal } from './components/CompleteTaskConfirmModal.js';
import { ProfileScreen } from './components/ProfileScreen.js';
import { SettingsModal } from './components/SettingsModal.js';
import {
  QuodoProvider,
  useQuodo,
  type ActiveNavigationKey,
  type QuodoProviderProps,
} from './context/QuodoContext.js';

const QuodoWorkspaceShell: React.FC = () => {
  const {
    dbInitError,
    resetLocalDatabase,
    isReady,
    isOnline,
    lastSyncedAt,
    tasks,
    lists,
    userSettings,
    locale,
    t,
    activeNav,
    setActiveNav,
    setIsProfileOpen,
    setIsSettingsOpen,
    syncState,
    connectGoogleDrive,
    syncNow,
    addTask,
    toggleTask,
    toggleSubtask,
    addSubtaskToTask,
    deleteTask,
    addCustomList,
    setPendingReview,
    setPendingComplete,
  } = useQuodo();
  const googleAuth = useOptionalGoogleAuthSession();

  const [quickInput, setQuickInput] = useState('');
  const [isAiParsing, setIsAiParsing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [newListName, setNewListName] = useState('');
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [subtaskDraft, setSubtaskDraft] = useState('');

  const todayIso = formatLocalDate();

  const activeListIdForQuickAdd = useMemo(() => {
    if (activeNav.startsWith('list:')) {
      return activeNav.slice(5);
    }
    return userSettings.defaultListId ?? 'list_inbox';
  }, [activeNav, userSettings.defaultListId]);

  const visibleTasks = useMemo((): TaskItem[] => {
    if (activeNav === 'completed') {
      return tasks.filter((item) => item.completed);
    }
    const open = tasks.filter((item) => !item.completed);
    if (activeNav === 'today') {
      return open.filter((item) => !item.dueDate || item.dueDate <= todayIso);
    }
    if (activeNav === 'upcoming') {
      return open
        .filter((item) => Boolean(item.dueDate && item.dueDate > todayIso))
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
    }
    if (activeNav === 'inbox') {
      return open.filter((item) => item.listId === 'list_inbox');
    }
    if (activeNav.startsWith('list:')) {
      const targetId = activeNav.slice(5);
      return open.filter((item) => item.listId === targetId);
    }
    return open;
  }, [activeNav, tasks, todayIso]);

  const agentActions = useMemo(
    () =>
      buildQuodoAgentActions({
        lists,
        tasks,
        defaultListId: activeListIdForQuickAdd,
        onOpenBatchReview: (drafts) => setPendingReview({ drafts, source: 'agent' }),
        onOpenCompleteConfirm: (query, matches) => setPendingComplete({ query, matches }),
      }),
    [activeListIdForQuickAdd, lists, setPendingComplete, setPendingReview, tasks]
  );

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickInput.trim();
    if (!trimmed) return;
    setAiError(null);
    const draft = parseQuickTaskInput(trimmed, {
      todayIso,
      lists,
      defaultListId: activeListIdForQuickAdd,
    });
    if (activeNav === 'today' && !draft.dueDate) {
      draft.dueDate = todayIso;
    }
    await addTask(draft);
    setQuickInput('');
  };

  const handleAiBreakdown = async () => {
    const trimmed = quickInput.trim();
    if (!trimmed) return;
    setIsAiParsing(true);
    setAiError(null);

    try {
      const proxyUrl =
        (import.meta.env.VITE_AI_PROXY_URL as string | undefined) || 'https://ai.qozara.org';
      const aiService = new QuodoTaskAiService({
        proxyUrl,
        provider: userSettings.aiProvider,
        encryptedApiKey: userSettings.encryptedApiKey,
        byokProvider: userSettings.byokProvider,
        enableLocalAi: userSettings.enableLocalAi,
        ollamaBaseUrl: userSettings.ollamaBaseUrl,
        ollamaModel: userSettings.ollamaModel,
        getAuthToken: () => googleAuth?.getValidAccessToken() ?? null,
        onAuthExpired: googleAuth
          ? async () => {
              const refreshed = await googleAuth.refreshSession();
              return refreshed.accessToken;
            }
          : undefined,
      });

      const res = await aiService.resolveTasks({
        prompt: trimmed,
        locale,
        todayIso,
        lists,
        defaultListId: activeListIdForQuickAdd,
      });

      setPendingReview({ drafts: res.drafts, source: 'ai' });
      setQuickInput('');
    } catch (err) {
      const classified = classifyAiError(err);
      if (classified.code === 'AUTHENTICATION_REQUIRED') {
        setAiError(t.ai.errorAuthRequired);
      } else if (classified.code === 'FORBIDDEN_NOT_REGISTERED') {
        setAiError(t.ai.errorNotRegistered);
      } else if (classified.code === 'RATE_LIMIT_EXCEEDED') {
        setAiError(t.ai.errorQuotaExceeded);
      } else {
        setAiError(t.ai.errorGeneric);
      }
    } finally {
      setIsAiParsing(false);
    }
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    const created = await addCustomList(newListName.trim());
    setNewListName('');
    if (created) {
      setActiveNav(`list:${created.id}`);
    }
  };

  const iosShortcutUrl =
    (import.meta.env.VITE_QUODO_IOS_SHORTCUT_URL as string | undefined)?.trim() || undefined;

  const navItems: Array<{ key: ActiveNavigationKey; label: string; icon: React.ReactNode }> = [
    { key: 'today', label: t.nav.today, icon: <Sun className="h-4 w-4 text-amber-400" /> },
    {
      key: 'upcoming',
      label: t.nav.upcoming,
      icon: <Calendar className="h-4 w-4 text-sky-400" />,
    },
    { key: 'inbox', label: t.nav.inbox, icon: <Inbox className="h-4 w-4 text-purple-400" /> },
    {
      key: 'completed',
      label: t.nav.completed,
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-400" />,
    },
  ];

  const syncLabel =
    syncState === 'synced'
      ? t.sync.synced
      : syncState === 'syncing'
        ? t.sync.syncing
        : syncState === 'auth_failed'
          ? t.sync.authFailed
          : syncState === 'error'
            ? t.sync.error
            : t.sync.localOnly;

  if (dbInitError) {
    return (
      <DatabaseRecoveryScreen
        errorMessage={dbInitError.message}
        onResetDatabase={resetLocalDatabase}
        labels={PWA_SHELL_LOCALES[locale].recovery}
      />
    );
  }

  return (
    <AgentBridgeProvider
      appId="quodo"
      appName="Quodo"
      isReady={isReady && lists.length > 0}
      iosShortcutUrl={iosShortcutUrl}
      actions={agentActions}
      promptOptions={QUODO_PROMPT_OPTIONS}
      enableDiagnostics={true}
      labels={AGENT_BRIDGE_LOCALES[locale]}
    >
      <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        {/* Canary Environment Top Bar */}
        <div
          data-testid="canary-banner"
          className="border-b border-amber-500/25 bg-amber-500/10 px-4 py-1.5 text-center text-[11px] font-medium text-amber-700 dark:text-amber-300"
        >
          <FlaskConical className="mr-1.5 inline h-3.5 w-3.5" />
          {t.app.canaryNotice}
        </div>

        {/* Incoming Shortcut Handoff & Ingress Error Banner */}
        <AgentIngressBanner />

        {/* Header */}
        <header className="sticky top-0 z-30 border-b border-zinc-200 bg-zinc-50/90 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/90">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 font-black text-zinc-950">
                ✓
              </div>
              <span className="text-lg font-extrabold tracking-tight">{t.app.name}</span>
              <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-500">
                {t.app.canaryBadge}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <AgentPasteButton
                classNames={{
                  button:
                    'inline-flex items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300',
                }}
              />

              <SyncStatusBadge
                testId="header-sync-pill"
                state={syncState}
                isOnline={isOnline}
                locale={locale}
                showLabel
                providerName="Google Drive"
                accountEmail={googleAuth?.user?.email}
                lastSyncedAt={lastSyncedAt}
                onForceSync={() => void syncNow()}
                onReconnect={() => void connectGoogleDrive()}
                onOpenStorageSettings={() => setIsSettingsOpen(true)}
                labels={{
                  ...PWA_SHELL_LOCALES[locale].sync,
                  states: {
                    ...PWA_SHELL_LOCALES[locale].sync.states,
                    local: syncLabel,
                    synced: t.sync.synced,
                    syncing: t.sync.syncing,
                    auth_failed: t.sync.authFailed,
                    error: t.sync.error,
                  },
                }}
              />

              <button
                type="button"
                data-testid="btn-open-profile"
                onClick={() => setIsProfileOpen(true)}
                aria-label={t.nav.profile}
                className="rounded-xl border border-zinc-300 p-2 hover:bg-zinc-200/60 dark:border-zinc-800 dark:hover:bg-zinc-900"
              >
                <User className="h-4 w-4" />
              </button>

              <button
                type="button"
                data-testid="btn-open-settings"
                onClick={() => setIsSettingsOpen(true)}
                aria-label={t.nav.settings}
                className="rounded-xl border border-zinc-300 p-2 hover:bg-zinc-200/60 dark:border-zinc-800 dark:hover:bg-zinc-900"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 px-4 py-6 pb-24 md:grid-cols-[230px_1fr]">
          {/* Sidebar Navigation */}
          <aside className="space-y-5">
            <nav aria-label="Smart views" className="grid grid-cols-2 gap-1.5 md:grid-cols-1">
              {navItems.map((item) => {
                const active = activeNav === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    data-testid={`nav-${item.key}`}
                    onClick={() => setActiveNav(item.key)}
                    className={
                      active
                        ? 'flex items-center gap-2.5 rounded-xl bg-amber-500/15 px-3 py-2 text-left text-xs font-bold text-amber-500'
                        : 'flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium opacity-80 hover:bg-zinc-200/60 dark:hover:bg-zinc-900'
                    }
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                {t.nav.listsHeader}
              </div>
              <div className="flex flex-wrap gap-1.5 md:flex-col">
                {lists.map((list) => {
                  const navKey: ActiveNavigationKey = `list:${list.id}`;
                  const active = activeNav === navKey;
                  return (
                    <button
                      key={list.id}
                      type="button"
                      data-testid={`nav-list-${list.id}`}
                      onClick={() => setActiveNav(navKey)}
                      className={
                        active
                          ? 'flex items-center gap-2 rounded-xl bg-zinc-200 px-3 py-1.5 text-xs font-bold dark:bg-zinc-800'
                          : 'flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs opacity-80 hover:bg-zinc-200/50 dark:hover:bg-zinc-900'
                      }
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: list.color }}
                      />
                      <span>{list.name}</span>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={(e) => void handleCreateList(e)} className="flex gap-1.5 pt-1">
                <input
                  type="text"
                  data-testid="input-new-list"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder={t.nav.newListPlaceholder}
                  className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-zinc-800"
                />
                <button
                  type="submit"
                  data-testid="btn-add-list"
                  aria-label={t.nav.addListBtn}
                  className="rounded-lg border border-zinc-300 p-1.5 hover:bg-zinc-200 dark:border-zinc-800 dark:hover:bg-zinc-800"
                >
                  <FolderPlus className="h-4 w-4" />
                </button>
              </form>
            </div>
          </aside>

          {/* Task Stream */}
          <main className="space-y-4">
            {/* Smart Quick-Add & In-App AI Breakdown */}
            <form
              onSubmit={(e) => void handleQuickAddSubmit(e)}
              className="space-y-2 rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/70"
            >
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  data-testid="quick-add-input"
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                  placeholder={t.quickAdd.placeholder}
                  className="min-w-[200px] flex-1 rounded-xl border border-zinc-300 bg-transparent px-3 py-2 text-sm focus:border-amber-500 focus:outline-hidden dark:border-zinc-700"
                />
                <button
                  type="submit"
                  data-testid="quick-add-submit-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-zinc-950 transition hover:bg-amber-400"
                >
                  <Plus className="h-4 w-4" />
                  {t.quickAdd.addBtn}
                </button>
                <button
                  type="button"
                  data-testid="quick-add-ai-btn"
                  disabled={isAiParsing || !quickInput.trim()}
                  onClick={() => void handleAiBreakdown()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-500 transition hover:bg-amber-500/20 disabled:opacity-40"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {isAiParsing ? t.quickAdd.aiParsing : t.quickAdd.aiBreakdownBtn}
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>{t.quickAdd.hintTokens}</span>
              </div>
              {aiError && (
                <div
                  role="alert"
                  data-testid="ai-error-banner"
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400"
                >
                  {aiError}
                </div>
              )}
            </form>

            {/* Task List */}
            {visibleTasks.length === 0 ? (
              <div
                data-testid="empty-tasks-state"
                className="rounded-2xl border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-400 dark:border-zinc-800"
              >
                {activeNav === 'today'
                  ? t.tasks.emptyToday
                  : activeNav === 'upcoming'
                    ? t.tasks.emptyUpcoming
                    : activeNav === 'completed'
                      ? t.tasks.emptyCompleted
                      : t.tasks.emptyList}
              </div>
            ) : (
              <ul data-testid="tasks-list" className="space-y-2">
                {visibleTasks.map((task) => {
                  const listObj = lists.find((l) => l.id === task.listId);
                  const isOverdue = Boolean(
                    !task.completed && task.dueDate && task.dueDate < todayIso
                  );
                  const isDueToday = task.dueDate === todayIso;
                  const doneSubs = task.subtasks.filter((s) => s.completed).length;
                  const isExpanded = expandedTaskId === task.id;

                  return (
                    <li
                      key={task.id}
                      data-testid={`task-item-${task.id}`}
                      className="rounded-2xl border border-zinc-200 bg-white p-3.5 transition dark:border-zinc-800 dark:bg-zinc-900/60"
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          data-testid={`toggle-task-${task.id}`}
                          aria-label={t.tasks.toggleTaskAria}
                          onClick={() => void toggleTask(task.id)}
                          className="mt-0.5 text-zinc-400 hover:text-amber-500"
                        >
                          {task.completed ? (
                            <Check className="h-5 w-5 rounded-full bg-emerald-500 p-0.5 text-zinc-950" />
                          ) : (
                            <Circle className="h-5 w-5" />
                          )}
                        </button>

                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          className="min-w-0 flex-1 cursor-pointer text-left"
                          onClick={() => {
                            setSubtaskDraft('');
                            setExpandedTaskId((prev) => (prev === task.id ? null : task.id));
                          }}
                        >
                          <div
                            className={`text-sm font-semibold ${
                              task.completed ? 'line-through opacity-50' : ''
                            }`}
                          >
                            {task.title}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                            {listObj && (
                              <span className="inline-flex items-center gap-1 text-zinc-400">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: listObj.color }}
                                />
                                {listObj.name}
                              </span>
                            )}

                            <span
                              className={`rounded px-1.5 py-0.5 font-semibold ${
                                task.priority === 'high'
                                  ? 'bg-rose-500/15 text-rose-400'
                                  : task.priority === 'low'
                                    ? 'bg-zinc-500/15 text-zinc-400'
                                    : 'bg-sky-500/15 text-sky-400'
                              }`}
                            >
                              {task.priority === 'high'
                                ? t.tasks.priorityHigh
                                : task.priority === 'low'
                                  ? t.tasks.priorityLow
                                  : t.tasks.priorityMedium}
                            </span>

                            {task.dueDate && (
                              <span
                                className={`rounded px-1.5 py-0.5 font-medium ${
                                  isOverdue
                                    ? 'bg-rose-500/20 text-rose-400'
                                    : isDueToday
                                      ? 'bg-amber-500/20 text-amber-400'
                                      : 'bg-zinc-800 text-zinc-300'
                                }`}
                              >
                                {isOverdue
                                  ? `${t.tasks.overdueBadge} · ${task.dueDate}`
                                  : isDueToday
                                    ? t.tasks.dueTodayBadge
                                    : task.dueDate}
                              </span>
                            )}

                            {task.subtasks.length > 0 && (
                              <span className="text-zinc-400">
                                {t.tasks.subtasksCount
                                  .replace('{{done}}', String(doneSubs))
                                  .replace('{{total}}', String(task.subtasks.length))}
                              </span>
                            )}
                          </div>
                        </button>

                        <button
                          type="button"
                          data-testid={`delete-task-${task.id}`}
                          aria-label={t.tasks.deleteTaskAria}
                          onClick={() => void deleteTask(task.id)}
                          className="rounded-lg p-1 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="mt-3 space-y-2 border-t border-zinc-200 pt-2.5 pl-8 dark:border-zinc-800">
                          {task.subtasks.map((sub) => (
                            <label
                              key={sub.id}
                              className="flex cursor-pointer items-center gap-2 text-xs"
                            >
                              <input
                                type="checkbox"
                                checked={sub.completed}
                                onChange={() => void toggleSubtask(task.id, sub.id)}
                              />
                              <span className={sub.completed ? 'line-through opacity-50' : ''}>
                                {sub.title}
                              </span>
                            </label>
                          ))}

                          <div className="flex gap-1.5 pt-1">
                            <input
                              type="text"
                              value={subtaskDraft}
                              onChange={(e) => setSubtaskDraft(e.target.value)}
                              placeholder={t.tasks.addSubtaskPlaceholder}
                              className="flex-1 rounded-lg border border-zinc-300 bg-transparent px-2 py-1 text-xs dark:border-zinc-700"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (subtaskDraft.trim()) {
                                  void addSubtaskToTask(task.id, subtaskDraft);
                                  setSubtaskDraft('');
                                }
                              }}
                              className="rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-semibold dark:border-zinc-700"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </main>
        </div>

        {/* Modals & Update Banner */}
        <BatchTaskReviewModal />
        <CompleteTaskConfirmModal />
        <ProfileScreen />
        <SettingsModal />
        <PwaUpdateBanner
          showAvailableVersion
          labels={{
            title: t.pwaBanner.title,
            description: t.pwaBanner.description,
            reload: t.pwaBanner.reload,
            dismiss: t.pwaBanner.dismiss,
          }}
          classNames={{
            root: 'fixed bottom-4 inset-x-4 mx-auto max-w-md z-40 rounded-2xl border border-amber-500/40 bg-white p-4 text-zinc-900 shadow-2xl flex items-center justify-between gap-3 dark:bg-zinc-900 dark:text-zinc-100',
            reloadButton:
              'rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400',
            dismissButton:
              'rounded-xl px-2 py-1.5 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100',
          }}
        />
      </div>
    </AgentBridgeProvider>
  );
};

export interface QuodoAppProps extends Omit<QuodoProviderProps, 'children'> {
  googleClientId?: string;
}

export const App: React.FC<QuodoAppProps> = ({
  googleClientId,
  dbOverride,
  syncProviderOverride,
}) => {
  const resolvedClientId =
    googleClientId ??
    ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '');

  const inner = (
    <PwaErrorBoundary>
      <ConfirmDialogProvider>
        <QuodoProvider dbOverride={dbOverride} syncProviderOverride={syncProviderOverride}>
          <QuodoWorkspaceShell />
        </QuodoProvider>
      </ConfirmDialogProvider>
    </PwaErrorBoundary>
  );

  if (resolvedClientId) {
    return (
      <GoogleOAuthProvider clientId={resolvedClientId}>
        <GoogleAuthSessionProvider>{inner}</GoogleAuthSessionProvider>
      </GoogleOAuthProvider>
    );
  }

  return <StandaloneGoogleAuthSessionProvider>{inner}</StandaloneGoogleAuthSessionProvider>;
};

export default App;
