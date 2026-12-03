import type { TaskItem, TaskList } from './models.js';
import { addDaysIso, formatLocalDate } from './parser.js';

export interface ListTaskSummary {
  listId: string;
  listName: string;
  color: string;
  openCount: number;
  completedCount: number;
}

export interface QuodoProfileStats {
  totalOpen: number;
  totalCompleted: number;
  dueTodayOpen: number;
  dueTodayCompleted: number;
  overdueCount: number;
  completionStreakDays: number;
  byList: ListTaskSummary[];
}

export function computeProfileStats(
  tasks: readonly TaskItem[],
  lists: readonly TaskList[],
  todayIso = formatLocalDate()
): QuodoProfileStats {
  const activeTasks = tasks.filter((t) => !t._deleted);
  const activeLists = lists.filter((l) => !l._deleted);

  let totalOpen = 0;
  let totalCompleted = 0;
  let dueTodayOpen = 0;
  let dueTodayCompleted = 0;
  let overdueCount = 0;

  const completedDates = new Set<string>();
  const countsByList = new Map<string, { open: number; completed: number }>();

  for (const task of activeTasks) {
    const entry = countsByList.get(task.listId) ?? { open: 0, completed: 0 };
    if (task.completed) {
      totalCompleted += 1;
      entry.completed += 1;
      if (task.dueDate === todayIso) {
        dueTodayCompleted += 1;
      }
      if (task.completedAt) {
        completedDates.add(formatLocalDate(new Date(task.completedAt)));
      } else if (task.dueDate) {
        completedDates.add(task.dueDate);
      }
    } else {
      totalOpen += 1;
      entry.open += 1;
      if (task.dueDate === todayIso) {
        dueTodayOpen += 1;
      } else if (task.dueDate && task.dueDate < todayIso) {
        overdueCount += 1;
      }
    }
    countsByList.set(task.listId, entry);
  }

  let streak = 0;
  let cursor = completedDates.has(todayIso) ? todayIso : addDaysIso(todayIso, -1);
  while (completedDates.has(cursor)) {
    streak += 1;
    cursor = addDaysIso(cursor, -1);
  }

  const byList: ListTaskSummary[] = activeLists.map((list) => {
    const counts = countsByList.get(list.id) ?? { open: 0, completed: 0 };
    return {
      listId: list.id,
      listName: list.name,
      color: list.color,
      openCount: counts.open,
      completedCount: counts.completed,
    };
  });

  return {
    totalOpen,
    totalCompleted,
    dueTodayOpen,
    dueTodayCompleted,
    overdueCount,
    completionStreakDays: streak,
    byList,
  };
}
