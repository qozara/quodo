import React, { useState } from 'react';
import { Check, Sparkles, Trash2, X } from 'lucide-react';
import type { TaskDraft, TaskPriority } from '@quodo/domain-core';
import { useQuodo } from '../context/QuodoContext.js';

export const BatchTaskReviewModal: React.FC = () => {
  const { pendingReview, setPendingReview, lists, addBatchTasks, t } = useQuodo();
  const [prevPendingReview, setPrevPendingReview] = useState(pendingReview);
  const [drafts, setDrafts] = useState<TaskDraft[]>(() =>
    pendingReview ? pendingReview.drafts.map((d) => ({ ...d })) : []
  );

  if (pendingReview !== prevPendingReview) {
    setPrevPendingReview(pendingReview);
    setDrafts(pendingReview ? pendingReview.drafts.map((d) => ({ ...d })) : []);
  }

  if (!pendingReview) return null;

  const updateDraft = (idx: number, patch: Partial<TaskDraft>) => {
    setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  };

  const removeDraft = (idx: number) => {
    setDrafts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirm = async () => {
    const valid = drafts.filter((d) => d.title.trim().length > 0);
    if (valid.length > 0) {
      await addBatchTasks(valid);
    }
    setPendingReview(null);
  };

  const badgeLabel =
    pendingReview.source === 'agent'
      ? t.reviewModal.sourceAgentBadge
      : t.reviewModal.sourceInAppAiBadge;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.reviewModal.batchTitle}
      data-testid="batch-task-review-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-900 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <span className="mb-1 inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
              <Sparkles className="h-3 w-3" />
              {badgeLabel}
            </span>
            <h2 className="text-lg font-bold">{t.reviewModal.batchTitle}</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.reviewModal.batchSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setPendingReview(null)}
            aria-label={t.reviewModal.cancelBtn}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
          {drafts.map((draft, idx) => (
            <div
              key={idx}
              data-testid={`review-draft-item-${idx}`}
              className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/70"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => updateDraft(idx, { title: e.target.value })}
                  className="flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm font-medium focus:border-amber-500 focus:outline-hidden dark:border-zinc-700 dark:bg-zinc-950"
                />
                <button
                  type="button"
                  aria-label={t.reviewModal.removeDraftAria}
                  onClick={() => removeDraft(idx)}
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label="List"
                  value={draft.listId}
                  onChange={(e) => updateDraft(idx, { listId: e.target.value })}
                  className="rounded-md border border-zinc-300 bg-white px-2 py-1 dark:border-zinc-700 dark:bg-zinc-950"
                >
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Priority"
                  value={draft.priority}
                  onChange={(e) =>
                    updateDraft(idx, { priority: e.target.value as TaskPriority })
                  }
                  className="rounded-md border border-zinc-300 bg-white px-2 py-1 dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="low">{t.tasks.priorityLow}</option>
                  <option value="medium">{t.tasks.priorityMedium}</option>
                  <option value="high">{t.tasks.priorityHigh}</option>
                </select>

                <input
                  type="date"
                  aria-label="Due date"
                  value={draft.dueDate ?? ''}
                  onChange={(e) =>
                    updateDraft(idx, { dueDate: e.target.value || undefined })
                  }
                  className="rounded-md border border-zinc-300 bg-white px-2 py-1 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>

              {draft.subtasks.length > 0 && (
                <ul className="space-y-0.5 pl-2 text-xs text-zinc-500 dark:text-zinc-400">
                  {draft.subtasks.map((s) => (
                    <li key={s.id}>• {s.title}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <button
            type="button"
            data-testid="review-cancel-btn"
            onClick={() => setPendingReview(null)}
            className="rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            {t.reviewModal.cancelBtn}
          </button>
          <button
            type="button"
            data-testid="review-confirm-save-btn"
            disabled={drafts.length === 0}
            onClick={() => void handleConfirm()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-40"
          >
            <Check className="h-4 w-4" />
            {t.reviewModal.confirmAddBtn.replace('{{count}}', String(drafts.length))}
          </button>
        </div>
      </div>
    </div>
  );
};
