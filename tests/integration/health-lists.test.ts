// 5.1 integration — health data a phone owns (labs, context, entries) and the server
import { describe, it } from 'vitest';

describe('labs and context sync', () => {
  // The 0.5 client pulls coach lists and never pushes, so phone-owned health data is deliberately not registered as lists.
  // It will sync as row tables in storage v2; this test goes live then.
  it.todo('a lab added on one phone syncs once health data are row tables (v2)');
});
