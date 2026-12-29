import { expect, it } from 'vitest';
import { canOpenDay } from './insight';

it('only links non-future days with completions in the current selection', () => {
	expect(canOpenDay({ future: false, completed: [{}] })).toBe(true);
	expect(canOpenDay({ future: false, completed: [] })).toBe(false);
	expect(canOpenDay({ future: true, completed: [{}] })).toBe(false);
});
