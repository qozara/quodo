import {
  AiError,
  AiKeyEncryptionService,
  classifyAiError,
  createCompositeAiResolver,
  createGenAiToolResolver,
  isGenAiEnabled,
  LruMemoryCache,
  normalizeProviderPreference,
  validateAndPrepareAiSettings,
  type AiFactoryConfig,
  type AuthTokenGetter,
  type AuthTokenRefresher,
  type GenAiProviderPreference,
  type LegacyAiProviderPreference,
} from '@qozara/ai-client';
import {
  formatLocalDate,
  isValidIsoDate,
  matchListByName,
  parseQuickTaskInput,
  type TaskDraft,
  type TaskList,
  type TaskPriority,
} from '@quodo/domain-core';

export {
  AiError,
  AiKeyEncryptionService,
  classifyAiError,
  isGenAiEnabled,
  normalizeProviderPreference,
  validateAndPrepareAiSettings,
  type AuthTokenGetter,
  type AuthTokenRefresher,
  type GenAiProviderPreference,
};

export interface DecomposeTasksInput {
  prompt: string;
  locale: 'en' | 'es';
  todayIso?: string;
  lists: readonly TaskList[];
  defaultListId: string;
}

export interface RawExtractedTasksPayload {
  items: Array<{
    title: string;
    notes?: string;
    priority?: TaskPriority;
    dueDate?: string;
    listName?: string;
    subtasks?: string[];
  }>;
}

export interface QuodoTaskAiServiceConfig {
  proxyUrl: string;
  provider?: GenAiProviderPreference | LegacyAiProviderPreference;
  encryptedApiKey?: string;
  byokProvider?: string;
  enableLocalAi?: boolean;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  getAuthToken?: AuthTokenGetter;
  onAuthExpired?: AuthTokenRefresher;
}

const taskBreakdownCache = new LruMemoryCache<string, RawExtractedTasksPayload>(40);

export function mapRawItemsToTaskDrafts(
  raw: RawExtractedTasksPayload,
  lists: readonly TaskList[],
  defaultListId: string
): TaskDraft[] {
  return (raw.items || [])
    .filter((item) => Boolean(item && typeof item.title === 'string' && item.title.trim()))
    .map((item, idx) => {
      const matchedList = matchListByName(item.listName, lists, defaultListId);
      const priority: TaskPriority =
        item.priority === 'low' || item.priority === 'high' ? item.priority : 'medium';
      const subtasks = Array.isArray(item.subtasks)
        ? item.subtasks
            .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
            .map((s, sIdx) => ({
              id: `sub-${Date.now()}-${idx}-${sIdx}`,
              title: s.trim(),
              completed: false,
            }))
        : [];

      return {
        title: item.title.trim(),
        notes: typeof item.notes === 'string' ? item.notes.trim() : '',
        priority,
        ...(isValidIsoDate(item.dueDate) ? { dueDate: item.dueDate } : {}),
        listId: matchedList?.id ?? defaultListId,
        listName: matchedList?.name,
        subtasks,
      };
    });
}

export class QuodoTaskAiService {
  private readonly config: QuodoTaskAiServiceConfig;

  constructor(config: QuodoTaskAiServiceConfig) {
    this.config = config;
  }

  async resolveTasks(
    input: DecomposeTasksInput
  ): Promise<{ drafts: TaskDraft[]; source: 'genai' | 'deterministic' }> {
    const todayIso = input.todayIso ?? formatLocalDate();
    const pref = normalizeProviderPreference(this.config.provider);

    if (!isGenAiEnabled({ providerPreference: pref })) {
      return {
        drafts: [
          parseQuickTaskInput(input.prompt, {
            todayIso,
            lists: input.lists,
            defaultListId: input.defaultListId,
          }),
        ],
        source: 'deterministic',
      };
    }

    const factoryConfig: AiFactoryConfig = {
      providerPreference: pref,
      enableLocalAi: Boolean(this.config.enableLocalAi),
      proxyUrl: this.config.proxyUrl,
      encryptedApiKey: this.config.encryptedApiKey,
      byokProvider: this.config.byokProvider,
      baseUrl: this.config.enableLocalAi ? this.config.ollamaBaseUrl : undefined,
      ollamaModel: this.config.ollamaModel,
    };

    const activeLists = input.lists.filter((l) => !l._deleted);
    const listNames = activeLists.map((l) => l.name).join(', ');
    const genAiResolver = createGenAiToolResolver<
      DecomposeTasksInput,
      RawExtractedTasksPayload,
      RawExtractedTasksPayload
    >({
      factoryConfig,
      getAuthToken: this.config.getAuthToken,
      onAuthExpired: this.config.onAuthExpired,
      cache: taskBreakdownCache,
      getCacheKey: (req) =>
        `${pref}|${req.locale}|${todayIso}|${listNames}|${req.prompt.trim().toLowerCase()}`,
      buildRequest: (req) => ({
        messages: [
          {
            role: 'system',
            content: `You are Quodo AI, a structured task decomposition assistant. Today is ${todayIso}. Available lists: ${listNames}. Extract actionable tasks and optional subtasks in language "${req.locale}".`,
          },
          { role: 'user', content: req.prompt.trim() },
        ],
        tools: [
          {
            name: 'extractTasks',
            description: 'Extract one or more structured tasks and optional subtasks.',
            parameters: {
              type: 'object',
              required: ['items'],
              properties: {
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    required: ['title'],
                    properties: {
                      title: { type: 'string' },
                      notes: { type: 'string' },
                      priority: { type: 'string', enum: ['low', 'medium', 'high'] },
                      dueDate: { type: 'string', description: 'YYYY-MM-DD' },
                      listName: { type: 'string' },
                      subtasks: { type: 'array', items: { type: 'string' } },
                    },
                  },
                },
              },
            },
          },
        ],
      }),
      parseResponse: (extracted) => extracted?.args ?? null,
    });

    const composite = createCompositeAiResolver<DecomposeTasksInput, RawExtractedTasksPayload>({
      id: 'quodo-task-resolver',
      symbolicResolve: (req) => {
        const single = parseQuickTaskInput(req.prompt, {
          todayIso,
          lists: req.lists,
          defaultListId: req.defaultListId,
        });
        return {
          items: [
            {
              title: single.title,
              priority: single.priority,
              dueDate: single.dueDate,
              listName: single.listName,
            },
          ],
        };
      },
      shouldEscalate: () => true,
      genAiResolve: (req) => genAiResolver.resolve(req),
      onGenAiError: (err, symbolicOutput) => {
        const classified = classifyAiError(err);
        if (
          classified.code === 'AUTHENTICATION_REQUIRED' ||
          classified.code === 'FORBIDDEN_NOT_REGISTERED' ||
          classified.code === 'RATE_LIMIT_EXCEEDED'
        ) {
          throw classified;
        }
        return symbolicOutput;
      },
    });

    const result = await composite.resolveWithMetadata(input, undefined);
    return {
      drafts: mapRawItemsToTaskDrafts(result.output, input.lists, input.defaultListId),
      source: result.source === 'composite' ? 'genai' : 'deterministic',
    };
  }
}
