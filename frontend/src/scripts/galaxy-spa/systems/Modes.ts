/**
 * GalaxyModes - 模式控制类
 * 管理 far、explore、article-orbit 三种模式及其切换
 */

import * as THREE from 'three';
import { GalaxyStateManager } from '../core/State';
import { GalaxyCameraController } from '../core/Camera';
import { GalaxyScene } from '../core/Scene';
import { GalaxyPlanets } from './Planets';

export class GalaxyModes {
	private state: GalaxyStateManager;
	private scene: GalaxyScene;
	private cameraCtrl: GalaxyCameraController;
	private planets: GalaxyPlanets;
	private root: HTMLElement;
	private canvas: HTMLCanvasElement;
	private onLoadPlanets: () => void;

	constructor(
		state: GalaxyStateManager,
		scene: GalaxyScene,
		cameraCtrl: GalaxyCameraController,
		planets: GalaxyPlanets
	) {
		this.state = state;
		this.scene = scene;
		this.cameraCtrl = cameraCtrl;
		this.planets = planets;

		const dom = this.scene.ensureDomElements();
		this.root = dom.root;
		this.canvas = dom.canvas;

		this.onLoadPlanets = () => this.planets.loadPlanets();
	}

	public applyRouteState(): void {
		this.onLoadPlanets();
		const path = window.location.pathname;
		const currentState = this.state.getState();

		if (path !== currentState.lastPath)
			currentState.lastPath = path;

		this.setModeByPath(path);
	}

	public queueRouteSync(): void {
		const currentState = this.state.getState();

		if (currentState.routeSyncQueued)
			return;

		currentState.routeSyncQueued = true;
		requestAnimationFrame(() => {
			currentState.routeSyncQueued = false;
			this.applyRouteState();
		});
	}

	public getQueueRouteSync(): () => void {
		return () => this.queueRouteSync();
	}

	public setModeByPath(pathname: string): void {
		const isBlog = this.isBlogExplorePath(pathname);
		const isArticle = this.isBlogArticlePath(pathname);
		const isHome = !isBlog && !isArticle;

		const prevPageState = this.state.getPageState();
		let targetPageState: 'home' | 'blog' | 'article' = 'home';

		if (isBlog || isArticle) {
			// Article 也使用 Blog 探索模式
			targetPageState = 'blog';
		}

		if (isBlog) {
			const mode = this.state.getMode();
			if (mode !== 'explore' && mode !== 'transition-to-explore')
				this.enterExploreMode(prevPageState);
		} else if (isArticle) {
			// Article 暂时使用 Blog 探索模式，不使用 Article 环绕模式
			const mode = this.state.getMode();
			if (mode !== 'explore' && mode !== 'transition-to-explore')
				this.enterExploreMode(prevPageState);
		} else {
			const mode = this.state.getMode();
			if (mode !== 'far' && mode !== 'transition-to-far')
				this.enterFarMode(prevPageState);
		}

		this.state.setPageState(targetPageState);
	}

	public update(dt: number): void {
		const mode = this.state.getMode();

		if (mode === 'transition-to-explore' || mode === 'transition-to-far')
			this.updateTransition(dt);
		else if (mode === 'explore')
			this.updateExplore(dt);
		else
			this.updateFar(dt);
	}

