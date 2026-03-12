export {};

declare global {
	interface Window {
		THREE: typeof import('three');
		__GALAXY_BG__?: {
			setModeByPath: (pathname: string) => void;
			loadPlanets: () => void;
			rebind: () => void;
			queueRouteSync: () => void;
		};
		__BLOG_PLANETS__?: Array<{
			slug: string;
			title: string;
		}>;
		__astroNavigate?: (url: string) => Promise<void>;
	}
}

export interface BlogPlanet {
	slug: string;
	title: string;
}

export interface GalaxyState {
	mode: 'far' | 'explore' | 'article-orbit' | 'transition-to-explore' | 'transition-to-far';
	last: number;

	targetDist: number;
	targetPitch: number;
	targetYaw: number;
	currentDist: number;
	currentPitch: number;
	currentYaw: number;
	autoRotate: boolean;
	farJustEnteredFrames: number;

	explorePos: import('three').Vector3;
	exploreYaw: number;
	explorePitch: number;
	exploreJustEnteredFrames: number;
	pointerLocked: boolean;
	moveSpeed: number;
	sprintMultiplier: number;
	moveAcceleration: number;
	moveDeceleration: number;
	moveVelocity: import('three').Vector3;
	lookSpeed: number;
	sprinting: boolean;
	transitionLastPos: import('three').Vector3 | null;
	exploreEntryVelocity: import('three').Vector3;
	keys: Record<string, boolean>;
	touch: {
		enabled: boolean;
		moveX: number;
		moveY: number;
		lookActive: boolean;
		lookId: number | null;
		lookX: number;
		lookY: number;
		joystickId: number | null;
		enterPressed: boolean;
		sprintPressed: boolean;
	};

	articleOrbitTarget: import('three').Object3D | null;
	articleOrbitYaw: number;
	articleOrbitPitch: number;
	articleOrbitDist: number;

	transition: TransitionState | null;

	lastPath: string;
	routeSyncQueued: boolean;

	planets: import('three').Object3D[];
	planetLabels: Map<import('three').Object3D, HTMLElement>;
	planetsSignature: string;
	hoverPlanet: import('three').Object3D | null;
	mouseNdc: import('three').Vector2;
	aimNdc: import('three').Vector2;
	targetPlanetTitle: string;

	PLANET_COLOR: import('three').Color;
	PLANET_HOVER_COLOR: import('three').Color;
}

export interface TransitionState {
	t: number;
	duration: number;
	startDist: number;
	endDist: number;
	startYaw: number;
	endYaw: number;
	startPitch: number;
	endPitch: number;
	startPos: import('three').Vector3 | null;
	startQuat: import('three').Quaternion | null;
	useLookSlerp: boolean;
	_spinRate?: number;
	type: 'to-explore' | 'to-far';
}
