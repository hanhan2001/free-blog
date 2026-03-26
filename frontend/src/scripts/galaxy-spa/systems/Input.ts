/**
 * GalaxyInput - 输入处理类
 * 处理键盘、鼠标、触摸等输入
 */

import { GalaxyStateManager } from '../core/State';
import { GalaxyModes } from './Modes';
import { PLANET_SELECT_RANGE } from '../core/constants';

export class GalaxyInput {
	private state: GalaxyStateManager;
	private modes: GalaxyModes;
	private canvas: HTMLCanvasElement;

	// 触摸元素
	private joystickEl: HTMLElement | null;
	private joystickKnobEl: HTMLElement | null;
	private lookPadEl: HTMLElement | null;
	private enterBtnEl: HTMLElement | null;
	private sprintBtnEl: HTMLElement | null;

	constructor(
		state: GalaxyStateManager,
		modes: GalaxyModes,
		canvas: HTMLCanvasElement
	) {
		this.state = state;
		this.modes = modes;
		this.canvas = canvas;

		this.joystickEl = document.getElementById('touch-joystick');
		this.joystickKnobEl = document.getElementById('touch-joystick-knob');
		this.lookPadEl = document.getElementById('touch-lookpad');
		this.enterBtnEl = document.getElementById('touch-enter');
		this.sprintBtnEl = document.getElementById('touch-sprint');
	}

	public setup(rebind: () => void, queueRouteSync: () => void): void {
		this.setupMouse(rebind);
		this.setupKeyboard(queueRouteSync);
		this.setupPointerLock();
		this.setupTouch(queueRouteSync);
		this.setupWindowEvents(queueRouteSync);
	}

	private setupMouse(rebind: () => void): void {
		// 鼠标移动（非锁定）
		this.canvas.addEventListener('mousemove', (ev) => {
			if (this.state.isPointerLocked())
				return;

			const rect = this.canvas.getBoundingClientRect();
			this.state.setMouseNdc(
				((ev.clientX - rect.left) / rect.width) * 2 - 1,
				-((ev.clientY - rect.top) / rect.height) * 2 + 1
			);
		});

		// 点击进入星球或请求指针锁定
		this.canvas.addEventListener('click', () => {
			const mode = this.state.getMode();
			if (mode !== 'explore')
				return;

			const hoverPlanet = this.state.getHoverPlanet();
			if (hoverPlanet?.userData?.href) {
				this.navigateTo(hoverPlanet.userData.href);
				return;
			}

			const touchState = this.state.getTouchState();
			if (!touchState.enabled && !this.state.isPointerLocked())
				this.canvas.requestPointerLock?.();
		});
	}

	private setupPointerLock(): void {
		document.addEventListener('pointerlockchange', () => {
			const isLocked = document.pointerLockElement === this.canvas;
			this.state.setPointerLocked(isLocked);

			if (!isLocked)
				this.canvas.style.cursor = 'default';
		});

		// 鼠标移动（锁定时控制视角）
		document.addEventListener('mousemove', (ev) => {
			const mode = this.state.getMode();
			if (mode !== 'explore' || !this.state.isPointerLocked())
				return;

			const currentState = this.state.getState();
			this.state.setExploreYaw(currentState.exploreYaw - ev.movementX * currentState.lookSpeed);
			this.state.setExplorePitch(currentState.explorePitch - ev.movementY * currentState.lookSpeed);

			const maxPitch = Math.PI / 2 - 0.05;
			this.state.setExplorePitch(Math.max(-maxPitch, Math.min(maxPitch, this.state.getExplorePitch())));
		});
	}

	private setupKeyboard(queueRouteSync: () => void): void {
		window.addEventListener('keydown', (ev) => {
			const mode = this.state.getMode();
			if (mode !== 'explore')
				return;

			// Shift 冲刺
			if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') {
				this.state.setSprinting(true);
				ev.preventDefault();
				return;
			}

			// 锁定时的快捷键
			if (this.state.isPointerLocked()) {
				// E 进入星球
				if (ev.code === 'KeyE') {
					const hoverPlanet = this.state.getHoverPlanet();
					if (hoverPlanet?.userData?.href) {
						this.navigateTo(hoverPlanet.userData.href);
					}
					ev.preventDefault();
					return;
				}

				// Escape 退出锁定
				if (ev.code === 'Escape') {
					this.modes.releasePointerLock();
					ev.preventDefault();
					return;
				}
			}

			// WASD 移动
			if (ev.code in this.state.getKeys()) {
				this.state.setKey(ev.code, true);
				ev.preventDefault();
			}
		});