	private updateTransition(dt: number): void {
		if (this.cameraCtrl.isMoving()) {
			const currentState = this.state.getState();

			if (currentState.mode === 'transition-to-explore') {
				if (currentState.transitionLastPos) {
					const frameVel = this.scene.camera.position
						.clone()
						.sub(currentState.transitionLastPos)
						.multiplyScalar(1 / Math.max(0.0001, dt));
					currentState.exploreEntryVelocity.lerp(frameVel, 0.6);
				}
				currentState.transitionLastPos = this.scene.camera.position.clone();
			}
			return;
		}

		// 过渡结束
		const currentState = this.state.getState();

		if (currentState.mode === 'transition-to-explore') {
			this.state.setMode('explore');
			currentState.exploreJustEnteredFrames = 3;
			this.root.style.pointerEvents = 'auto';
			this.canvas.focus();
		} else {
			this.state.setMode('far');
			// 使用位置而不是朝向来计算 yaw/pitch/dist
			// 这样可以避免过渡结束后摄像头跳动
			const settledOrbit = this.cameraPositionToOrbit(this.scene.camera.position);
			this.state.setCurrentYaw(settledOrbit.yaw);
			this.state.setCurrentPitch(settledOrbit.pitch);
			this.state.setCurrentDist(settledOrbit.dist);
			// 同时设置 targetDist，避免 updateFar 中的阻尼过渡继续改变 dist
			currentState.targetDist = settledOrbit.dist;
			currentState.targetPitch = settledOrbit.pitch;
			// 设置 farJustEnteredFrames = 5，让 updateFar 前 5 帧使用当前位置
			// 这样可以给 Camera.ts 的过渡完全结束的时间
			currentState.farJustEnteredFrames = 5;
			// 保持旋转效果，不需要停止
			this.state.setAutoRotate(true);
		}
	}

	private updateExplore(dt: number): void {
		const currentState = this.state.getState();

		if (currentState.exploreJustEnteredFrames > 0) {
			this.state.copyExplorePos(this.scene.camera.position);
			const dir = new THREE.Vector3();
			this.scene.camera.getWorldDirection(dir);
			this.state.setExploreYaw(Math.atan2(-dir.x, -dir.z));
			this.state.setExplorePitch(Math.asin(Math.max(-1, Math.min(1, dir.y))));
			currentState.exploreJustEnteredFrames -= 1;

			for (const planet of currentState.planets)
				planet.rotation.y += dt * 0.25;

			return;
		}

		// 处理入口速度
		if (currentState.exploreEntryVelocity.lengthSq() > 1e-3) {
			currentState.moveVelocity.lerp(currentState.exploreEntryVelocity, 0.32);
			const entryDamp = Math.exp(-3.1 * dt);
			currentState.exploreEntryVelocity.multiplyScalar(entryDamp);

			if (currentState.exploreEntryVelocity.lengthSq() < 16)
				currentState.exploreEntryVelocity.set(0, 0, 0);
		}

		// 计算移动方向
		const forward = new THREE.Vector3(-Math.sin(currentState.exploreYaw), 0, -Math.cos(currentState.exploreYaw)).normalize();
		const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

		const moveInput = new THREE.Vector3();
		const keys = this.state.getKeys();

		if (keys.KeyW) moveInput.add(forward);
		if (keys.KeyS) moveInput.sub(forward);
		if (keys.KeyD) moveInput.add(right);
		if (keys.KeyA) moveInput.sub(right);

		// 触摸输入
		const touchState = this.state.getTouchState();
		if (touchState.enabled) {
			if (Math.abs(touchState.moveY) > 0.05)
				moveInput.addScaledVector(forward, -touchState.moveY);
			if (Math.abs(touchState.moveX) > 0.05)
				moveInput.addScaledVector(right, touchState.moveX);
		}

		const hasInput = moveInput.lengthSq() > 0;
		const isSprinting = this.state.isSprinting() || (touchState.enabled && touchState.sprintPressed);
		const baseSpeed = 300 * (isSprinting ? 2.1 : 1);

		const targetVelocity = new THREE.Vector3();
		if (hasInput) {
			moveInput.normalize();
			targetVelocity.copy(moveInput).multiplyScalar(baseSpeed);
		}

		const accel = hasInput ? 10 : 6;
		const blend = 1 - Math.exp(-accel * dt);
		currentState.moveVelocity.lerp(targetVelocity, blend);

		this.state.getExplorePos().addScaledVector(currentState.moveVelocity, dt);
		this.scene.camera.position.copy(this.state.getExplorePos());
		this.scene.camera.rotation.order = 'YXZ';
		this.scene.camera.rotation.y = currentState.exploreYaw;
		this.scene.camera.rotation.x = currentState.explorePitch;
		this.scene.camera.rotation.z = 0;

		for (const planet of currentState.planets)
			planet.rotation.y += dt * 0.25;
	}

