import React, { useMemo } from 'react';
import { Award, CheckCircle2, Clock, Flame, User, X } from 'lucide-react';
import { useOptionalGoogleAuthSession } from '@qozara/google-auth/react';
import { computeProfileStats } from '@quodo/domain-core';
import { useQuodo } from '../context/QuodoContext.js';

export const ProfileScreen: React.FC = () => {
  const { isProfileOpen, setIsProfileOpen, tasks, lists, t } = useQuodo();
  const googleAuth = useOptionalGoogleAuthSession();

  const stats = useMemo(() => computeProfileStats(tasks, lists), [tasks, lists]);

  if (!isProfileOpen) return null;

  const todayTotal = stats.dueTodayOpen + stats.dueTodayCompleted;
  const todayPct =
    todayTotal > 0 ? Math.round((stats.dueTodayCompleted / todayTotal) * 100) : 100;
  const googleUser = googleAuth?.user;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.profile.title}
      data-testid="profile-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-900 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{t.profile.title}</h2>
          <button
            type="button"
            onClick={() => setIsProfileOpen(false)}
            aria-label={t.settings.closeBtn}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Identity Card */}
        <div className="mb-4 flex items-center gap-3.5 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          {googleUser?.picture ? (
            <img
              src={googleUser.picture}
              alt={googleUser.name ?? googleUser.email}
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-full border border-amber-500/40 object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <User className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            {googleUser ? (
              <>
                <div className="truncate font-semibold">{googleUser.name ?? googleUser.email}</div>
                <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">{googleUser.email}</div>
                <span className="mt-1 inline-block rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {t.profile.signedInWithGoogle}
                </span>
              </>
            ) : (
              <>
                <div className="font-semibold">{t.profile.localUserTitle}</div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.profile.localUserSubtitle}</div>
              </>
            )}
          </div>
        </div>

        {/* Stat Grid */}
        <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
            <Flame className="mx-auto mb-1 h-4 w-4 text-amber-500 dark:text-amber-400" />
            <div className="text-xl font-bold">{stats.completionStreakDays}</div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{t.profile.streakLabel}</div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
            <Clock className="mx-auto mb-1 h-4 w-4 text-sky-500 dark:text-sky-400" />
            <div className="text-xl font-bold">{stats.totalOpen}</div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{t.profile.openTasksLabel}</div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
            <CheckCircle2 className="mx-auto mb-1 h-4 w-4 text-emerald-500 dark:text-emerald-400" />
            <div className="text-xl font-bold">{stats.totalCompleted}</div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{t.profile.completedTasksLabel}</div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
            <Award className="mx-auto mb-1 h-4 w-4 text-rose-500 dark:text-rose-400" />
            <div className="text-xl font-bold">{stats.overdueCount}</div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{t.profile.overdueLabel}</div>
          </div>
        </div>

        {/* Today's Progress */}
        <div className="mb-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
            <span>{t.profile.todayProgressTitle}</span>
            <span className="text-amber-600 dark:text-amber-400">{todayPct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-amber-500 transition-all"
              style={{ width: `${todayPct}%` }}
            />
          </div>
        </div>

        {/* Tasks by List */}
        <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="text-xs font-semibold">{t.profile.byListTitle}</div>
          {stats.byList.map((row) => (
            <div key={row.listId} className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: row.color }}
                />
                <span>{row.listName}</span>
              </span>
              <span className="text-zinc-500 dark:text-zinc-400">
                {t.profile.listSummary
                  .replace('{{open}}', String(row.openCount))
                  .replace('{{done}}', String(row.completedCount))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
