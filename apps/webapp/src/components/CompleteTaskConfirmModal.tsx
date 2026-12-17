import React, { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { useQuodo } from '../context/QuodoContext.js';

export const CompleteTaskConfirmModal: React.FC = () => {
  const { pendingComplete, setPendingComplete, toggleTask, lists, t } = useQuodo();
  const [prevPendingComplete, setPrevPendingComplete] = useState(pendingComplete);
  const [selectedTaskId, setSelectedTaskId] = useState<string>(
    () => pendingComplete?.matches[0]?.id ?? ''
  );

  if (pendingComplete !== prevPendingComplete) {
    setPrevPendingComplete(pendingComplete);
    setSelectedTaskId(pendingComplete?.matches[0]?.id ?? '');
  }

  if (!pendingComplete) return null;

  const handleConfirm = async () => {
    if (selectedTaskId) {
      await toggleTask(selectedTaskId);
    }
    setPendingComplete(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.reviewModal.completeModalTitle}
      data-testid="complete-task-confirm-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-900 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{t.reviewModal.completeModalTitle}</h2>
          <button
            type="button"
            onClick={() => setPendingComplete(null)}
            aria-label={t.reviewModal.cancelBtn}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {pendingComplete.matches.length === 0 ? (
          <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
            {t.reviewModal.completeNoMatch.replace('{{query}}', pendingComplete.query)}
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.reviewModal.completeModalDesc}</p>
            <select
              aria-label={t.reviewModal.selectMatchLabel}
              data-testid="complete-task-select"
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-medium dark:border-zinc-700 dark:bg-zinc-900"
            >
              {pendingComplete.matches.map((item) => {
                const listName = lists.find((l) => l.id === item.listId)?.name ?? 'Inbox';
                return (
                  <option key={item.id} value={item.id}>
                    {item.title} ({listName})
                  </option>
                );
              })}
            </select>
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setPendingComplete(null)}
            className="rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            {t.reviewModal.cancelBtn}
          </button>
          {pendingComplete.matches.length > 0 && (
            <button
              type="button"
              data-testid="confirm-complete-task-btn"
              onClick={() => void handleConfirm()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
            >
              <CheckCircle2 className="h-4 w-4" />
              {t.reviewModal.confirmCompleteBtn}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
