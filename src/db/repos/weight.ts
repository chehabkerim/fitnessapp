// Body weight log: one weigh-in per local date (see src/lib/weight.ts for the maths).
import { asc, eq } from 'drizzle-orm';

import { BODY_WEIGHT_KG, type WeightEntry } from '../../lib/weight';
import { bodyWeights } from '../schema';
import type { RepoCtx } from './context';

export class WeightInputError extends Error {}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function check(date: string, kg: number) {
  if (!DATE.test(date)) throw new WeightInputError(`Not a date: ${date}`);
  if (!Number.isFinite(kg) || kg < BODY_WEIGHT_KG.min || kg > BODY_WEIGHT_KG.max) throw new WeightInputError('That weight looks like a typo.');
}

export function weightRepo({ db, changed }: RepoCtx) {
  const upsert = (date: string, kg: number) =>
    db
      .insert(bodyWeights)
      .values({ date, weightKg: kg })
      .onConflictDoUpdate({ target: bodyWeights.date, set: { weightKg: kg, updatedAt: Date.now() } })
      .run();

  return {
    /** Every weigh-in, oldest first. */
    all(): WeightEntry[] {
      return db.select({ date: bodyWeights.date, kg: bodyWeights.weightKg }).from(bodyWeights).orderBy(asc(bodyWeights.date)).all();
    },

    on(date: string): WeightEntry | null {
      return db.select({ date: bodyWeights.date, kg: bodyWeights.weightKg }).from(bodyWeights).where(eq(bodyWeights.date, date)).get() ?? null;
    },

    /** Logs a weigh-in; a second one on the same day replaces the first. */
    log(date: string, kg: number) {
      check(date, kg);
      upsert(date, kg);
      changed();
    },

    /** Edits a weigh-in, possibly moving it to another day (replacing that day's). */
    update(date: string, next: { date: string; kg: number }) {
      check(next.date, next.kg);
      db.transaction(() => {
        if (next.date !== date) db.delete(bodyWeights).where(eq(bodyWeights.date, date)).run();
        upsert(next.date, next.kg);
      });
      changed();
    },

    remove(date: string) {
      db.delete(bodyWeights).where(eq(bodyWeights.date, date)).run();
      changed();
    },
  };
}
