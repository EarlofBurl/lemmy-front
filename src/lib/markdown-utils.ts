// CommonMark only honors the first ordered-list item's number and renumbers the
// rest sequentially, so lists with non-sequential numbers (countdowns like
// "10. 9. 8. …", repeated or gapped numbers) render wrong on stock renderers.
// On submit we escape those markers and keep every item its own paragraph, so
// every CommonMark client shows the numbers exactly as written.

const orderedMarker = /^(\s{0,3})(\d+)([.)])(\s+)(.*)$/;

export function escapeNonSequentialListMarkers(text: string): string {
	const lines = text.split('\n');
	const out: string[] = [];
	let i = 0;

	while (i < lines.length) {
		const m = lines[i].match(orderedMarker);
		if (!m) {
			out.push(lines[i]);
			i++;
			continue;
		}

		// collect the run of consecutive ordered-marker lines
		const run: { num: number; indent: string; marker: string; content: string }[] = [];
		let j = i;
		while (j < lines.length) {
			const mj = lines[j].match(orderedMarker);
			if (!mj) {
				break;
			}
			run.push({ num: Number(mj[2]), indent: mj[1], marker: mj[3], content: mj[5] });
			j++;
		}

		// ascending-by-one runs render identically on every CommonMark renderer
		// (start is honored), so only rewrite the rest
		const sequential = run.length > 1 && run.every((r, k) => k === 0 || r.num === run[k - 1].num + 1);

		if (run.length > 1 && !sequential) {
			for (let k = 0; k < run.length; k++) {
				const r = run[k];
				out.push(`${r.indent}${r.num}\\${r.marker} ${r.content}`);
				// blank line keeps each item its own paragraph, so the lines don't
				// merge into one collapsed paragraph on renderers without breaks
				if (k < run.length - 1) {
					out.push('');
				}
			}
		} else {
			for (let k = i; k < j; k++) {
				out.push(lines[k]);
			}
		}

		i = j;
	}

	return out.join('\n');
}
