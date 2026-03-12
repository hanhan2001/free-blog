import { easeInOutCubic, easeInOutQuart, normalizeAngle } from './utils';
import type { GalaxyState } from './types';

export function createModeController(
	THREE: typeof import('three'),
	{ state, camera, canvas, root, planetsGroup, onLoadPlanets }: {
		state: GalaxyState;
		camera: THREE.PerspectiveCamera;
		canvas: HTMLCanvasElement;
		root: HTMLElement;
		planetsGroup: THREE.Group;
		onLoadPlanets: () => void;
	}
) {
	function resetInputState() {
		Object.keys(state.keys).forEach((code) => {
			state.keys[code] = false;
		});
		state.sprinting = false;
		state.moveVelocity.set(0, 0, 0);
	}

	function releasePointerLock() {
		if (document.pointerLockElement === canvas) document.exitPointerLock?.();
	}

	function isBlogExplorePath(pathname: string) {
		return pathname === '/blog' || pathname === '/blog/';
	}

	function isBlogArticlePath(pathname: string) {
		return pathname.startsWith('/blog/') && !isBlogExplorePath(pathname);
	}

	function camPositionFromOrbit(yaw: number, pitch: number, dist: number) {
		const cp = Math.cos(pitch);
		return new THREE.Vector3(
			Math.sin(yaw) * cp * dist,
			Math.sin(pitch) * dist,
			Math.cos(yaw) * cp * dist,
		);
	}

	function cameraDirectionToYawPitch() {
		const dir = new THREE.Vector3();
		camera.getWorldDirection(dir);
		return {
			yaw: Math.atan2(-dir.x, -dir.z),
			pitch: Math.asin(Math.max(-1, Math.min(1, dir.y))),
		};
	}

	function cameraPositionToOrbit(pos = camera.position) {
		const dist = Math.max(0.0001, pos.length());
		return {
			yaw: Math.atan2(pos.x, pos.z),
			pitch: Math.asin(Math.max(-1, Math.min(1, pos.y / dist))),
			dist,
		};
	}

	function findPlanetByPath(pathname: string) {
		const raw = pathname.replace(/^\/blog\//, '').replace(/\/$/, '');
		if (!raw) return null;

		let decodedSlug = raw;
		try {
			decodedSlug = decodeURIComponent(raw);
		} catch {
			decodedSlug = raw;
		}

		return (
			state.planets.find((planet) => {
				const slug = planet.userData?.slug;
				if (!slug) return false;
				return slug === decodedSlug;
			}) || null
		);
	}

	function enterExploreMode() {
		const orbitNow = cameraPositionToOrbit();
		const fromArticleOrbit = state.mode === 'article-orbit';
		const fromFar = state.mode === 'far' || state.mode === 'transition-to-far';
		const startPos = fromArticleOrbit ? camera.position.clone() : (fromFar ? null : camera.position.clone());
		const startQuat = fromArticleOrbit ? camera.quaternion.clone() : (fromFar ? null : camera.quaternion.clone());

		state.transition = {
			t: 0,
			duration: 3.5,
			startDist: orbitNow.dist,
			endDist: 860,
			startYaw: orbitNow.yaw,
			endYaw: orbitNow.yaw,
			startPitch: orbitNow.pitch,
			endPitch: orbitNow.pitch,
			startPos,
			startQuat,
			useLookSlerp: fromArticleOrbit || !fromFar,
			_spinRate: 0.18,
			type: 'to-explore',
		};
		state.transitionLastPos = null;
		state.exploreEntryVelocity.set(0, 0, 0);
		state.mode = 'transition-to-explore';
		state.autoRotate = true;
		root.style.pointerEvents = 'none';
		planetsGroup.visible = true;
		resetInputState();
		releasePointerLock();
	}

	function enterArticleOrbitMode(pathname: string) {
		const targetPlanet = findPlanetByPath(pathname);
		if (!targetPlanet) {
			enterFarMode();
			return;
		}

		const target = targetPlanet.position;
		const rel = camera.position.clone().sub(target);
		const dist = Math.max(0.0001, rel.length());

		state.articleOrbitTarget = targetPlanet;
		state.articleOrbitYaw = Math.atan2(rel.x, rel.z);
		state.articleOrbitPitch = Math.max(-0.42, Math.min(0.42, Math.asin(rel.y / dist) || 0.14));
		state.articleOrbitDist = Math.max(95, Math.min(210, dist));
		state.mode = 'article-orbit';
		state.transition = null;
		state.autoRotate = false;

		root.style.pointerEvents = 'none';
		planetsGroup.visible = true;
		resetInputState();
		releasePointerLock();
		camera.lookAt(target);
	}

	function enterFarMode() {
		const orbitNow = cameraPositionToOrbit();
		const endPitch = state.targetPitch;
		const endDist = Math.max(state.targetDist, orbitNow.dist);
		const fromExplore = state.mode === 'explore' || state.mode === 'transition-to-explore';
		const startPos = fromExplore ? camera.position.clone() : camera.position.clone();
		const startQuat = fromExplore ? camera.quaternion.clone() : camera.quaternion.clone();

		state.transition = {
			t: 0,
			duration: 3.0,
			startDist: orbitNow.dist,
			endDist,
			startYaw: orbitNow.yaw,
			endYaw: orbitNow.yaw,
			startPitch: orbitNow.pitch,
			endPitch,
			startPos,
			startQuat,
			_spinRate: 0.18,
			type: 'to-far',
		};
		state.mode = 'transition-to-far';
		root.style.pointerEvents = 'none';
		resetInputState();
		releasePointerLock();
		planetsGroup.visible = true;
	}

	function setModeByPath(pathname: string) {
		if (isBlogExplorePath(pathname)) {
			if (state.mode !== 'explore' && state.mode !== 'transition-to-explore') enterExploreMode();
		} else if (isBlogArticlePath(pathname)) {
			enterArticleOrbitMode(pathname);
		} else {
			if (state.mode !== 'far' && state.mode !== 'transition-to-far') enterFarMode();
		}
	}

	function applyRouteState() {
		onLoadPlanets();
		const path = window.location.pathname;
		if (path !== state.lastPath) state.lastPath = path;
		setModeByPath(path);
	}

	function queueRouteSync() {
		if (state.routeSyncQueued) return;
		state.routeSyncQueued = true;
		requestAnimationFrame(() => {
			state.routeSyncQueued = false;
			applyRouteState();
		});
	}

	function updateTransition(dt: number) {
		if (!state.transition) return;
		state.transition.t += dt / state.transition.duration;
		const p = Math.min(1, state.transition.t);
		const easedP = state.transition.type === 'to-explore' ? easeInOutCubic(p) : easeInOutQuart(p);

		const elapsed = p * state.transition.duration;
		const spin = (state.transition._spinRate || 0.16) * elapsed;

		if (state.transition.useLookSlerp && state.transition.startPos && state.transition.startQuat) {
			const yawDelta = normalizeAngle(state.transition.endYaw - state.transition.startYaw);
			const yaw = state.transition.startYaw + yawDelta * easedP + spin;
			const pitch = state.transition.startPitch + (state.transition.endPitch - state.transition.startPitch) * easedP;
			const dist = state.transition.startDist + (state.transition.endDist - state.transition.startDist) * easedP;

			const orbitPos = camPositionFromOrbit(yaw, pitch, dist);
			camera.position.lerpVectors(state.transition.startPos, orbitPos, easedP);

			const lookAtMatrix = new THREE.Matrix4().lookAt(
				camera.position,
				new THREE.Vector3(0, 0, 0),
				new THREE.Vector3(0, 1, 0),
			);
			const orbitQuat = new THREE.Quaternion().setFromRotationMatrix(lookAtMatrix);
			camera.quaternion.copy(state.transition.startQuat).slerp(orbitQuat, easedP);
		} else {
			const baseStartYaw = state.transition.startYaw + spin;
			const baseEndYaw = state.transition.endYaw + spin;
			const yawDelta = normalizeAngle(baseEndYaw - baseStartYaw);
			const yaw = baseStartYaw + yawDelta * easedP;
			const pitch = state.transition.startPitch + (state.transition.endPitch - state.transition.startPitch) * easedP;
			const dist = state.transition.startDist + (state.transition.endDist - state.transition.startDist) * easedP;

			camera.position.copy(camPositionFromOrbit(yaw, pitch, dist));
			camera.lookAt(0, 0, 0);
		}

		if (state.transition.type === 'to-explore') {
			if (state.transitionLastPos) {
				const frameVel = camera.position
					.clone()
					.sub(state.transitionLastPos)
					.multiplyScalar(1 / Math.max(0.0001, dt));
				state.exploreEntryVelocity.lerp(frameVel, 0.6);
			}
			state.transitionLastPos = camera.position.clone();
		}

		if (p >= 1) {
			state.explorePos.copy(camera.position);
			const settledDir = cameraDirectionToYawPitch();
			state.exploreYaw = settledDir.yaw;
			state.explorePitch = settledDir.pitch;

			if (state.mode === 'transition-to-explore') {
				state.mode = 'explore';
				state.exploreJustEnteredFrames = 3;
				root.style.pointerEvents = 'auto';
				canvas.focus();
			} else {
				state.mode = 'far';
				const settledOrbit = cameraPositionToOrbit();
				state.currentYaw = settledOrbit.yaw;
				state.currentPitch = settledOrbit.pitch;
				state.currentDist = settledOrbit.dist;
				state.targetYaw = state.currentYaw;
				state.targetPitch = state.currentPitch;
				state.targetDist = state.currentDist;
				state.farJustEnteredFrames = 2;
				state.autoRotate = true;
			}
			state.transition = null;
			state.transitionLastPos = null;
		}
	}

	function updateExplore(dt: number) {
		if (state.exploreJustEnteredFrames > 0) {
			state.explorePos.copy(camera.position);
			const dir = new THREE.Vector3();
			camera.getWorldDirection(dir);
			state.exploreYaw = Math.atan2(-dir.x, -dir.z);
			state.explorePitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
			state.exploreJustEnteredFrames -= 1;
			for (const planet of state.planets) planet.rotation.y += dt * 0.25;
			return;
		}

		if (state.exploreEntryVelocity.lengthSq() > 1e-3) {
			state.moveVelocity.lerp(state.exploreEntryVelocity, 0.32);
			const entryDamp = Math.exp(-3.1 * dt);
			state.exploreEntryVelocity.multiplyScalar(entryDamp);
			if (state.exploreEntryVelocity.lengthSq() < 16) {
				state.exploreEntryVelocity.set(0, 0, 0);
			}
		}

		const forward = new THREE.Vector3(-Math.sin(state.exploreYaw), 0, -Math.cos(state.exploreYaw)).normalize();
		const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

		const moveInput = new THREE.Vector3();
		if (state.keys.KeyW) moveInput.add(forward);
		if (state.keys.KeyS) moveInput.sub(forward);
		if (state.keys.KeyD) moveInput.add(right);
		if (state.keys.KeyA) moveInput.sub(right);

		if (state.touch.enabled) {
			if (Math.abs(state.touch.moveY) > 0.05) {
				moveInput.addScaledVector(forward, -state.touch.moveY);
			}
			if (Math.abs(state.touch.moveX) > 0.05) {
				moveInput.addScaledVector(right, state.touch.moveX);
			}
		}

		const hasInput = moveInput.lengthSq() > 0;
		const isSprinting = state.sprinting || (state.touch.enabled && state.touch.sprintPressed);
		const baseSpeed = state.moveSpeed * (isSprinting ? state.sprintMultiplier : 1);
		const targetVelocity = new THREE.Vector3();
		if (hasInput) {
			moveInput.normalize();
			targetVelocity.copy(moveInput).multiplyScalar(baseSpeed);
		}

		const accel = hasInput ? state.moveAcceleration : state.moveDeceleration;
		const blend = 1 - Math.exp(-accel * dt);
		state.moveVelocity.lerp(targetVelocity, blend);

		state.explorePos.addScaledVector(state.moveVelocity, dt);

		camera.position.copy(state.explorePos);
		camera.rotation.order = 'YXZ';
		camera.rotation.y = state.exploreYaw;
		camera.rotation.x = state.explorePitch;
		camera.rotation.z = 0;

		for (const planet of state.planets) planet.rotation.y += dt * 0.25;
	}

	function updateArticleOrbit(dt: number) {
		const targetPlanet = state.articleOrbitTarget;
		if (!targetPlanet) {
			updateFar(dt);
			return;
		}

		state.articleOrbitYaw += dt * 0.03;
		const target = targetPlanet.position;
		const offset = camPositionFromOrbit(
			state.articleOrbitYaw,
			state.articleOrbitPitch,
			state.articleOrbitDist,
		);
		const desiredPos = target.clone().add(offset);
		const blend = 1 - Math.exp(-2.4 * dt);
		camera.position.lerp(desiredPos, blend);
		camera.lookAt(target);

		for (const planet of state.planets) planet.rotation.y += dt * 0.05;
	}

	function updateFar(dt: number) {
		if (state.farJustEnteredFrames > 0) {
			state.farJustEnteredFrames -= 1;
			camera.position.copy(state.explorePos);
			camera.lookAt(0, 0, 0);
			const frozenOrbit = cameraPositionToOrbit();
			state.currentYaw = frozenOrbit.yaw;
			state.currentPitch = frozenOrbit.pitch;
			state.currentDist = frozenOrbit.dist;
			state.targetYaw = state.currentYaw;
			state.targetPitch = state.currentPitch;
			state.targetDist = state.currentDist;
			return;
		}

		if (state.autoRotate) {
			const spin = dt * 0.14;
			state.currentYaw += spin;
			state.targetYaw = state.currentYaw;
		}

		const damp = 1 - Math.exp(-3.6 * dt);
		state.currentDist += (state.targetDist - state.currentDist) * damp;
		state.currentPitch += (state.targetPitch - state.currentPitch) * damp;
		state.currentYaw += normalizeAngle(state.targetYaw - state.currentYaw) * damp;

		const pos = camPositionFromOrbit(state.currentYaw, state.currentPitch, state.currentDist);
		camera.position.copy(pos);
		camera.lookAt(0, 0, 0);
	}

	return {
		resetInputState,
		releasePointerLock,
		setModeByPath,
		applyRouteState,
		queueRouteSync,
		updateTransition,
		updateExplore,
		updateArticleOrbit,
		updateFar,
	};
}
