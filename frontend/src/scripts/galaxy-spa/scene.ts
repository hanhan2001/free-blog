import { STAR_COUNT, GALAXY_R, GALAXY_HALF_H } from './constants';

export function initScene(THREE: typeof import('three'), canvas: HTMLCanvasElement) {
	const scene = new THREE.Scene();
	scene.background = new THREE.Color('#212121');

	const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 14000);
	camera.rotation.order = 'YXZ';

	const renderer = new THREE.WebGLRenderer({
		canvas,
		antialias: true,
		alpha: false,
		powerPreference: 'high-performance',
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
	if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

	const raycaster = new THREE.Raycaster();
	const planetsGroup = new THREE.Group();
	scene.add(planetsGroup);

	return { scene, camera, renderer, raycaster, planetsGroup };
}

function randn(random: () => number): number {
	let u = 0;
	let v = 0;
	while (!u) u = random();
	while (!v) v = random();
	return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function pointInGalaxy(i: number, total: number, random: () => number, armCount = 2) {
	const arm = i % armCount;
	const t = i / Math.max(1, total - 1);
	const r = (0.12 + Math.pow(t, 0.72) * 0.88) * GALAXY_R;
	const base = r * 0.006 + (arm / armCount) * Math.PI * 2;
	const theta = base + randn(random) * (0.16 + (r / GALAXY_R) * 0.28);
	const spread = 20 + r * 0.028;
	return {
		x: Math.cos(theta) * r + randn(random) * spread,
		z: Math.sin(theta) * r + randn(random) * spread,
		y: randn(random) * (GALAXY_HALF_H * (1 - r / GALAXY_R) + 22),
	};
}

export function addStars(THREE: typeof import('three'), scene: THREE.Scene, random: () => number) {
	const positions = new Float32Array(STAR_COUNT * 3);
	const colors = new Float32Array(STAR_COUNT * 3);
	for (let i = 0; i < STAR_COUNT; i++) {
		const p = pointInGalaxy(i, STAR_COUNT, random, 2);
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
	scene.add(new THREE.Points(geo, mat));
}

export function resizeRenderer(camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer) {
	const w = window.innerWidth;
	const h = window.innerHeight;
	camera.aspect = w / h;
	camera.updateProjectionMatrix();
	renderer.setSize(w, h, false);
}
