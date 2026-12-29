import { expect, it } from 'vitest';
import { cursorPosition } from './tooltip';

it('tracks movement within a bar and stays inside the viewport', () => {
	const panel = { offsetWidth: 100, offsetHeight: 60 };
	const viewport = { innerWidth: 400, innerHeight: 300 };
	expect(cursorPosition(20, 30, panel, viewport)).toEqual({ left: 32, top: 42 });
	expect(cursorPosition(24, 70, panel, viewport)).toEqual({ left: 36, top: 82 });
	expect(cursorPosition(398, 298, panel, viewport)).toEqual({ left: 292, top: 226 });
});
