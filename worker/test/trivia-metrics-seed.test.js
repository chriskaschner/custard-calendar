import { describe, expect, it } from 'vitest';
import { TRIVIA_METRICS_SEED } from '../src/trivia-metrics-seed.js';

// Seed age is deliberately not checked here: it would turn this suite red with no
// code change. The weekly Data Quality Gate (data-quality.yml) reports it.
describe('TRIVIA_METRICS_SEED contract', () => {
  it('has required top-level fields and expected version', () => {
    expect(TRIVIA_METRICS_SEED).toBeTruthy();
    expect(TRIVIA_METRICS_SEED.version).toBe(1);
    expect(TRIVIA_METRICS_SEED.generated_at).toBeTruthy();
    expect(TRIVIA_METRICS_SEED.as_of).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(TRIVIA_METRICS_SEED.dataset_summary).toBeTruthy();
    expect(TRIVIA_METRICS_SEED.coverage).toBeTruthy();
    expect(Array.isArray(TRIVIA_METRICS_SEED.top_flavors)).toBe(true);
    expect(Array.isArray(TRIVIA_METRICS_SEED.top_stores)).toBe(true);
    expect(Array.isArray(TRIVIA_METRICS_SEED.seasonal_spotlights)).toBe(true);
  });

  it('records both the collection time and the schedule horizon', () => {
    // Seeds predating the D1-backed generator lack these, so their age cannot
    // be checked. Absence is a failure, not a pass.
    expect(TRIVIA_METRICS_SEED.data_max_fetched_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(TRIVIA_METRICS_SEED.data_max_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
