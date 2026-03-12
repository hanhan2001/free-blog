import { PLANET_SELECT_RANGE, RNG_SEED } from './constants.js';
import { mulberry32 } from './utils.js';
import { ensureDomElements } from './dom.js';
import { createState } from './state.js';
import { initScene, addStars, resizeRenderer } from './scene.js';
import { createPlanetSystem } from './planets.js';
import { createModeController } from './modes.js';
import { setupInputHandlers } from './input.js';

(() => {
	if (!window.THREE) {
		console.error('[galaxy-spa] THREE not loaded');
		return;
	}

	if (window.__GALAXY_BG__?.queueRouteSync) {
		window.__GALAXY_BG__.queueRouteSync();
		return;
	}

	const THREE = window.THREE;
	const PLANET_COLOR = new THREE.Color('#69a6ff');
	const PLANET_HOVER_COLOR = new THREE.Color('#9fd0ff');

	const { root, canvas, crosshairEl, targetLabelEl, rebind } = ensureDomElements();
	const state = createState(THREE, { PLANET_COLOR, PLANET_HOVER_COLOR });

	const { scene, camera, renderer, raycaster, planetsGroup } = initScene(THREE, canvas);
	raycaster.far = PLANET_SELECT_RANGE;

	const rng = mulberry32(RNG_SEED);
	const random = () => rng();

	const planets = createPlanetSystem(THREE, {
		state,
		scene,
		camera,
		planetsGroup,
		root,
		canvas,
		crosshairEl,
		targetLabelEl,
		raycaster,
	});

	const modeCtrl = createModeController(THREE, {
		state,
		camera,
		canvas,
		root,
		planetsGroup,
		onLoadPlanets: () => {
			rebind();
			planets.loadPlanets();
		},
	});

	const queueRouteSync = () => modeCtrl.queueRouteSync();

	setupInputHandlers({
		state,
		camera,
		canvas,
		modeCtrl,
		queueRouteSync,
	});

	window.addEventListener('resize', () => resizeRenderer(camera, renderer));

	addStars(THREE, scene, random);
	resizeRenderer(camera, renderer);
	modeCtrl.applyRouteState();

	function tick(now) {
		rebind();
		const dt = Math.min(0.033, (now - state.last) / 1000);
		state.last = now;

		if (state.mode === 'transition-to-explore' || state.mode === 'transition-to-far') {
			modeCtrl.updateTransition(dt);
		} else if (state.mode === 'explore') {
			modeCtrl.updateExplore(dt);
		} else if (state.mode === 'article-orbit') {
			modeCtrl.updateArticleOrbit(dt);
		} else {
			modeCtrl.updateFar(dt);
		}

		planets.updatePlanetHover(dt);
		planets.updatePlanetLabels();
		renderer.render(scene, camera);
		requestAnimationFrame(tick);
	}

	requestAnimationFrame(tick);

	window.__GALAXY_BG__ = {
		setModeByPath: modeCtrl.setModeByPath,
		loadPlanets: planets.loadPlanets,
		rebind,
		queueRouteSync,
	};
})();
