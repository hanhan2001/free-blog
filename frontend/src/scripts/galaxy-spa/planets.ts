import { PLANET_SELECT_RANGE } from './constants';
import type { GalaxyState } from './types';

export function createPlanetSystem(
	THREE: typeof import('three'),
	{ state, scene, camera, planetsGroup, root, canvas, crosshairEl, targetLabelEl, raycaster }: {
		state: GalaxyState;
		scene: THREE.Scene;
		camera: THREE.PerspectiveCamera;
		planetsGroup: THREE.Group;
		root: HTMLElement;
		canvas: HTMLCanvasElement;
		crosshairEl: HTMLElement | null;
		targetLabelEl: HTMLElement | null;
		raycaster: THREE.Raycaster;
	}
) {
	function createPlanetHaloTexture() {
		const c = document.createElement('canvas');
		c.width = 256;
		c.height = 256;
		const ctx = c.getContext('2d');
		if (!ctx) return null;

		const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
		g.addColorStop(0, 'rgba(135,190,255,1)');
		g.addColorStop(0.32, 'rgba(112,170,255,0.78)');
		g.addColorStop(0.62, 'rgba(86,142,235,0.38)');
		g.addColorStop(1, 'rgba(62,108,196,0)');
		ctx.fillStyle = g;
		ctx.beginPath();
		ctx.arc(128, 128, 128, 0, Math.PI * 2);
		ctx.fill();

		const tex = new THREE.CanvasTexture(c);
		if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
		return tex;
	}

	const planetHaloTexture = createPlanetHaloTexture();
	raycaster.far = PLANET_SELECT_RANGE;
	scene.add(planetsGroup);

	function createPlanetMesh({ index, slug, title }: { index: number; slug: string; title: string }) {
		const ring = 320 + index * 95;
		const angle = index * 0.83 + (index % 2) * 0.2;
		const y = ((index % 6) - 3) * 10;
		const radius = 11 + (index % 4) * 2.5;

		const geom = new THREE.SphereGeometry(radius, 20, 20);
		const mat = new THREE.MeshBasicMaterial({ color: state.PLANET_COLOR.clone() });
		const mesh = new THREE.Mesh(geom, mat);
		mesh.position.set(Math.cos(angle) * ring, y, Math.sin(angle) * ring);

		const haloBaseScale = radius * 4.2;
		let halo: THREE.Sprite | null = null;
		if (planetHaloTexture) {
			halo = new THREE.Sprite(
				new THREE.SpriteMaterial({
					map: planetHaloTexture,
					transparent: true,
					opacity: 0.95,
					depthWrite: false,
					blending: THREE.AdditiveBlending,
				}),
			);
			halo.scale.set(haloBaseScale, haloBaseScale, 1);
			mesh.add(halo);
		}

		mesh.userData = {
			title,
			slug,
			href: `/blog/${slug}/`,
			baseScale: 1,
			halo,
			haloBaseScale,
			haloBaseOpacity: 0.95,
			hoverAmount: 0,
		};
		return mesh;
	}

	function clearPlanets() {
		for (const mesh of state.planets) {
			mesh.traverse((obj) => {
				if (obj.material?.dispose) obj.material.dispose();
				if (obj.geometry?.dispose) obj.geometry.dispose();
			});
			planetsGroup.remove(mesh);
		}

		for (const label of state.planetLabels.values()) label.remove();
		state.planetLabels.clear();

		state.planets = [];
		state.planetsSignature = '';
		state.hoverPlanet = null;
	}

	function loadPlanets() {
		const data = Array.isArray(window.__BLOG_PLANETS__) ? window.__BLOG_PLANETS__ : [];
		const signature = data.map((p) => `${p.slug}|${p.title || ''}`).join('||');
		if (signature === state.planetsSignature && state.planets.length === data.length) return;

		clearPlanets();
		for (let i = 0; i < data.length; i++) {
			const post = data[i];
			const title = post.title || `post-${i + 1}`;
			const mesh = createPlanetMesh({ index: i, slug: post.slug, title });
			planetsGroup.add(mesh);
			state.planets.push(mesh);

			const label = document.createElement('div');
			label.className = 'galaxy-planet-label';
			label.textContent = title;
			label.style.opacity = '0';
			root.appendChild(label);
			state.planetLabels.set(mesh, label);
		}
		state.planetsSignature = signature;
	}

	function updatePlanetHover(dt: number) {
		if (state.mode !== 'explore' || state.planets.length === 0) {
			state.hoverPlanet = null;
			state.targetPlanetTitle = '';
			canvas.style.cursor = 'default';
			if (crosshairEl) crosshairEl.classList.remove('is-active');
			if (targetLabelEl) {
				targetLabelEl.textContent = '';
				targetLabelEl.classList.remove('is-visible');
			}
			for (const planet of state.planets) {
				const prev = planet.userData.hoverAmount || 0;
				const blend = 1 - Math.exp(-11 * Math.max(0.001, dt || 0.016));
				const next = prev + (0 - prev) * blend;
				planet.userData.hoverAmount = next;
				const scale = (planet.userData.baseScale || 1) * (1 + next * 0.15);
				planet.scale.setScalar(scale);
				if (planet.material?.color) {
					planet.material.color.lerpColors(state.PLANET_COLOR, state.PLANET_HOVER_COLOR, next * 0.82);
				}
				const halo = planet.userData.halo;
				if (halo) {
					const haloScale = (planet.userData.haloBaseScale || 1) * (1 + next * 0.28);
					halo.scale.set(haloScale, haloScale, 1);
					halo.material.opacity = (planet.userData.haloBaseOpacity || 0.95) + next * 0.3;
				}
			}
			return;
		}

		const useCenterAim = state.pointerLocked || (state.touch?.enabled && state.mode === 'explore');
		if (crosshairEl) crosshairEl.classList.toggle('is-active', useCenterAim);

		const aim = useCenterAim ? state.aimNdc : state.mouseNdc;
		raycaster.far = useCenterAim ? PLANET_SELECT_RANGE : Infinity;
		raycaster.setFromCamera(aim, camera);
		const hits = raycaster.intersectObjects(state.planets, false);
		const hit = hits[0]?.object || null;

		state.hoverPlanet = hit;
		if (state.hoverPlanet) {
			state.targetPlanetTitle = state.hoverPlanet.userData?.title || '';
			if (!state.pointerLocked) canvas.style.cursor = 'pointer';
		} else {
			state.targetPlanetTitle = '';
			if (!state.pointerLocked) canvas.style.cursor = 'default';
		}

		const blend = 1 - Math.exp(-11 * Math.max(0.001, dt || 0.016));
		for (const planet of state.planets) {
			const target = planet === hit ? 1 : 0;
			const prev = planet.userData.hoverAmount || 0;
			const next = prev + (target - prev) * blend;
			planet.userData.hoverAmount = next;

			const scale = (planet.userData.baseScale || 1) * (1 + next * 0.15);
			planet.scale.setScalar(scale);
			if (planet.material?.color) {
				planet.material.color.lerpColors(state.PLANET_COLOR, state.PLANET_HOVER_COLOR, next * 0.82);
			}

			const halo = planet.userData.halo;
			if (halo) {
				const haloScale = (planet.userData.haloBaseScale || 1) * (1 + next * 0.28);
				halo.scale.set(haloScale, haloScale, 1);
				halo.material.opacity = (planet.userData.haloBaseOpacity || 0.95) + next * 0.3;
			}
		}

		if (targetLabelEl) {
			if (useCenterAim && state.targetPlanetTitle) {
				targetLabelEl.textContent = `可进入：${state.targetPlanetTitle}`;
				targetLabelEl.classList.add('is-visible');
			} else {
				targetLabelEl.textContent = '';
				targetLabelEl.classList.remove('is-visible');
			}
		}
	}

	function updatePlanetLabels() {
		for (const [planet, label] of state.planetLabels.entries()) {
			if (state.mode !== 'explore') {
				label.style.opacity = '0';
				continue;
			}

			const dist = camera.position.distanceTo(planet.position);
			if (dist > PLANET_SELECT_RANGE) {
				label.style.opacity = '0';
				continue;
			}

			const projected = planet.position.clone().project(camera);
			if (projected.z < -1 || projected.z > 1) {
				label.style.opacity = '0';
				continue;
			}

			const screenX = (projected.x * 0.5 + 0.5) * window.innerWidth;
			const screenY = (-projected.y * 0.5 + 0.5) * window.innerHeight;
			label.style.left = `${screenX}px`;
			label.style.top = `${screenY - 18}px`;

			const proximity = Math.max(0, 1 - dist / PLANET_SELECT_RANGE);
			const alpha = 0.2 + proximity * 0.8;
			label.style.opacity = alpha.toFixed(3);
		}
	}

	return {
		loadPlanets,
		clearPlanets,
		updatePlanetHover,
		updatePlanetLabels,
	};
}
