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

	function navigateTo(url) {
		if (!url) return;
		if (typeof window.__astroNavigate === 'function') {
			window.__astroNavigate(url).catch(() => {
				window.location.href = url;
			});
			return;
		}
		window.location.href = url;
	}

	function mulberry32(seed) {
		let t = seed >>> 0;
		return () => {
			t += 0x6d2b79f5;
			let r = Math.imul(t ^ (t >>> 15), t | 1);
			r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
			return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
		};
	}

	const rng = mulberry32(20260306);
	const random = () => rng();

	const state = {
		mode: 'far', // far | transition-to-explore | explore | transition-to-far
		last: performance.now(),

		// 远景参数（主页）
		targetDist: 3600,
		targetPitch: 0.02,
		targetYaw: 0,
		currentDist: 3600,
		currentPitch: 0.02,
		currentYaw: 0,
		autoRotate: true,
		farJustEnteredFrames: 0,

		// 探索参数（/blog）
		explorePos: new THREE.Vector3(0, 20, 560),
		exploreYaw: Math.PI,
		explorePitch: 0.02,
		exploreJustEnteredFrames: 0,
		pointerLocked: false,
		moveSpeed: 300,
		lookSpeed: 0.0022,
		keys: {
			KeyW: false,
			KeyA: false,
			KeyS: false,
			KeyD: false,
		},

		// 过渡状态
		transition: null,

		// 路由调度
		lastPath: window.location.pathname,
		routeSyncQueued: false,

		// 星球（文章）
		planets: [],
		planetsSignature: '',
		hoverPlanet: null,
		mouseNdc: new THREE.Vector2(0, 0),
	};

	let root = document.getElementById('global-galaxy-bg');
	let canvas = document.getElementById('global-galaxy-canvas');

	if (!root) {
		root = document.createElement('div');
		root.id = 'global-galaxy-bg';
	}

	if (!canvas) {
		canvas = document.createElement('canvas');
		canvas.id = 'global-galaxy-canvas';
		canvas.tabIndex = -1;
	}

	if (canvas.parentElement !== root) {
		root.appendChild(canvas);
	}

	function rebind() {
		if (!document.body) return;
		if (!document.body.contains(root)) {
			document.body.insertBefore(root, document.body.firstChild);
		}
	}
	rebind();

	const scene = new THREE.Scene();
	scene.background = new THREE.Color('#212121');

	const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 14000);
	const renderer = new THREE.WebGLRenderer({
		canvas,
		antialias: true,
		alpha: false,
		powerPreference: 'high-performance',
	});
	camera.rotation.order = 'YXZ';
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
	if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

	const STAR_COUNT = 2400;
	const GALAXY_R = 2800;
	const GALAXY_HALF_H = 220;

	const raycaster = new THREE.Raycaster();
	const planetsGroup = new THREE.Group();
	scene.add(planetsGroup);

	function randn() {
		let u = 0;
		let v = 0;
		while (!u) u = random();
		while (!v) v = random();
		return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
	}

	function pointInGalaxy(i, total, armCount = 2) {
		const arm = i % armCount;
		const t = i / Math.max(1, total - 1);
		const r = (0.12 + Math.pow(t, 0.72) * 0.88) * GALAXY_R;
		const base = r * 0.006 + (arm / armCount) * Math.PI * 2;
		const theta = base + randn() * (0.16 + (r / GALAXY_R) * 0.28);
		const spread = 20 + r * 0.028;
		return {
			x: Math.cos(theta) * r + randn() * spread,
			z: Math.sin(theta) * r + randn() * spread,
			y: randn() * (GALAXY_HALF_H * (1 - r / GALAXY_R) + 22),
		};
	}

	function addStars() {
		const positions = new Float32Array(STAR_COUNT * 3);
		const colors = new Float32Array(STAR_COUNT * 3);
		for (let i = 0; i < STAR_COUNT; i++) {
			const p = pointInGalaxy(i, STAR_COUNT, 2);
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
			size: 5,
			sizeAttenuation: true,
			vertexColors: true,
			transparent: true,
			opacity: 0.92,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
		});
		scene.add(new THREE.Points(geo, mat));
	}

	function createPlanetHaloTexture() {
		const c = document.createElement('canvas');
		c.width = 256;
		c.height = 256;
		const ctx = c.getContext('2d');
		if (!ctx) return null;

		const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
		g.addColorStop(0, 'rgba(155,195,255,0.55)');
		g.addColorStop(0.45, 'rgba(110,165,255,0.26)');
		g.addColorStop(1, 'rgba(80,140,255,0)');
		ctx.fillStyle = g;
		ctx.beginPath();
		ctx.arc(128, 128, 128, 0, Math.PI * 2);
		ctx.fill();

		const tex = new THREE.CanvasTexture(c);
		if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
		return tex;
	}

	const planetHaloTexture = createPlanetHaloTexture();

	function createPlanetMesh({ index, slug, title }) {
		const ring = 170 + index * 55;
		const angle = index * 0.83 + (index % 2) * 0.2;
		const y = ((index % 6) - 3) * 10;
		const radius = 14 + (index % 4) * 3;

		const geom = new THREE.SphereGeometry(radius, 20, 20);
		const mat = new THREE.MeshBasicMaterial({
			color: PLANET_COLOR.clone(),
		});
		const mesh = new THREE.Mesh(geom, mat);
		mesh.position.set(Math.cos(angle) * ring, y, Math.sin(angle) * ring);

		if (planetHaloTexture) {
			const halo = new THREE.Sprite(
				new THREE.SpriteMaterial({
					map: planetHaloTexture,
					transparent: true,
					opacity: 0.9,
					depthWrite: false,
					blending: THREE.AdditiveBlending,
				}),
			);
			halo.scale.set(radius * 4.2, radius * 4.2, 1);
			mesh.add(halo);
		}

		mesh.userData = { title, href: `/blog/${slug}/`, baseScale: 1 };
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
			const mesh = createPlanetMesh({ index: i, slug: post.slug, title: post.title || `post-${i + 1}` });
			planetsGroup.add(mesh);
			state.planets.push(mesh);
		}
		state.planetsSignature = signature;
	}

	function resize() {
		const w = window.innerWidth;
		const h = window.innerHeight;
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		renderer.setSize(w, h, false);
	}

	function resetInputState() {
		Object.keys(state.keys).forEach((code) => {
			state.keys[code] = false;
		});
	}

	function releasePointerLock() {
		if (document.pointerLockElement === canvas) document.exitPointerLock?.();
	}

	function isBlogExplorePath(pathname) {
		return pathname === '/blog' || pathname === '/blog/';
	}

	function camPositionFromOrbit(yaw, pitch, dist) {
		const cp = Math.cos(pitch);
		return new THREE.Vector3(
			Math.sin(yaw) * cp * dist,
			Math.sin(pitch) * dist,
			Math.cos(yaw) * cp * dist,
		);
	}

	function normalizeAngle(rad) {
		while (rad > Math.PI) rad -= Math.PI * 2;
		while (rad < -Math.PI) rad += Math.PI * 2;
		return rad;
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

	function easeInOutCubic(t) {
		return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
	}

	function easeInOutQuart(t) {
		return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
	}

	function enterExploreMode() {
		const { yaw, pitch } = cameraDirectionToYawPitch();
		const startPos = camera.position.clone();
		const radialDir = startPos.clone().normalize();
		const endPos = radialDir.multiplyScalar(560);

		state.transition = {
			t: 0,
			duration: 2.8,
			startPos,
			endPos,
			startYaw: yaw,
			endYaw: yaw,
			startPitch: pitch,
			endPitch: pitch,
			radiusZoomOnly: true,
			type: 'to-explore',
		};
		state.mode = 'transition-to-explore';
		state.autoRotate = false;
		root.style.pointerEvents = 'none';
		planetsGroup.visible = true;
		resetInputState();
		releasePointerLock();
	}

	function enterFarMode() {
		const orbitNow = cameraPositionToOrbit();
		const endYaw = orbitNow.yaw;
		const endPitch = state.targetPitch;
		const distNow = orbitNow.dist;
		const endDist = Math.max(state.targetDist, distNow);
		const endPos = camPositionFromOrbit(endYaw, endPitch, endDist);

		state.transition = {
			t: 0,
			duration: 2.1,
			startPos: camera.position.clone(),
			endPos,
			startYaw: endYaw,
			endYaw,
			startPitch: orbitNow.pitch,
			endPitch,
			endDist,
			type: 'to-far',
		};
		state.mode = 'transition-to-far';
		root.style.pointerEvents = 'none';
		resetInputState();
		releasePointerLock();
		planetsGroup.visible = true;
	}

	function setModeByPath(pathname) {
		if (isBlogExplorePath(pathname)) {
			if (state.mode !== 'explore' && state.mode !== 'transition-to-explore') enterExploreMode();
		} else {
			if (state.mode !== 'far' && state.mode !== 'transition-to-far') enterFarMode();
		}
	}

	function applyRouteState() {
		rebind();
		loadPlanets();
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

	function updateTransition(dt) {
		if (!state.transition) return;
		state.transition.t += dt / state.transition.duration;
		const p = Math.min(1, state.transition.t);
		const e = state.transition.type === 'to-explore' ? easeInOutCubic(p) : easeInOutQuart(p);

		camera.position.lerpVectors(state.transition.startPos, state.transition.endPos, e);

		const yawDelta = normalizeAngle(state.transition.endYaw - state.transition.startYaw);
		const yaw = state.transition.startYaw + yawDelta * e;
		const pitch = state.transition.startPitch + (state.transition.endPitch - state.transition.startPitch) * e;

		if (state.mode === 'transition-to-far') {
			camera.lookAt(0, 0, 0);
		} else {
			camera.rotation.order = 'YXZ';
			camera.rotation.y = yaw;
			camera.rotation.x = pitch;
			camera.rotation.z = 0;
		}

		if (p >= 1) {
			state.explorePos.copy(state.transition.endPos);
			state.exploreYaw = yaw;
			state.explorePitch = pitch;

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
		}
	}

	function updateExplore(dt) {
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

		const forward = new THREE.Vector3(-Math.sin(state.exploreYaw), 0, -Math.cos(state.exploreYaw)).normalize();
		const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

		const move = new THREE.Vector3();
		if (state.keys.KeyW) move.add(forward);
		if (state.keys.KeyS) move.sub(forward);
		if (state.keys.KeyD) move.add(right);
		if (state.keys.KeyA) move.sub(right);

		if (move.lengthSq() > 0) {
			move.normalize().multiplyScalar(state.moveSpeed * dt);
			state.explorePos.add(move);
		}

		camera.position.copy(state.explorePos);
		camera.rotation.order = 'YXZ';
		camera.rotation.y = state.exploreYaw;
		camera.rotation.x = state.explorePitch;
		camera.rotation.z = 0;

		for (const planet of state.planets) planet.rotation.y += dt * 0.25;
	}

	function updateFar(dt) {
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
			const spin = dt * 0.075;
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

	function updatePlanetHover() {
		if (state.mode !== 'explore' || state.pointerLocked || state.planets.length === 0) {
			if (state.hoverPlanet) {
				state.hoverPlanet.scale.setScalar(state.hoverPlanet.userData.baseScale || 1);
				state.hoverPlanet = null;
				canvas.style.cursor = 'default';
			}
			return;
		}

		raycaster.setFromCamera(state.mouseNdc, camera);
		const hits = raycaster.intersectObjects(state.planets, false);
		const hit = hits[0]?.object || null;

		if (state.hoverPlanet && state.hoverPlanet !== hit) {
			state.hoverPlanet.scale.setScalar(state.hoverPlanet.userData.baseScale || 1);
		}

		state.hoverPlanet = hit;
		if (state.hoverPlanet) {
			state.hoverPlanet.scale.setScalar((state.hoverPlanet.userData.baseScale || 1) * 1.15);
			canvas.style.cursor = 'pointer';
		} else {
			canvas.style.cursor = 'default';
		}
	}

	function tick(now) {
		rebind();
		const dt = Math.min(0.033, (now - state.last) / 1000);
		state.last = now;

		if (state.mode === 'transition-to-explore' || state.mode === 'transition-to-far') {
			updateTransition(dt);
		} else if (state.mode === 'explore') {
			updateExplore(dt);
		} else {
			updateFar(dt);
		}

		updatePlanetHover();
		renderer.render(scene, camera);
		requestAnimationFrame(tick);
	}

	canvas.addEventListener('mousemove', (ev) => {
		if (state.pointerLocked) return;
		const rect = canvas.getBoundingClientRect();
		state.mouseNdc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
	});

	canvas.addEventListener('click', () => {
		if (state.mode !== 'explore') return;
		if (!state.pointerLocked && state.hoverPlanet?.userData?.href) {
			navigateTo(state.hoverPlanet.userData.href);
			return;
		}
		if (!state.pointerLocked) canvas.requestPointerLock?.();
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
		if (ev.code in state.keys) {
			state.keys[ev.code] = true;
			ev.preventDefault();
		}
		if (ev.code === 'Escape' && state.pointerLocked) releasePointerLock();
	});

	window.addEventListener('keyup', (ev) => {
		if (ev.code in state.keys) state.keys[ev.code] = false;
	});

	window.addEventListener('blur', resetInputState);
	window.addEventListener('resize', resize);
	window.addEventListener('blog-planets-updated', queueRouteSync);
	document.addEventListener('astro:page-load', queueRouteSync);
	window.addEventListener('popstate', queueRouteSync);

	addStars();

	resize();
	applyRouteState();
	requestAnimationFrame(tick);

	window.__GALAXY_BG__ = { setModeByPath, loadPlanets, rebind, queueRouteSync };
})();
