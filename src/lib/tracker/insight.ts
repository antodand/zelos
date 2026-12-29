import { shift } from './common';

export const insightChanges = 'zelos:insight';

export const views = ['day', 'week', 'month', 'year'] as const;
export type View = (typeof views)[number];
export const firstInsightDay = '0000-01-01';

export function insightRange(view: View, day: string) {
	const [year, month] = day.split('-');
	if (view === 'day') return { start: day, end: day };
	if (view === 'week') {
		const weekday = (new Date(day + 'T12:00Z').getUTCDay() + 6) % 7;
		const start = shift(day, -weekday);
		return { start: start.startsWith('-') ? firstInsightDay : start, end: shift(day, 6 - weekday) };
	}
	if (view === 'year') return { start: year + '-01-01', end: year + '-12-31' };
	const start = year + '-' + month + '-01';
	return { start, end: shift(shift(start, 32).slice(0, 7) + '-01', -1) };
}

type Period = { id: number; activity: number; start: string; end: string | null };
type Entry = {
	unit?: string | null;
	activity: number;
	day: string;
	minutes: number;
	amount: number;
};

export function calculateInsight(
	range: { start: string; end: string },
	today: string,
	periods: Period[],
	entries: Entry[]
) {
	const byActivity = new Map<number, Period[]>();
	for (const period of periods) {
		const history = byActivity.get(period.activity) ?? [];
		history.push(period);
		byActivity.set(period.activity, history);
	}
	for (const history of byActivity.values()) history.sort((a, b) => a.id - b.id);

	const byDay = new Map<string, Entry[]>();
	for (const entry of entries) {
		const recorded = byDay.get(entry.day) ?? [];
		recorded.push(entry);
		byDay.set(entry.day, recorded);
	}

	const days = [];
	let sum = 0;
	let applicableDays = 0;
	for (let day = range.start; day <= range.end; day = shift(day, 1)) {
		const future = day > today;
		const applicable = new Set<number>();
		if (!future) {
			for (const [activity, history] of byActivity) {
				if (
					history[0].start <= day &&
					history.some((p) => p.start <= day && (!p.end || day < p.end))
				)
					applicable.add(activity);
			}
		}
		const completed = (byDay.get(day) ?? []).filter((entry) => applicable.has(entry.activity));
		const percent = applicable.size ? (completed.length / applicable.size) * 100 : null;
		if (percent !== null) {
			sum += percent;
			applicableDays++;
		}
		days.push({ day, future, applicable: applicable.size, percent, completed });
	}
	return { days, average: applicableDays ? sum / applicableDays : null };
}

export function canOpenDay(day: { future: boolean; completed: readonly unknown[] }) {
	return !day.future && day.completed.length > 0;
}