	private updateArticleOrbit(dt: number): void {
		const currentState = this.state.getState();
		const targetPlanet = currentState.articleOrbitTarget;

		if (!targetPlanet) {
			this.updateFar(dt);
			return;
		}

		currentState.articleOrbitYaw += dt * 0.03;
		const target = targetPlanet.position;

		const offset = this.camPositionFromOrbit(
			currentState.articleOrbitYaw,
			currentState.articleOrbitPitch,
			currentState.articleOrbitDist,
		);

		const desiredPos = target.clone().add(offset);
		const blend = 1 - Math.exp(-2.4 * dt);
		this.scene.camera.position.lerp(desiredPos, blend);
		this.scene.camera.lookAt(target);

		for (const planet of currentState.planets)
			planet.rotation.y += dt * 0.05;
	}

	private updateFar(dt: number): void {
		const currentState = this.state.getState();

		if (currentState.farJustEnteredFrames > 0) {
			currentState.farJustEnteredFrames -= 1;
			// 修复：使用当前 camera 的实际位置来设置状态，而不是重置为 explorePos
			// 这样可以避免过渡结束后摄像头跳动
			const frozenOrbit = this.cameraPositionToOrbit(this.scene.camera.position);
			this.state.setCurrentYaw(frozenOrbit.yaw);
			this.state.setCurrentPitch(frozenOrbit.pitch);
			this.state.setCurrentDist(frozenOrbit.dist);
			// 同步 explorePos 与当前 camera 位置
			this.state.copyExplorePos(this.scene.camera.position);
			// 最后一帧结束后开启 autoRotate
			if (currentState.farJustEnteredFrames === 0) {
				this.state.setAutoRotate(true);
			}
			// 修复：直接返回，不进行任何位置计算，保持 camera 位置不变
			return;
		}

		if (this.state.isAutoRotate()) {
			const spin = dt * 0.35;
			const newYaw = this.state.getCurrentYaw() + spin;
			this.state.setCurrentYaw(newYaw);
		}

		// 修复：当 dist 已经接近目标值时，不再进行阻尼过渡，避免跳动
		// 只有当距离目标值较远时才进行平滑
		const distDiff = Math.abs(currentState.currentDist - currentState.targetDist);
		if (distDiff > 10) {
			const damp = 1 - Math.exp(-3.6 * dt);
			this.state.setCurrentDist(currentState.currentDist + (currentState.targetDist - currentState.currentDist) * damp);
		} else {
			this.state.setCurrentDist(currentState.targetDist);
		}

		// 同样对 pitch 进行处理
		const pitchDiff = Math.abs(currentState.currentPitch - currentState.targetPitch);
		if (pitchDiff > 0.001) {
			const damp = 1 - Math.exp(-3.6 * dt);
			this.state.setCurrentPitch(currentState.currentPitch + (currentState.targetPitch - currentState.currentPitch) * damp);
		} else {
			this.state.setCurrentPitch(currentState.targetPitch);
		}

		const pos = this.camPositionFromOrbit(this.state.getCurrentYaw(), this.state.getCurrentPitch(), this.state.getCurrentDist());
		this.scene.camera.position.copy(pos);
		this.scene.camera.lookAt(0, 0, 0);
	}

	private enterExploreMode(prevPageState: 'home' | 'blog' | 'article'): void {
		// 先同步当前相机位置到 state
		this.state.copyExplorePos(this.scene.camera.position);
		const dir = new THREE.Vector3();
		this.scene.camera.getWorldDirection(dir);
		this.state.setExploreYaw(Math.atan2(-dir.x, -dir.z));
		this.state.setExplorePitch(Math.asin(Math.max(-1, Math.min(1, dir.y))));
		
		this.cameraCtrl.stop();
		this.cameraCtrl.goToExplore();
		this.state.setMode('transition-to-explore');
		this.root.style.pointerEvents = 'none';
		this.scene.planetsGroup.visible = true;
		this.resetInputState();
		this.releasePointerLock();
	}

