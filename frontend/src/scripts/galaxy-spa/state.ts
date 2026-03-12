import type { GalaxyState } from './types';

export function createState(THREE: typeof import('three'), { PLANET_COLOR, PLANET_HOVER_COLOR }: { PLANET_COLOR: import('three').Color; PLANET_HOVER_COLOR: import('three').Color }): GalaxyState {
	return {
		mode: 'far',
		last: performance.now(),

		targetDist: 6200,
		targetPitch: 0.02,
		targetYaw: 0,
		currentDist: 6200,
		currentPitch: 0.02,
		currentYaw: 0,
		autoRotate: true,
		farJustEnteredFrames: 0,

		explorePos: new THREE.Vector3(0, 20, 860),
		exploreYaw: Math.PI,
		explorePitch: 0.02,
		exploreJustEnteredFrames: 0,
		pointerLocked: false,
		moveSpeed: 300,
		sprintMultiplier: 2.1,
		moveAcceleration: 10,
		moveDeceleration: 6,
		moveVelocity: new THREE.Vector3(),
		lookSpeed: 0.0022,
		sprinting: false,
		transitionLastPos: null,
		exploreEntryVelocity: new THREE.Vector3(),
		keys: {
			KeyW: false,
			KeyA: false,
			KeyS: false,
			KeyD: false,
		},
		touch: {
			enabled: 'ontouchstart' in window || navigator.maxTouchPoints > 0,
			moveX: 0,
			moveY: 0,
			lookActive: false,
			lookId: null,
			lookX: 0,
			lookY: 0,
			joystickId: null,
			enterPressed: false,
			sprintPressed: false,
		},

		articleOrbitTarget: null,
		articleOrbitYaw: 0,
		articleOrbitPitch: 0.14,
		articleOrbitDist: 145,

		transition: null,

		lastPath: window.location.pathname,
		routeSyncQueued: false,

		planets: [],
		planetLabels: new Map(),
		planetsSignature: '',
		hoverPlanet: null,
		mouseNdc: new THREE.Vector2(0, 0),
		aimNdc: new THREE.Vector2(0, 0),
		targetPlanetTitle: '',

		PLANET_COLOR,
		PLANET_HOVER_COLOR,
	};
}
