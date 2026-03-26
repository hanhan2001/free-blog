/**
 * GalaxyPlanets - 星球系统类
 * 负责创建、管理星球和标签
 */

import * as THREE from 'three';
import { PLANET_SELECT_RANGE } from '../core/constants';
import type { GalaxyStateManager } from '../core/State';
import type { GalaxyScene } from '../core/Scene';

export class GalaxyPlanets {
	private state: GalaxyStateManager;
	private scene: GalaxyScene;
	private camera: THREE.PerspectiveCamera;
	private root: HTMLElement;
	private canvas: HTMLCanvasElement;
	private crosshairEl: HTMLElement | null;
	private targetLabelEl: HTMLElement | null;
	private planetHaloTexture: THREE.CanvasTexture | null;

	constructor(
		state: GalaxyStateManager,
		scene: GalaxyScene,
		camera: THREE.PerspectiveCamera
	) {
		this.state = state;
		this.scene = scene;
		this.camera = camera;

		const dom = this.scene.ensureDomElements();
		this.root = dom.root;
		this.canvas = dom.canvas;
		this.crosshairEl = dom.crosshairEl;
		this.targetLabelEl = dom.targetLabelEl;

		this.planetHaloTexture = this.createHaloTexture();
		this.scene.raycaster.far = PLANET_SELECT_RANGE;
	}

	private createHaloTexture(): THREE.CanvasTexture | null {
		const c = document.createElement('canvas');
		c.width = 256;
		c.height = 256;

		const ctx = c.getContext('2d');
		if (!ctx)
			return null;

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
		if (THREE.SRGBColorSpace)
			tex.colorSpace = THREE.SRGBColorSpace;

		return tex;
	}

	public loadPlanets(): void {
		const data = Array.isArray(window.__BLOG_PLANETS__) ? window.__BLOG_PLANETS__ : [];
		const signature = data.map((p) => `${p.slug}|${p.title || ''}`).join('||');

		if (signature === this.state.getState().planetsSignature && this.state.getPlanets().length === data.length)
			return;

		this.clearPlanets();

		for (let i = 0; i < data.length; i++) {
			const post = data[i];
			const title = post.title || `post-${i + 1}`;
			const mesh = this.createPlanetMesh({ index: i, slug: post.slug, title });

			this.scene.planetsGroup.add(mesh);
			this.state.getPlanets().push(mesh);

			// 创建标签
			const label = document.createElement('div');
			label.className = 'galaxy-planet-label';
			label.textContent = title;
			label.style.opacity = '0';
			this.root.appendChild(label);
			this.state.getPlanetLabels().set(mesh, label);
		}

		const currentState = this.state.getState();
		currentState.planetsSignature = signature;
	}