		window.addEventListener('keyup', (ev) => {
			if (ev.code in this.state.getKeys())
				this.state.setKey(ev.code, false);

			if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight')
				this.state.setSprinting(false);
		});
	}

	private setupTouch(queueRouteSync: () => void): void {
		const touchState = this.state.getTouchState();
		if (!touchState.enabled)
			return;

		this.setupJoystick();
		this.setupLookPad(queueRouteSync);
		this.setupEnterButton();
		this.setupSprintButton();

		// 触摸时阻止默认行为
		document.addEventListener('touchmove', (ev) => {
			if (this.state.getMode() === 'explore')
				ev.preventDefault();
		}, { passive: false });
	}

	private setupJoystick(): void {
		if (!this.joystickEl)
			return;

		const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

		const applyJoystick = (touch: Touch) => {
			const rect = this.joystickEl!.getBoundingClientRect();
			const cx = rect.left + rect.width / 2;
			const cy = rect.top + rect.height / 2;
			const dx = touch.clientX - cx;
			const dy = touch.clientY - cy;
			const radius = Math.min(rect.width, rect.height) * 0.46;
			const nx = clamp(dx / radius, -1, 1);
			const ny = clamp(dy / radius, -1, 1);

			const touchState = this.state.getTouchState();
			touchState.moveX = nx;
			touchState.moveY = ny;

			this.setJoystickVisual(nx, ny);
		};

		this.joystickEl.addEventListener('touchstart', (ev) => {
			const touchState = this.state.getTouchState();
			if (touchState.joystickId != null)
				return;

			const t = ev.changedTouches[0];
			if (!t)
				return;

			touchState.joystickId = t.identifier;
			applyJoystick(t);
			ev.preventDefault();
		}, { passive: false });

		this.joystickEl.addEventListener('touchmove', (ev) => {
			const touchState = this.state.getTouchState();
			if (touchState.joystickId == null)
				return;

			for (const t of ev.changedTouches) {
				if (t.identifier !== touchState.joystickId)
					continue;

				applyJoystick(t);
				ev.preventDefault();
				break;
			}
		}, { passive: false });

		const clearJoystick = () => {
			const touchState = this.state.getTouchState();
			touchState.moveX = 0;
			touchState.moveY = 0;
			touchState.joystickId = null;
			this.setJoystickVisual(0, 0);
		};

		this.joystickEl.addEventListener('touchend', (ev) => {
			const touchState = this.state.getTouchState();
			for (const t of ev.changedTouches) {
				if (t.identifier !== touchState.joystickId)
					continue;

				clearJoystick();
				ev.preventDefault();
				break;
			}
		}, { passive: false });

		this.joystickEl.addEventListener('touchcancel', clearJoystick, { passive: true });
	}

	private setupLookPad(queueRouteSync: () => void): void {
		if (!this.lookPadEl)
			return;

		const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

		this.lookPadEl.addEventListener('touchstart', (ev) => {
			const touchState = this.state.getTouchState();
			if (touchState.lookId != null)
				return;

			const t = ev.changedTouches[0];
			if (!t)
				return;

			touchState.lookActive = true;
			touchState.lookId = t.identifier;
			touchState.lookX = t.clientX;
			touchState.lookY = t.clientY;
			ev.preventDefault();
		}, { passive: false });

		this.lookPadEl.addEventListener('touchmove', (ev) => {
			const touchState = this.state.getTouchState();
			const mode = this.state.getMode();

			if (!touchState.lookActive || touchState.lookId == null || mode !== 'explore')
				return;

			for (const t of ev.changedTouches) {
				if (t.identifier !== touchState.lookId)
					continue;

				const dx = t.clientX - touchState.lookX;
				const dy = t.clientY - touchState.lookY;
				touchState.lookX = t.clientX;
				touchState.lookY = t.clientY;

				this.state.setExploreYaw(this.state.getExploreYaw() - dx * this.state.getState().lookSpeed * 1.15);
				this.state.setExplorePitch(this.state.getExplorePitch() - dy * this.state.getState().lookSpeed * 1.15);

				const maxPitch = Math.PI / 2 - 0.05;
				this.state.setExplorePitch(clamp(this.state.getExplorePitch(), -maxPitch, maxPitch));

				ev.preventDefault();
				break;
			}
		}, { passive: false });

		const clearLook = () => {
			const touchState = this.state.getTouchState();
			touchState.lookActive = false;
			touchState.lookId = null;
		};

		this.lookPadEl.addEventListener('touchend', (ev) => {
			const touchState = this.state.getTouchState();
			for (const t of ev.changedTouches) {
				if (t.identifier !== touchState.lookId)
					continue;

				clearLook();
				ev.preventDefault();
				break;
			}
		}, { passive: false });

		this.lookPadEl.addEventListener('touchcancel', clearLook, { passive: true });
	}

	private setupEnterButton(): void {
		if (!this.enterBtnEl)
			return;

		this.enterBtnEl.addEventListener('touchstart', (ev) => {
			const mode = this.state.getMode();
			if (mode !== 'explore')
				return;

			const touchState = this.state.getTouchState();
			touchState.enterPressed = true;

			const hoverPlanet = this.state.getHoverPlanet();
			if (hoverPlanet?.userData?.href)
				this.navigateTo(hoverPlanet.userData.href);

			ev.preventDefault();
		}, { passive: false });

		const offEnter = () => {
			const touchState = this.state.getTouchState();
			touchState.enterPressed = false;
		};

		this.enterBtnEl.addEventListener('touchend', offEnter, { passive: true });
		this.enterBtnEl.addEventListener('touchcancel', offEnter, { passive: true });
	}

	private setupSprintButton(): void {
		if (!this.sprintBtnEl)
			return;

		this.sprintBtnEl.addEventListener('touchstart', (ev) => {
			const touchState = this.state.getTouchState();
			touchState.sprintPressed = true;
			ev.preventDefault();
		}, { passive: false });

		const offSprint = () => {
			const touchState = this.state.getTouchState();
			touchState.sprintPressed = false;
		};

		this.sprintBtnEl.addEventListener('touchend', offSprint, { passive: true });
		this.sprintBtnEl.addEventListener('touchcancel', offSprint, { passive: true });
	}

	private setupWindowEvents(queueRouteSync: () => void): void {
		window.addEventListener('blur', () => {
			this.resetInputState();
			this.resetTouchState();
		});

		window.addEventListener('blog-planets-updated', queueRouteSync);
		document.addEventListener('astro:page-load', queueRouteSync);
		window.addEventListener('popstate', queueRouteSync);
	}

	private resetInputState(): void {
		const keys = this.state.getKeys();
		for (const key in keys)
			keys[key] = false;

		this.state.setSprinting(false);
		this.state.getMoveVelocity().set(0, 0, 0);
	}

	private resetTouchState(): void {
		const touchState = this.state.getTouchState();
		touchState.moveX = 0;
		touchState.moveY = 0;
		touchState.lookActive = false;
		touchState.lookId = null;
		touchState.joystickId = null;
		touchState.enterPressed = false;
		touchState.sprintPressed = false;
		this.setJoystickVisual(0, 0);
	}

	private setJoystickVisual(nx: number, ny: number): void {
		if (!this.joystickKnobEl)
			return;

		const maxPx = 28;
		this.joystickKnobEl.style.transform = `translate(${(nx * maxPx).toFixed(1)}px, ${(ny * maxPx).toFixed(1)}px)`;
	}

	private navigateTo(url: string): void {
		if (!url)
			return;

		if (typeof window.__astroNavigate === 'function') {
			window.__astroNavigate(url).catch(() => {
				window.location.href = url;
			});
			return;
		}

		window.location.href = url;
	}

	public dispose(): void {
		// 移除事件监听器（简化处理）
	}
}