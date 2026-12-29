export function cursorPosition(
	x: number,
	y: number,
	panel: { offsetWidth: number; offsetHeight: number },
	viewport: { innerWidth: number; innerHeight: number }
) {
	const gap = 12;
	const margin = 8;
	return {
		left: Math.max(margin, Math.min(x + gap, viewport.innerWidth - panel.offsetWidth - margin)),
		top:
			y + gap + panel.offsetHeight <= viewport.innerHeight - margin
				? y + gap
				: Math.max(margin, y - gap - panel.offsetHeight)
	};
}
