export function ensureDomElements() {
	let root = document.getElementById('global-galaxy-bg');
	let canvas = document.getElementById('global-galaxy-canvas');
	let crosshairEl = document.getElementById('galaxy-crosshair');
	let targetLabelEl = document.getElementById('galaxy-target-label');

	if (!root) {
		root = document.createElement('div');
		root.id = 'global-galaxy-bg';
	}

	if (!canvas) {
		canvas = document.createElement('canvas');
		canvas.id = 'global-galaxy-canvas';
		canvas.tabIndex = -1;
	}

	if (!crosshairEl) {
		crosshairEl = document.createElement('div');
		crosshairEl.id = 'galaxy-crosshair';
		crosshairEl.setAttribute('aria-hidden', 'true');
	}

	if (!targetLabelEl) {
		targetLabelEl = document.createElement('div');
		targetLabelEl.id = 'galaxy-target-label';
		targetLabelEl.setAttribute('aria-live', 'polite');
		targetLabelEl.setAttribute('aria-atomic', 'true');
	}

	if (canvas.parentElement !== root) {
		root.appendChild(canvas);
	}
	if (crosshairEl.parentElement !== root) {
		root.appendChild(crosshairEl);
	}
	if (targetLabelEl.parentElement !== root) {
		root.appendChild(targetLabelEl);
	}

	const rebind = () => {
		if (!document.body) return;
		if (!document.body.contains(root)) {
			document.body.insertBefore(root, document.body.firstChild);
		}
	};

	rebind();

	return {
		root,
		canvas,
		crosshairEl,
		targetLabelEl,
		rebind,
	};
}
