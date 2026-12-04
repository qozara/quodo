export type TaskPriority = 'low' | 'medium' | 'high';

export type SmartViewId = 'today' | 'upcoming' | 'inbox' | 'completed';

export interface SubtaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
  icon: string;
  sortOrder: number;
  isDefault: boolean;
  createdAt: number;
  updatedAt: number;
  _deleted?: boolean;
}

export interface TaskItem {
  id: string;
  listId: string;
  title: string;
  notes: string;
  priority: TaskPriority;
  dueDate?: string;
  subtasks: SubtaskItem[];
  completed: boolean;
  completedAt?: number;
  createdAt: number;
  updatedAt: number;
  _deleted?: boolean;
}

export type QuodoAiProviderPreference = 'cloud' | 'byok' | 'local' | 'disabled';

export interface QuodoUserSettings {
  id: string;
  locale: 'en' | 'es' | 'system';
  theme: 'light' | 'dark' | 'system';
  active_cloud_provider?: string;
  aiProvider: QuodoAiProviderPreference;
  byokProvider?: string;
  encryptedApiKey?: string;
  enableLocalAi?: boolean;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  defaultListId?: string;
  updatedAt: number;
  _deleted?: boolean;
}

export interface TaskDraft {
  title: string;
  notes: string;
  priority: TaskPriority;
  dueDate?: string;
  listId: string;
  listName?: string;
  subtasks: SubtaskItem[];
}

export function createSeedTaskLists(now = Date.now()): TaskList[] {
  return [
    {
      id: 'list_inbox',
      name: 'Inbox',
      color: '#f59e0b',
      icon: 'inbox',
      sortOrder: 0,
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'list_work',
      name: 'Work',
      color: '#3b82f6',
      icon: 'briefcase',
      sortOrder: 1,
      isDefault: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'list_personal',
      name: 'Personal',
      color: '#8b5cf6',
      icon: 'user',
      sortOrder: 2,
      isDefault: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'list_groceries',
      name: 'Groceries',
      color: '#10b981',
      icon: 'shopping-cart',
      sortOrder: 3,
      isDefault: false,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createDefaultUserSettings(now = Date.now()): QuodoUserSettings {
  return {
    id: 'default',
    locale: 'system',
    theme: 'dark',
    aiProvider: 'cloud',
    defaultListId: 'list_inbox',
    updatedAt: now,
  };
}
