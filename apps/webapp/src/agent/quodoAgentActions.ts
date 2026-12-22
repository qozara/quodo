import {
  defineAgentAction,
  type AgentActionDescriptor,
  type AgentPromptOptions,
} from '@qozara/pwa-kit/agent-bridge';
import { mapRawItemsToTaskDrafts, type RawExtractedTasksPayload } from '@quodo/ai-services';
import {
  formatLocalDate,
  matchListByName,
  matchOpenTasks,
  type TaskDraft,
  type TaskItem,
  type TaskList,
} from '@quodo/domain-core';

export const QUODO_PROMPT_OPTIONS: AgentPromptOptions = {
  domainRules: [
    'Use YYYY-MM-DD for dueDate when a relative day ("today", "tomorrow") is mentioned.',
    'Choose listName from Inbox, Work, Personal, or Groceries unless the user specifies a custom list name.',
  ],
};

export interface BuildQuodoAgentActionsParams {
  lists: readonly TaskList[];
  tasks: readonly TaskItem[];
  defaultListId: string;
  onOpenBatchReview: (drafts: TaskDraft[]) => void;
  onOpenCompleteConfirm: (query: string, matches: TaskItem[]) => void;
}

export function buildQuodoAgentActions({
  lists,
  tasks,
  defaultListId,
  onOpenBatchReview,
  onOpenCompleteConfirm,
}: BuildQuodoAgentActionsParams): AgentActionDescriptor[] {
  const todayIso = formatLocalDate();

  return [
    defineAgentAction<RawExtractedTasksPayload>({
      name: 'add_tasks',
      title: 'Add Tasks (Single or Batch)',
      description:
        'Queue one or more structured tasks (with optional priority, YYYY-MM-DD dueDate, listName, notes, and subtasks) for local 1-tap review in Quodo.',
      inputSchema: {
        type: 'object',
        required: ['items'],
        additionalProperties: false,
        properties: {
          items: {
            type: 'array',
            minItems: 1,
            maxItems: 25,
            items: {
              type: 'object',
              required: ['title'],
              additionalProperties: false,
              properties: {
                title: { type: 'string', minLength: 1, maxLength: 300 },
                notes: { type: 'string', maxLength: 2000 },
                priority: { type: 'string', enum: ['low', 'medium', 'high'] },
                dueDate: {
                  type: 'string',
                  maxLength: 32,
                  description: 'Optional ISO date YYYY-MM-DD',
                },
                listName: {
                  type: 'string',
                  maxLength: 100,
                  description: 'Target list name such as Inbox, Work, Personal, or Groceries',
                },
                subtasks: {
                  type: 'array',
                  maxItems: 20,
                  items: { type: 'string', minLength: 1, maxLength: 200 },
                },
              },
            },
          },
        },
      },
      samplePayload: {
        items: [
          {
            title: 'Verify External AI Agent Bridge on mobile',
            priority: 'high',
            dueDate: todayIso,
            listName: 'Work',
            subtasks: ['Test #qozara_cmd link', 'Test iOS Shortcut clipboard paste'],
          },
          {
            title: 'Pick up coffee beans',
            priority: 'medium',
            listName: 'Groceries',
          },
        ],
      },
      execute: (payload) => {
        const drafts = mapRawItemsToTaskDrafts(payload, lists, defaultListId);
        if (drafts.length > 0) {
          onOpenBatchReview(drafts);
        }
      },
    }),
    defineAgentAction<{ taskQuery: string; listName?: string }>({
      name: 'complete_task',
      title: 'Complete Open Task',
      description:
        'Fuzzy-match an open local task by title/keywords and open a 1-tap completion confirmation dialog.',
      inputSchema: {
        type: 'object',
        required: ['taskQuery'],
        additionalProperties: false,
        properties: {
          taskQuery: { type: 'string', minLength: 1, maxLength: 200 },
          listName: { type: 'string', maxLength: 100 },
        },
      },
      execute: (payload) => {
        const query = String(payload.taskQuery ?? '').trim();
        const rawListName =
          typeof payload.listName === 'string' && payload.listName.trim()
            ? payload.listName.trim()
            : undefined;
        const filterListId = rawListName
          ? matchListByName(rawListName, lists, defaultListId).id
          : undefined;
        let matches = matchOpenTasks(query, tasks, filterListId);
        if (matches.length === 0 && filterListId) {
          // Broaden across all lists if list-scoped search found nothing
          matches = matchOpenTasks(query, tasks);
        }
        onOpenCompleteConfirm(query, matches);
      },
    }),
  ];
}
