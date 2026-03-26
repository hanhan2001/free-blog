/**
 * GalaxyScene - 场景管理类
 * 负责 Three.js 场景、渲染器、DOM 元素初始化
 */

import * as THREE from 'three';
import type { GalaxyState } from '../types';
import { STAR_COUNT, GALAXY_R, GALAXY_HALF_H, RNG_SEED } from './constants';

export class GalaxyScene {
	public scene: THREE.Scene;
	public camera: THREE.PerspectiveCamera;
	public renderer: THREE.WebGLRenderer;
	public raycaster: THREE.Raycaster;
	public planetsGroup: THREE.Group;
	public galaxyGroup: THREE.Group;

	private root: HTMLElement;
	private canvas: HTMLCanvasElement;
	private crosshairEl: HTMLElement | null;
	private targetLabelEl: HTMLElement | null;

	private rng: () => number;

	constructor() {

		this.scene = new THREE.Scene();
		this.scene.background = new THREE.Color('#212121');

		this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 14000);
		this.camera.rotation.order = 'YXZ';

		this.renderer = new THREE.WebGLRenderer({
			canvas: this.createCanvas(),
			antialias: true,
			alpha: false,
			powerPreference: 'high-performance',
		});

		this.raycaster = new THREE.Raycaster();
		this.planetsGroup = new THREE.Group();
		this.galaxyGroup = new THREE.Group();

		this.galaxyGroup.add(this.planetsGroup);
		this.scene.add(this.galaxyGroup);

		// DOM 元素
		this.root = this.createRoot();
		this.canvas = this.renderer.domElement;
		this.crosshairEl = null;
		this.targetLabelEl = null;
		this.ensureDomElements();

		// 随机数生成器
		this.rng = this.createRandom();
	}

	private createRoot(): HTMLElement {
		let root = document.getElementById('global-galaxy-bg');

		if (!root) {
			root = document.createElement('div');
			root.id = 'global-galaxy-bg';
			document.body.insertBefore(root, document.body.firstChild);
		}

		return root;
	}

	private createCanvas(): HTMLCanvasElement {
		let canvas = document.getElementById('global-galaxy-canvas') as HTMLCanvasElement;

		if (!canvas) {
			canvas = document.createElement('canvas');
			canvas.id = 'global-galaxy-canvas';
			canvas.tabIndex = -1;
		}

		return canvas;
	}

	public ensureDomElements(): {
		root: HTMLElement;
		canvas: HTMLCanvasElement;
		crosshairEl: HTMLElement | null;
		targetLabelEl: HTMLElement | null;
		rebind: () => void;
	} {
		this.crosshairEl = document.getElementById('galaxy-crosshair');
		this.targetLabelEl = document.getElementById('galaxy-target-label');

		if (!this.crosshairEl) {
			this.crosshairEl = document.createElement('div');
			this.crosshairEl.id = 'galaxy-crosshair';
			this.crosshairEl.setAttribute('aria-hidden', 'true');
			this.root.appendChild(this.crosshairEl);
		}

		if (!this.targetLabelEl) {
			this.targetLabelEl = document.createElement('div');
			this.targetLabelEl.id = 'galaxy-target-label';
			this.targetLabelEl.setAttribute('aria-live', 'polite');
			this.targetLabelEl.setAttribute('aria-atomic', 'true');
			this.root.appendChild(this.targetLabelEl);
		}

		if (this.canvas.parentElement !== this.root)
			this.root.appendChild(this.canvas);

		const rebind = () => {
			if (document.body.contains(this.root))
				return;
			document.body.insertBefore(this.root, document.body.firstChild);
		};

		return {
			root: this.root,
			canvas: this.canvas,
			crosshairEl: this.crosshairEl,
			targetLabelEl: this.targetLabelEl,
			rebind,
		};
	}

	public setupRenderer(): void {
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

		if (THREE.SRGBColorSpace)
			this.renderer.outputColorSpace = THREE.SRGBColorSpace;
	}

	public resize(): void {
		const w = window.innerWidth;
		const h = window.innerHeight;

		this.camera.aspect = w / h;
		this.camera.updateProjectionMatrix();
		this.renderer.setSize(w, h, false);
	}

	public rebind(): void {
		this.ensureDomElements();
	}

	public getRandom(): () => number {
		return this.rng;
	}

	private createRandom(): () => number {
		let t = RNG_SEED >>> 0;
		return () => {
			t += 0x6d2b79f5;
			let r = Math.imul(t ^ (t >>> 15), t | 1);
			r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
			return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
		};
	}

	public addStars(random: () => number): void {
		const positions = new Float32Array(STAR_COUNT * 3);
		const colors = new Float32Array(STAR_COUNT * 3);

		for (let i = 0; i < STAR_COUNT; i++) {
			const p = this.pointInGalaxy(i, STAR_COUNT, random, 2);
			positions[i * 3] = p.x;
			positions[i * 3 + 1] = p.y;
			positions[i * 3 + 2] = p.z;

			const v = 0.62 + random() * 0.38;
			colors[i * 3] = v;
			colors[i * 3 + 1] = v;
			colors[i * 3 + 2] = v;
		}

		const geo = new THREE.BufferGeometry();
		geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
		geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

		const mat = new THREE.PointsMaterial({
			size: 2.1,
			sizeAttenuation: true,
			vertexColors: true,
			transparent: true,
			opacity: 0.74,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
		});

		this.scene.add(new THREE.Points(geo, mat));
	}

	private randn(random: () => number): number {
		let u = 0;
		let v = 0;
		while (!u) u = random();
		while (!v) v = random();
		return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
	}

	private pointInGalaxy(i: number, total: number, random: () => number, armCount = 2) {
		const arm = i % armCount;
		const t = i / Math.max(1, total - 1);
		const r = (0.12 + Math.pow(t, 0.72) * 0.88) * GALAXY_R;
		const base = r * 0.006 + (arm / armCount) * Math.PI * 2;
		const theta = base + this.randn(random) * (0.16 + (r / GALAXY_R) * 0.28);
		const spread = 20 + r * 0.028;

		return {
			x: Math.cos(theta) * r + this.randn(random) * spread,
			z: Math.sin(theta) * r + this.randn(random) * spread,
			y: this.randn(random) * (GALAXY_HALF_H * (1 - r / GALAXY_R) + 22),
		};
	}
}