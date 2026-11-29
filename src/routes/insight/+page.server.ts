import { error } from '@sveltejs/kit';
import { authorize } from '../../lib/server/tracker';
import { withDatabase } from '../../lib/server/auth/store';
import { checkDay } from '../../lib/server/day';
import { readInsight } from '../../lib/server/insight';
import { clock, shift } from '../../lib/tracker/common';
import {
	firstInsightDay,
	insightChanges,
	insightRange,
	views,
	type View
} from '../../lib/tracker/insight';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	authorize(event);
	event.depends(insightChanges);
	const { today } = clock();
	const query = event.url.searchParams;
	const day = query.get('day') ?? today;
	checkDay(day, today);

	const requestedView = query.get('view') ?? 'week';
	if (!views.includes(requestedView as View)) error(400, 'Invalid Insight period.');
	const view = requestedView as View;

	const id = query.get('activity') || null;
	if (id !== null && (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))))
		error(400, 'Invalid activity.');
	const range = insightRange(view, day);
	const result = withDatabase((db) =>
		db.transaction((tx) => readInsight(tx, range, today, id ? Number(id) : undefined))
	);
	if (id && !result.activity) error(404, 'Activity not found.');
	return {
		...result,
		view,
		day,
		today,
		range,
		previous: range.start > firstInsightDay ? shift(range.start, -1) : null,
		next: range.end < today ? shift(range.end, 1) : null
	};
};
