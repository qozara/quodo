import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { GOOGLE_DRIVE_BYOS_SCOPES } from '@qozara/google-auth';
import { useOptionalGoogleAuthSession } from '@qozara/google-auth/react';
import { useThemePreference } from '@qozara/pwa-kit/shell';
import { useOnlineHeartbeat, useSyncOrchestrator } from '@qozara/pwa-kit/sync';
import {
  QuodoGoogleCloudSyncProvider,
  type CloudSyncProvider,
} from '@quodo/cloud-providers';
import {
  createDefaultUserSettings,
  formatLocalDate,
  type QuodoUserSettings,
  type SubtaskItem,
  type TaskDraft,
  type TaskItem,
  type TaskList,
  type TaskPriority,
} from '@quodo/domain-core';
import {
  dictionaries,
  resolveSupportedLocale,
  type QuodoDictionary,
  type SupportedLocale,
} from '@quodo/i18n-locales';
import {
  createQuodoDatabase,
  getSharedQuodoDatabase,
  type QuodoDatabase,
} from '../db/rxdb.js';
import { syncQuodoDatabaseWithRemote } from '../db/replication.js';

export type ActiveNavigationKey =
  | 'today'
  | 'upcoming'
  | 'inbox'
  | 'completed'
  | `list:${string}`;

export type UxSyncState = 'local' | 'syncing' | 'synced' | 'auth_failed' | 'error';

export interface PendingBatchReviewState {
  drafts: TaskDraft[];
  source: 'agent' | 'ai';
}

export interface PendingCompleteState {
  query: string;
  matches: TaskItem[];
}

export interface QuodoContextValue {
  db: QuodoDatabase | null;
  dbInitError: Error | null;
  resetLocalDatabase: () => Promise<void>;
  isReady: boolean;
  isOnline: boolean;
  lastSyncedAt: number | null;
  tasks: TaskItem[];
  lists: TaskList[];
  userSettings: QuodoUserSettings;
  locale: SupportedLocale;
  t: QuodoDictionary;
  activeNav: ActiveNavigationKey;
  setActiveNav: (nav: ActiveNavigationKey) => void;
  isProfileOpen: boolean;
  setIsProfileOpen: (open: boolean) => void;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;
  syncState: UxSyncState;
  connectGoogleDrive: () => Promise<void>;
  disconnectCloudStorage: () => Promise<void>;
  syncNow: () => Promise<void>;
  updateUserSettings: (patch: Partial<QuodoUserSettings>) => Promise<void>;
  addTask: (draft: TaskDraft) => Promise<TaskItem | null>;
  addBatchTasks: (drafts: TaskDraft[]) => Promise<void>;
  toggleTask: (taskId: string) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  addSubtaskToTask: (taskId: string, title: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  addCustomList: (name: string, color?: string) => Promise<TaskList | null>;
  pendingReview: PendingBatchReviewState | null;
  setPendingReview: (state: PendingBatchReviewState | null) => void;
  pendingComplete: PendingCompleteState | null;
  setPendingComplete: (state: PendingCompleteState | null) => void;
}

const QuodoContext = createContext<QuodoContextValue | null>(null);

export interface QuodoProviderProps {
  dbOverride?: QuodoDatabase;
  syncProviderOverride?: CloudSyncProvider;
  children: React.ReactNode;
}

export function QuodoProvider({
  dbOverride,
  syncProviderOverride,
  children,
}: QuodoProviderProps) {
  const googleAuth = useOptionalGoogleAuthSession();
  const [db, setDb] = useState<QuodoDatabase | null>(dbOverride ?? null);
  const [dbInitError, setDbInitError] = useState<Error | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [lists, setLists] = useState<TaskList[]>([]);
  const [userSettings, setUserSettings] = useState<QuodoUserSettings>(() =>
    createDefaultUserSettings()
  );

  const [activeNav, setActiveNav] = useState<ActiveNavigationKey>('today');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [syncState, setSyncState] = useState<UxSyncState>('local');
  const [hasActiveSyncProvider, setHasActiveSyncProvider] = useState(
    Boolean(syncProviderOverride?.isInitialized())
  );
  const [pendingReview, setPendingReview] = useState<PendingBatchReviewState | null>(null);
  const [pendingComplete, setPendingComplete] = useState<PendingCompleteState | null>(null);

  const syncProviderRef = useRef<CloudSyncProvider | null>(syncProviderOverride ?? null);
  const isTestEnv =
    typeof process !== 'undefined' &&
    (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test');

  const { isOnline } = useOnlineHeartbeat({
    intervalMs: isTestEnv ? 0 : 30_000,
    enabled: !isTestEnv,
  });

  // Apply light/dark/system theme via shared @qozara/pwa-kit/shell hook
  useThemePreference({
    value: userSettings.theme,
    lightThemeColor: '#fafafa',
    darkThemeColor: '#09090b',
  });

  // Initialize RxDB & reactive subscriptions
  useEffect(() => {
    let cancelled = false;
    const subs: Array<{ unsubscribe: () => void }> = [];

    const boot = async () => {
      try {
        const instance = dbOverride ?? (await getSharedQuodoDatabase());
        if (cancelled) return;
        setDbInitError(null);
        setDb(instance);

        const seen = new Set<'lists' | 'tasks' | 'settings'>();
        const markHydrated = (part: 'lists' | 'tasks' | 'settings') => {
          seen.add(part);
          if (!cancelled && seen.size === 3) {
            setIsHydrated(true);
          }
        };

        subs.push(
          instance.collections.lists.find().$.subscribe((docs) => {
            const items = docs
              .map((d) => d.toJSON() as TaskList)
              .filter((l) => !l._deleted)
              .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt);
            setLists(items);
            markHydrated('lists');
          })
        );

        subs.push(
          instance.collections.tasks.find().$.subscribe((docs) => {
            const items = docs
              .map((d) => d.toJSON() as TaskItem)
              .filter((t) => !t._deleted)
              .sort((a, b) => b.createdAt - a.createdAt);
            setTasks(items);
            markHydrated('tasks');
          })
        );

        subs.push(
          instance.collections.user_settings.findOne('default').$.subscribe((doc) => {
            if (doc) {
              setUserSettings(doc.toJSON() as QuodoUserSettings);
            }
            markHydrated('settings');
          })
        );
      } catch (err) {
        if (!cancelled) {
          setDbInitError(err instanceof Error ? err : new Error('Failed to open local database'));
        }
      }
    };

    void boot();
    return () => {
      cancelled = true;
      subs.forEach((s) => s.unsubscribe());
    };
  }, [dbOverride]);

  const resetLocalDatabase = useCallback(async () => {
    try {
      if (db) {
        await db.remove();
      } else if (typeof indexedDB !== 'undefined') {
        await new Promise<void>((resolve) => {
          const req = indexedDB.deleteDatabase('quodo_canary_v1');
          req.onsuccess = () => resolve();
          req.onerror = () => resolve();
          req.onblocked = () => resolve();
        });
      }
    } finally {
      if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
        window.location.reload();
      }
    }
  }, [db]);