	private enterArticleOrbitMode(pathname: string, prevPageState: 'home' | 'blog' | 'article'): void {
		this.cameraCtrl.stop();

		const targetPlanet = this.findPlanetByPath(pathname);
		if (!targetPlanet) {
			this.enterFarMode(prevPageState);
			return;
		}

		const currentState = this.state.getState();
		const target = targetPlanet.position;
		const rel = this.scene.camera.position.clone().sub(target);
		const dist = Math.max(0.0001, rel.length());

		currentState.articleOrbitTarget = targetPlanet;
		currentState.articleOrbitYaw = Math.atan2(rel.x, rel.z);
		currentState.articleOrbitPitch = Math.max(-0.42, Math.min(0.42, Math.asin(rel.y / dist) || 0.14));
		currentState.articleOrbitDist = Math.max(95, Math.min(210, dist));

		const dir = rel.clone().normalize();
		const orbitPos = target.clone().add(dir.multiplyScalar(currentState.articleOrbitDist));

		this.cameraCtrl.goToPlanet(orbitPos, currentState.articleOrbitDist);

		this.state.setMode('transition-to-article');
		this.state.setAutoRotate(false);
		this.root.style.pointerEvents = 'none';
		this.scene.planetsGroup.visible = true;
		this.resetInputState();
		this.releasePointerLock();
	}

	private enterFarMode(prevPageState: 'home' | 'blog' | 'article'): void {
		// 先同步当前相机位置
		this.state.copyExplorePos(this.scene.camera.position);
		
		this.cameraCtrl.stop();
		this.cameraCtrl.goToHome();
		this.state.setMode('transition-to-far');
		this.root.style.pointerEvents = 'none';
		this.resetInputState();
		this.releasePointerLock();
		this.scene.planetsGroup.visible = true;
	}

	private isBlogExplorePath(pathname: string): boolean {
		return pathname === '/blog' || pathname === '/blog/';
	}

	private isBlogArticlePath(pathname: string): boolean {
		return pathname.startsWith('/blog/') && !this.isBlogExplorePath(pathname);
	}

	private findPlanetByPath(pathname: string): THREE.Object3D | null {
		const raw = pathname.replace(/^\/blog\//, '').replace(/\/$/, '');
		if (!raw)
			return null;

		let decodedSlug = raw;
		try {
			decodedSlug = decodeURIComponent(raw);
		} catch {
			// keep original
		}

		const planets = this.state.getPlanets();
		return planets.find((planet) => planet.userData?.slug === decodedSlug) || null;
	}

	private camPositionFromOrbit(yaw: number, pitch: number, dist: number): THREE.Vector3 {
		const cp = Math.cos(pitch);
		return new THREE.Vector3(
			Math.sin(yaw) * cp * dist,
			Math.sin(pitch) * dist,
			Math.cos(yaw) * cp * dist,
		);
	}

	private cameraDirectionToYawPitch(): { yaw: number; pitch: number } {
		const dir = new THREE.Vector3();
		this.scene.camera.getWorldDirection(dir);
		return {
			yaw: Math.atan2(-dir.x, -dir.z),
			pitch: Math.asin(Math.max(-1, Math.min(1, dir.y))),
		};
	}

	private cameraPositionToOrbit(pos?: THREE.Vector3): { yaw: number; pitch: number; dist: number } {
		const position = pos || this.scene.camera.position;
		const dist = Math.max(0.0001, position.length());
		return {
			yaw: Math.atan2(position.x, position.z),
			pitch: Math.asin(Math.max(-1, Math.min(1, position.y / dist))),
			dist,
		};
	}

	private resetInputState(): void {
		const keys = this.state.getKeys();
		for (const key in keys)
			keys[key] = false;

		this.state.setSprinting(false);
		this.state.getMoveVelocity().set(0, 0, 0);
	}

	public releasePointerLock(): void {
		if (document.pointerLockElement === this.canvas)
			document.exitPointerLock?.();
	}
}