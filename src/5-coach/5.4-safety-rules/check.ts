// 5.4 safety-rules — checks a plan (routines on weekdays) against the safety rules; AI proposes, these rules decide
import type { Library } from '../../2-training/2.1-exercise-library';
import type { Routine } from '../../2-training/2.2-routines';
import { RULES } from './rules';
import { WEEK, type Ctx, type Finding, type Profile, type Schedule } from './types';

/** Findings, blocks first. Empty means the plan passes. A red flag stops everything with one message. */
export function checkPlan(routines: Routine[], schedule: Schedule, profile: Profile, lib: Library): Finding[] {
  if (profile.limits.redFlags.length) {
    return [{ rule: 'red-flag', severity: 'block', where: 'profile', reason: `${profile.limits.redFlags.join(', ')}: speak with a doctor first.`, fix: 'Check with a doctor before starting a plan.' }];
  }
  const byId = new Map(routines.map((r) => [r.id, r]));
  const days = WEEK.map((day) => ({ day, routines: (schedule[day] ?? []).flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])) }));
  const ctx: Ctx = {
    lib, profile, days,
    scheduled: [...new Map(days.flatMap((d) => d.routines).map((r) => [r.id, r])).values()],
    missing: WEEK.flatMap((day) => (schedule[day] ?? []).filter((id) => !byId.has(id)).map((id) => ({ day, id }))),
  };
  const found = RULES.flatMap((rule) => rule(ctx));
  return [...found.filter((f) => f.severity === 'block'), ...found.filter((f) => f.severity === 'warn')];
}