  const runSyncPass = useCallback(async () => {
    if (!db || !syncProviderRef.current || !syncProviderRef.current.isInitialized()) {
      return;
    }
    setSyncState('syncing');
    try {
      await syncQuodoDatabaseWithRemote(db, syncProviderRef.current);
      setSyncState('synced');
    } catch {
      const providerStatus = syncProviderRef.current.getStatus();
      setSyncState(providerStatus === 'auth_failed' ? 'auth_failed' : 'error');
    }
  }, [db]);

  const { lastSyncedAt, triggerSync } = useSyncOrchestrator({
    lockName: 'quodo_sync_lock',
    syncFn: runSyncPass,
    enabled: hasActiveSyncProvider && !isTestEnv,
    isOnline,
    pollIntervalMs: isTestEnv ? 0 : 60_000,
    canRun: () => Boolean(db && syncProviderRef.current?.isInitialized()),
  });

  const executeSync = useCallback(async () => {
    await triggerSync();
  }, [triggerSync]);

  // Auto-restore Google Drive provider if active_cloud_provider is configured
  useEffect(() => {
    if (!db) return;
    if (syncProviderOverride) {
      syncProviderRef.current = syncProviderOverride;
      const initialized = syncProviderOverride.isInitialized();
      setHasActiveSyncProvider(initialized);
      if (initialized) {
        void executeSync();
      }
      return;
    }

    if (userSettings.active_cloud_provider !== 'google-drive-sheets') {
      syncProviderRef.current = null;
      setHasActiveSyncProvider(false);
      setSyncState('local');
      return;
    }

    const validDriveToken = googleAuth?.getValidAccessToken(GOOGLE_DRIVE_BYOS_SCOPES) ?? null;
    if (!validDriveToken) {
      syncProviderRef.current = null;
      setHasActiveSyncProvider(false);
      setSyncState('auth_failed');
      return;
    }

    if (syncProviderRef.current?.isInitialized()) {
      setHasActiveSyncProvider(true);
      return;
    }

    let cancelled = false;
    const provider = new QuodoGoogleCloudSyncProvider({
      getAccessToken: () => googleAuth?.getValidAccessToken(GOOGLE_DRIVE_BYOS_SCOPES) ?? null,
      onTokenRefresh: async () => {
        if (!googleAuth) throw new Error('Google auth unavailable');
        const refreshed = await googleAuth.refreshSession(GOOGLE_DRIVE_BYOS_SCOPES);
        return refreshed.accessToken;
      },
    });

    const session = googleAuth?.session;
    void provider
      .initialize({
        accessToken: validDriveToken,
        expiresAt: session?.expiresAt,
        userEmail: session?.user?.email,
        userName: session?.user?.name,
        userPicture: session?.user?.picture,
      })
      .then(() => {
        if (cancelled) return;
        syncProviderRef.current = provider;
        setHasActiveSyncProvider(true);
        return executeSync();
      })
      .catch(() => {
        if (!cancelled) {
          syncProviderRef.current = null;
          setHasActiveSyncProvider(false);
          setSyncState('auth_failed');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    db,
    executeSync,
    googleAuth,
    syncProviderOverride,
    userSettings.active_cloud_provider,
  ]);

  const updateUserSettings = useCallback(
    async (patch: Partial<QuodoUserSettings>) => {
      if (!db) return;
      const existing = await db.collections.user_settings.findOne('default').exec();
      const base = existing ? (existing.toJSON() as QuodoUserSettings) : createDefaultUserSettings();
      await db.collections.user_settings.upsert({
        ...base,
        ...patch,
        id: 'default',
        updatedAt: Date.now(),
      });
      void executeSync();
    },
    [db, executeSync]
  );

  const connectGoogleDrive = useCallback(async () => {
    if (!googleAuth) return;
    const session = await googleAuth.signInForDrive();
    const provider = new QuodoGoogleCloudSyncProvider({
      getAccessToken: () => googleAuth.getValidAccessToken(GOOGLE_DRIVE_BYOS_SCOPES),
      onTokenRefresh: async () => {
        const refreshed = await googleAuth.refreshSession(GOOGLE_DRIVE_BYOS_SCOPES);
        return refreshed.accessToken;
      },
    });
    await provider.initialize({
      accessToken: session.accessToken,
      expiresAt: session.expiresAt,
      userEmail: session.user?.email,
      userName: session.user?.name,
      userPicture: session.user?.picture,
    });
    syncProviderRef.current = provider;
    setHasActiveSyncProvider(true);
    await updateUserSettings({ active_cloud_provider: 'google-drive-sheets' });
  }, [googleAuth, updateUserSettings]);

  // Decoupled disconnect: stops Drive replication while keeping Qozara Cloud AI signed in!
  const disconnectCloudStorage = useCallback(async () => {
    syncProviderRef.current = null;
    setHasActiveSyncProvider(false);
    setSyncState('local');
    if (!db) return;
    const existing = await db.collections.user_settings.findOne('default').exec();
    const base = existing ? (existing.toJSON() as QuodoUserSettings) : createDefaultUserSettings();
    const next = { ...base, updatedAt: Date.now() };
    delete next.active_cloud_provider;
    await db.collections.user_settings.upsert(next);
  }, [db]);

  const addTask = useCallback(
    async (draft: TaskDraft): Promise<TaskItem | null> => {
      if (!db || !draft.title.trim()) return null;
      const now = Date.now();
      const item: TaskItem = {
        id: `task_${now}_${Math.random().toString(36).slice(2, 8)}`,
        listId: draft.listId || userSettings.defaultListId || 'list_inbox',
        title: draft.title.trim(),
        notes: draft.notes?.trim() ?? '',
        priority: (draft.priority ?? 'medium') as TaskPriority,
        ...(draft.dueDate ? { dueDate: draft.dueDate } : {}),
        subtasks: draft.subtasks ?? [],
        completed: false,
        createdAt: now,
        updatedAt: now,
      };
      await db.collections.tasks.insert(item);
      void executeSync();
      return item;
    },
    [db, executeSync, userSettings.defaultListId]
  );

  const addBatchTasks = useCallback(
    async (drafts: TaskDraft[]) => {
      if (!db || drafts.length === 0) return;
      const baseNow = Date.now();
      const docs: TaskItem[] = drafts
        .filter((d) => Boolean(d.title.trim()))
        .map((d, idx) => ({
          id: `task_${baseNow + idx}_${Math.random().toString(36).slice(2, 8)}`,
          listId: d.listId || userSettings.defaultListId || 'list_inbox',
          title: d.title.trim(),
          notes: d.notes?.trim() ?? '',
          priority: d.priority ?? 'medium',
          ...(d.dueDate ? { dueDate: d.dueDate } : {}),
          subtasks: d.subtasks ?? [],
          completed: false,
          createdAt: baseNow + idx,
          updatedAt: baseNow + idx,
        }));
      if (docs.length > 0) {
        await db.collections.tasks.bulkInsert(docs);
        void executeSync();
      }
    },
    [db, executeSync, userSettings.defaultListId]
  );

  const toggleTask = useCallback(
    async (taskId: string) => {
      if (!db) return;
      const doc = await db.collections.tasks.findOne(taskId).exec();
      if (!doc) return;
      const current = doc.toJSON() as TaskItem;
      const nextCompleted = !current.completed;
      const now = Date.now();
      const updated: TaskItem = {
        ...current,
        completed: nextCompleted,
        updatedAt: now,
      };
      if (nextCompleted) {
        updated.completedAt = now;
      } else {
        delete updated.completedAt;
      }
      await db.collections.tasks.upsert(updated);
      void executeSync();
    },
    [db, executeSync]
  );

  const toggleSubtask = useCallback(
    async (taskId: string, subtaskId: string) => {
      if (!db) return;
      const doc = await db.collections.tasks.findOne(taskId).exec();
      if (!doc) return;
      const current = doc.toJSON() as TaskItem;
      const subtasks: SubtaskItem[] = current.subtasks.map((s) =>
        s.id === subtaskId ? { ...s, completed: !s.completed } : s
      );
      await db.collections.tasks.upsert({
        ...current,
        subtasks,
        updatedAt: Date.now(),
      });
      void executeSync();
    },
    [db, executeSync]
  );

  const addSubtaskToTask = useCallback(
    async (taskId: string, title: string) => {
      if (!db || !title.trim()) return;
      const doc = await db.collections.tasks.findOne(taskId).exec();
      if (!doc) return;
      const current = doc.toJSON() as TaskItem;
      const nextSub: SubtaskItem = {
        id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        completed: false,
      };
      await db.collections.tasks.upsert({
        ...current,
        subtasks: [...current.subtasks, nextSub],
        updatedAt: Date.now(),
      });
      void executeSync();
    },
    [db, executeSync]
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      if (!db) return;
      const doc = await db.collections.tasks.findOne(taskId).exec();
      if (!doc) return;
      const current = doc.toJSON() as TaskItem;
      const bumpedTime = Math.max(Date.now(), (current.updatedAt || 0) + 1);
      await db.collections.tasks.upsert({
        ...current,
        updatedAt: bumpedTime,
      });
      const freshDoc = await db.collections.tasks.findOne(taskId).exec();
      await freshDoc?.remove();
      void executeSync();
    },
    [db, executeSync]
  );

  const addCustomList = useCallback(
    async (name: string, color = '#06b6d4'): Promise<TaskList | null> => {
      if (!db || !name.trim()) return null;
      const now = Date.now();
      const newList: TaskList = {
        id: `list_${now}_${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim(),
        color,
        icon: 'folder',
        sortOrder: lists.length,
        isDefault: false,
        createdAt: now,
        updatedAt: now,
      };
      await db.collections.lists.insert(newList);
      void executeSync();
      return newList;
    },
    [db, executeSync, lists.length]
  );

  const locale = useMemo(
    () => resolveSupportedLocale(userSettings.locale),
    [userSettings.locale]
  );
  const t = dictionaries[locale];

  const value = useMemo<QuodoContextValue>(
    () => ({
      db,
      dbInitError,
      resetLocalDatabase,
      isReady: db !== null && isHydrated,
      isOnline,
      lastSyncedAt,
      tasks,
      lists,
      userSettings,
      locale,
      t,
      activeNav,
      setActiveNav,
      isProfileOpen,
      setIsProfileOpen,
      isSettingsOpen,
      setIsSettingsOpen,
      syncState,
      connectGoogleDrive,
      disconnectCloudStorage,
      syncNow: executeSync,
      updateUserSettings,
      addTask,
      addBatchTasks,
      toggleTask,
      toggleSubtask,
      addSubtaskToTask,
      deleteTask,
      addCustomList,
      pendingReview,
      setPendingReview,
      pendingComplete,
      setPendingComplete,
    }),
    [
      activeNav,
      addBatchTasks,
      addCustomList,
      addSubtaskToTask,
      addTask,
      connectGoogleDrive,
      db,
      dbInitError,
      deleteTask,
      disconnectCloudStorage,
      executeSync,
      isHydrated,
      isOnline,
      isProfileOpen,
      isSettingsOpen,
      lastSyncedAt,
      lists,
      locale,
      pendingComplete,
      pendingReview,
      resetLocalDatabase,
      syncState,
      t,
      tasks,
      toggleSubtask,
      toggleTask,
      updateUserSettings,
      userSettings,
    ]
  );

  return <QuodoContext.Provider value={value}>{children}</QuodoContext.Provider>;
}

export function useQuodo(): QuodoContextValue {
  const ctx = useContext(QuodoContext);
  if (!ctx) {
    throw new Error('useQuodo must be used within <QuodoProvider />');
  }
  return ctx;
}

export { createQuodoDatabase, formatLocalDate };