	private createPlanetMesh({ index, slug, title }: { index: number; slug: string; title: string }): THREE.Mesh {
		const ring = 320 + index * 95;
		const angle = index * 0.83 + (index % 2) * 0.2;
		const y = ((index % 6) - 3) * 10;
		const radius = 11 + (index % 4) * 2.5;

		const geom = new THREE.SphereGeometry(radius, 48, 48);
		const mat = new THREE.MeshBasicMaterial({ color: this.state.getPlanetColor().clone() });
		const mesh = new THREE.Mesh(geom, mat);
		mesh.position.set(Math.cos(angle) * ring, y, Math.sin(angle) * ring);

		// 光晕
		const haloBaseScale = radius * 4.2;
		let halo: THREE.Sprite | null = null;

		if (this.planetHaloTexture) {
			halo = new THREE.Sprite(
				new THREE.SpriteMaterial({
					map: this.planetHaloTexture,
					transparent: true,
					opacity: 0.95,
					depthWrite: false,
					depthTest: false,
					blending: THREE.AdditiveBlending,
				})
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

	public clearPlanets(): void {
		const planets = this.state.getPlanets();

		for (const mesh of planets) {
			mesh.traverse((obj) => {
				if (obj.material?.dispose)
					obj.material.dispose();
				if (obj.geometry?.dispose)
					obj.geometry.dispose();
			});
			this.scene.planetsGroup.remove(mesh);
		}

		const labels = this.state.getPlanetLabels();
		for (const label of labels.values())
			label.remove();
		labels.clear();

		planets.length = 0;

		const currentState = this.state.getState();
		currentState.planetsSignature = '';
		currentState.hoverPlanet = null;
	}

	public update(dt: number): void {
		this.updateHover(dt);
		this.updateLabels();
	}

	private updateHover(dt: number): void {
		const currentState = this.state.getState();

		if (currentState.mode !== 'explore' || currentState.planets.length === 0) {
			this.state.setHoverPlanet(null);
			this.state.setTargetPlanetTitle('');
			this.canvas.style.cursor = 'default';

			if (this.crosshairEl)
				this.crosshairEl.classList.remove('is-active');

			if (this.targetLabelEl) {
				this.targetLabelEl.textContent = '';
				this.targetLabelEl.classList.remove('is-visible');
			}

			// 重置所有星球
			for (const planet of currentState.planets)
				this.updatePlanetVisuals(planet, 0, dt);

			return;
		}

		const useCenterAim = currentState.pointerLocked || (currentState.touch?.enabled && currentState.mode === 'explore');

		if (this.crosshairEl)
			this.crosshairEl.classList.toggle('is-active', useCenterAim);

		const aim = useCenterAim ? currentState.aimNdc : currentState.mouseNdc;
		this.scene.raycaster.far = useCenterAim ? PLANET_SELECT_RANGE : Infinity;
		this.scene.raycaster.setFromCamera(aim, this.camera);

		const hits = this.scene.raycaster.intersectObjects(currentState.planets, false);
		const hit = hits[0]?.object || null;

		this.state.setHoverPlanet(hit);

		if (hit) {
			this.state.setTargetPlanetTitle(hit.userData?.title || '');
			if (!currentState.pointerLocked)
				this.canvas.style.cursor = 'pointer';
		} else {
			this.state.setTargetPlanetTitle('');
			if (!currentState.pointerLocked)
				this.canvas.style.cursor = 'default';
		}

		const blend = 1 - Math.exp(-11 * Math.max(0.001, dt || 0.016));

		for (const planet of currentState.planets) {
			const target = planet === hit ? 1 : 0;
			const next = (planet.userData.hoverAmount || 0) + (target - (planet.userData.hoverAmount || 0)) * blend;
			planet.userData.hoverAmount = next;
			this.updatePlanetVisuals(planet, next, dt);
		}

		// 更新目标标签
		if (this.targetLabelEl) {
			if (useCenterAim && this.state.getTargetPlanetTitle()) {
				this.targetLabelEl.textContent = `可进入：${this.state.getTargetPlanetTitle()}`;
				this.targetLabelEl.classList.add('is-visible');
			} else {
				this.targetLabelEl.textContent = '';
				this.targetLabelEl.classList.remove('is-visible');
			}
		}
	}

	private updatePlanetVisuals(planet: THREE.Mesh, hoverAmount: number, dt: number): void {
		const scale = (planet.userData.baseScale || 1) * (1 + hoverAmount * 0.15);
		planet.scale.setScalar(scale);

		if (planet.material?.color) {
			planet.material.color.lerpColors(
				this.state.getPlanetColor(),
				this.state.getPlanetHoverColor(),
				hoverAmount * 0.82
			);
		}

		const halo = planet.userData.halo as THREE.Sprite | undefined;
		if (halo) {
			const haloScale = (planet.userData.haloBaseScale || 1) * (1 + hoverAmount * 0.28);
			halo.scale.set(haloScale, haloScale, 1);
			halo.material.opacity = (planet.userData.haloBaseOpacity || 0.95) + hoverAmount * 0.3;
		}
	}

	private updateLabels(): void {
		const labels = this.state.getPlanetLabels();
		const currentState = this.state.getState();

		for (const [planet, label] of labels.entries()) {
			if (currentState.mode !== 'explore') {
				label.style.opacity = '0';
				continue;
			}

			const dist = this.camera.position.distanceTo(planet.position);

			if (dist > PLANET_SELECT_RANGE) {
				label.style.opacity = '0';
				continue;
			}

			const projected = planet.position.clone().project(this.camera);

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

	public dispose(): void {
		this.clearPlanets();
	}
}