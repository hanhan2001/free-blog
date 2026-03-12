export function navigateTo(url: string): void {
	if (!url) return;
	if (typeof window.__astroNavigate === 'function') {
		window.__astroNavigate(url).catch(() => {
			window.location.href = url;
		});
		return;
	}
	window.location.href = url;
}

export function mulberry32(seed: number): () => number {
	let t = seed >>> 0;
	return () => {
		t += 0x6d2b79f5;
		let r = Math.imul(t ^ (t >>> 15), t | 1);
		r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
		return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
	};
}

export function normalizeAngle(rad: number): number {
	while (rad > Math.PI) rad -= Math.PI * 2;
	while (rad < -Math.PI) rad += Math.PI * 2;
	return rad;
}

export function easeInOutCubic(t: number): number {
	return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeInOutQuart(t: number): number {
	return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}
