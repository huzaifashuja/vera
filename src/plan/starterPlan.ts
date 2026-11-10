import type { NewAction } from '../db/actions';
import type { Plan } from '../db/plans';
import type { Behavior } from '../db/settings';
import { t } from '../i18n';
import { isMetric } from './targets';

const dayOfYear = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86400000);
};

/**
 * Built-in plan used offline or without cloud keys: three small actions drawn round-robin
 * from the chosen behaviours. The pick rotates by day so it does not repeat daily.
 */
export function starterPlan(day: string, goals: Behavior[]): Plan {
  const chosen: Behavior[] = goals.length > 0 ? goals : ['movement'];
  const offset = dayOfYear(day);
  const actions: Plan['actions'] = [];
  const target = Math.min(5, Math.max(3, chosen.length >= 2 ? chosen.length : 3));
  for (let i = 0; actions.length < target && i < target * 3; i += 1) {
    const behavior = chosen[i % chosen.length];
    const pool = t.starter.actions[behavior];
    const idx = (offset + Math.floor(i / chosen.length)) % pool.length;
    const a = pool[idx];
    const id = `${day}:${behavior}:${idx}`;
    if (actions.some((x) => x.id === id)) continue;
    actions.push({ id, title: a.title, behavior, why: a.why, minutes: a.minutes, technique: a.technique });
  }
  return { actions, note: t.starter.note };
}

export function planToNewActions(day: string, plan: Plan): NewAction[] {
  return plan.actions.slice(0, 5).map((a) => ({
    id: a.id.startsWith(day) ? a.id : `${day}:${a.id}`,
    title: a.title,
    behavior: a.behavior,
    why: a.why ?? '',
    minutes: Math.max(1, Math.round(a.minutes || 5)),
    technique: a.technique ?? '',
    metric: a.target && isMetric(a.target.metric) ? a.target.metric : null,
    target: a.target && isMetric(a.target.metric) && Number.isFinite(a.target.value) ? a.target.value : null,
  }));
}
