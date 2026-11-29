export const icons = {
	'◯': 'General',
	'🚶': 'Walking',
	'🏃': 'Running',
	'🚴': 'Cycling',
	'🏊': 'Swimming',
	'boxing-glove': 'Boxing',
	dumbbell: 'Strength training',
	'🧘': 'Meditation',
	'📖': 'Reading',
	'✍️': 'Writing',
	'🎨': 'Art',
	aperture: 'Photography',
	'🎵': 'Music',
	'guitar-electric': 'Guitar',
	clapperboard: 'Film',
	popcorn: 'Cinema',
	'gamepad-2': 'Gaming',
	'🍳': 'Cooking',
	'🌱': 'Gardening',
	languages: 'Languages',
	bot: 'Robotics',
	code: 'Coding',
	'square-terminal': 'Terminal',
	'shield-lock': 'Security'
};
export function dateKey(date: Date) {
	return date.toISOString().slice(0, 10);
}
export function shift(day: string, days: number) {
	const date = new Date(day + 'T12:00:00Z');
	date.setUTCDate(date.getUTCDate() + days);
	return dateKey(date);
}
export function validDay(day: string) {
	return (
		/^\d{4}-\d\d-\d\d$/.test(day) &&
		Number.isFinite(Date.parse(day)) &&
		dateKey(new Date(day)) === day
	);
}
export function clock(now = new Date()) {
	const zone = 'Europe/Rome';
	return {
		today: new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(now),
		early:
			Number(
				new Intl.DateTimeFormat('it-IT', {
					timeZone: zone,
					hour: '2-digit',
					hourCycle: 'h23'
				}).format(now)
			) < 4
	};
}
export function durationText(minutes: number) {
	const h = Math.floor(minutes / 60),
		m = minutes % 60;
	return [h && h + ' h', (m || !h) && m + ' min'].filter(Boolean).join(' ');
}
export function amountText(n: number) {
	return String(n);
}

export function totals(
	current: { minutes: number; amount: number },
	mode: string,
	hours: string,
	minutes: string,
	quantity: string
) {
	if (mode !== 'add' && mode !== 'correct') throw new Error('Invalid mode.');
	if (![hours, minutes].every((v) => /^\d*$/.test(v)) || Number(minutes) > 59)
		throw new Error('Enter whole hours and minutes from 0 to 59.');
	if (quantity && !/^\d+(?:[.,]\d+)?$/.test(quantity))
		throw new Error('Enter a positive amount or zero.');
	const duration = Number(hours) * 60 + Number(minutes);
	const amount = Number(quantity.replace(',', '.'));
	const result = {
		minutes: hours || minutes ? (mode === 'add' ? current.minutes : 0) + duration : current.minutes,
		amount: quantity
			? Number(((mode === 'add' ? current.amount : 0) + amount).toPrecision(15))
			: current.amount
	};
	if (
		!Number.isSafeInteger(result.minutes) ||
		!Number.isFinite(result.amount) ||
		result.amount > Number.MAX_SAFE_INTEGER
	)
		throw new Error('Value is too large.');
	return result;
}
