import { PLANET_SELECT_RANGE } from './constants';
import { navigateTo } from './utils';
import type { GalaxyState } from './types';

export function setupInputHandlers(
	{ state, camera, canvas, modeCtrl, queueRouteSync }: {
		state: GalaxyState;
		camera: THREE.PerspectiveCamera;
		canvas: HTMLCanvasElement;
		modeCtrl: {
			resetInputState: () => void;
			releasePointerLock: () => void;
		};
		queueRouteSync: () => void;
	}
) {
	const joystickEl = document.getElementById('touch-joystick');
	const joystickKnobEl = document.getElementById('touch-joystick-knob');
	const lookPadEl = document.getElementById('touch-lookpad');
	const enterBtnEl = document.getElementById('touch-enter');
	const sprintBtnEl = document.getElementById('touch-sprint');

	const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

	function setJoystickVisual(nx: number, ny: number) {
		if (!joystickKnobEl) return;
		const maxPx = 28;
		joystickKnobEl.style.transform = `translate(${(nx * maxPx).toFixed(1)}px, ${(ny * maxPx).toFixed(1)}px)`;
	}

	function resetTouchState() {
		state.touch.moveX = 0;
		state.touch.moveY = 0;
		state.touch.lookActive = false;
		state.touch.lookId = null;
		state.touch.joystickId = null;
		state.touch.enterPressed = false;
		state.touch.sprintPressed = false;
		setJoystickVisual(0, 0);
	}

	canvas.addEventListener('mousemove', (ev) => {
		if (state.pointerLocked) return;
		const rect = canvas.getBoundingClientRect();
		state.mouseNdc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
	});

	canvas.addEventListener('click', () => {
		if (state.mode !== 'explore') return;
		if (state.hoverPlanet?.userData?.href) {
			navigateTo(state.hoverPlanet.userData.href);
			return;
		}
		if (!state.touch.enabled && !state.pointerLocked) canvas.requestPointerLock?.();
	});

	document.addEventListener('pointerlockchange', () => {
		state.pointerLocked = document.pointerLockElement === canvas;
		if (!state.pointerLocked) canvas.style.cursor = 'default';
	});

	document.addEventListener('mousemove', (ev) => {
		if (state.mode !== 'explore' || !state.pointerLocked) return;
		state.exploreYaw -= ev.movementX * state.lookSpeed;
		state.explorePitch -= ev.movementY * state.lookSpeed;
		const maxPitch = Math.PI / 2 - 0.05;
		state.explorePitch = Math.max(-maxPitch, Math.min(maxPitch, state.explorePitch));
	});

	window.addEventListener('keydown', (ev) => {
		if (state.mode !== 'explore') return;

		if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') {
			state.sprinting = true;
			ev.preventDefault();
			return;
		}

		if (state.pointerLocked) {
			if (ev.code === 'KeyE' && state.hoverPlanet?.userData?.href) {
				navigateTo(state.hoverPlanet.userData.href);
				ev.preventDefault();
				return;
			}
			if (ev.code === 'Escape') {
				modeCtrl.releasePointerLock();
				ev.preventDefault();
				return;
			}
		}

		if (ev.code in state.keys) {
			state.keys[ev.code] = true;
			ev.preventDefault();
		}
	});

	window.addEventListener('keyup', (ev) => {
		if (ev.code in state.keys) state.keys[ev.code] = false;
		if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') state.sprinting = false;
	});

	if (state.touch.enabled) {
		if (joystickEl) {
			const applyJoystick = (touch: Touch) => {
				const rect = joystickEl.getBoundingClientRect();
				const cx = rect.left + rect.width / 2;
				const cy = rect.top + rect.height / 2;
				const dx = touch.clientX - cx;
				const dy = touch.clientY - cy;
				const radius = Math.min(rect.width, rect.height) * 0.46;
				const nx = clamp(dx / radius, -1, 1);
				const ny = clamp(dy / radius, -1, 1);
				state.touch.moveX = nx;
				state.touch.moveY = ny;
				setJoystickVisual(nx, ny);
			};

			joystickEl.addEventListener('touchstart', (ev) => {
				if (state.touch.joystickId != null) return;
				const t = ev.changedTouches[0];
				if (!t) return;
				state.touch.joystickId = t.identifier;
				applyJoystick(t);
				ev.preventDefault();
			}, { passive: false });

			joystickEl.addEventListener('touchmove', (ev) => {
				if (state.touch.joystickId == null) return;
				for (const t of ev.changedTouches) {
					if (t.identifier !== state.touch.joystickId) continue;
					applyJoystick(t);
					ev.preventDefault();
					break;
				}
			}, { passive: false });

			const clearJoystick = () => {
				state.touch.moveX = 0;
				state.touch.moveY = 0;
				state.touch.joystickId = null;
				setJoystickVisual(0, 0);
			};

			joystickEl.addEventListener('touchend', (ev) => {
				for (const t of ev.changedTouches) {
					if (t.identifier !== state.touch.joystickId) continue;
					clearJoystick();
					ev.preventDefault();
					break;
				}
			}, { passive: false });
			joystickEl.addEventListener('touchcancel', clearJoystick, { passive: true });
		}

		if (lookPadEl) {
			lookPadEl.addEventListener('touchstart', (ev) => {
				if (state.touch.lookId != null) return;
				const t = ev.changedTouches[0];
				if (!t) return;
				state.touch.lookActive = true;
				state.touch.lookId = t.identifier;
				state.touch.lookX = t.clientX;
				state.touch.lookY = t.clientY;
				ev.preventDefault();
			}, { passive: false });

			lookPadEl.addEventListener('touchmove', (ev) => {
				if (!state.touch.lookActive || state.touch.lookId == null || state.mode !== 'explore') return;
				for (const t of ev.changedTouches) {
					if (t.identifier !== state.touch.lookId) continue;
					const dx = t.clientX - state.touch.lookX;
					const dy = t.clientY - state.touch.lookY;
					state.touch.lookX = t.clientX;
					state.touch.lookY = t.clientY;
					state.exploreYaw -= dx * state.lookSpeed * 1.15;
					state.explorePitch -= dy * state.lookSpeed * 1.15;
					const maxPitch = Math.PI / 2 - 0.05;
					state.explorePitch = clamp(state.explorePitch, -maxPitch, maxPitch);
					ev.preventDefault();
					break;
				}
			}, { passive: false });

			const clearLook = () => {
				state.touch.lookActive = false;
				state.touch.lookId = null;
			};
			lookPadEl.addEventListener('touchend', (ev) => {
				for (const t of ev.changedTouches) {
					if (t.identifier !== state.touch.lookId) continue;
					clearLook();
					ev.preventDefault();
					break;
				}
			}, { passive: false });
			lookPadEl.addEventListener('touchcancel', clearLook, { passive: true });
		}

		if (enterBtnEl) {
			const onEnter = (ev: TouchEvent) => {
				if (state.mode !== 'explore') return;
				state.touch.enterPressed = true;
				if (state.hoverPlanet?.userData?.href) {
					navigateTo(state.hoverPlanet.userData.href);
				}
				ev.preventDefault();
			};
			const offEnter = () => {
				state.touch.enterPressed = false;
			};
			enterBtnEl.addEventListener('touchstart', onEnter, { passive: false });
			enterBtnEl.addEventListener('touchend', offEnter, { passive: true });
			enterBtnEl.addEventListener('touchcancel', offEnter, { passive: true });
		}

		if (sprintBtnEl) {
			const onSprint = (ev: TouchEvent) => {
				state.touch.sprintPressed = true;
				ev.preventDefault();
			};
			const offSprint = () => {
				state.touch.sprintPressed = false;
			};
			sprintBtnEl.addEventListener('touchstart', onSprint, { passive: false });
			sprintBtnEl.addEventListener('touchend', offSprint, { passive: true });
			sprintBtnEl.addEventListener('touchcancel', offSprint, { passive: true });
		}

		document.addEventListener('touchmove', (ev) => {
			if (state.mode === 'explore') ev.preventDefault();
		}, { passive: false });
	}

	window.addEventListener('blur', () => {
		modeCtrl.resetInputState();
		resetTouchState();
	});
	window.addEventListener('blog-planets-updated', queueRouteSync);
	document.addEventListener('astro:page-load', queueRouteSync);
	window.addEventListener('popstate', queueRouteSync);
}
