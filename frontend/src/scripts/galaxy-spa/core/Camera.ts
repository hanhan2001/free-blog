/**
 * GalaxyCameraController - 摄像机控制类
 * 负责摄像机过渡动画和位置控制
 */

import * as THREE from 'three';
import { GalaxyStateManager } from './State';
import { HOME_DIST, BLOG_DIST } from './constants';

export interface CameraTransitionSettings {
	duration?: number;
	keepRotating?: boolean;
	rotateToOrigin?: boolean;
}

export interface CameraPositionSettings {
	duration?: number;
}

export class GalaxyCameraController {
	private state: GalaxyStateManager;
	private camera: THREE.PerspectiveCamera;

	// 过渡状态
	private transitionProgress = 0;
	private transitionDuration = 2.0;
	private isTransitioning = false;
	private transitionMode: 'orbit' | 'position' = 'orbit';

	// 球坐标模式变量
	private startDist = 0;
	private startYaw = 0;
	private startPitch = 0;
	private targetDist = 0;
	private targetYaw = 0;
	private targetPitch = 0;
	private keepRotating = false;
	private rotateToOrigin = false;

	// 位置模式变量
	private startPos: THREE.Vector3;
	private targetPos: THREE.Vector3;

	// 旋转速度（与 Home 默认旋转速度一致）
	private readonly ROTATE_SPEED = 0.35;

	constructor(state: GalaxyStateManager, camera: THREE.PerspectiveCamera) {
		this.state = state;
		this.camera = camera;

		// 初始化摄像机位置
		this.camera.position.set(HOME_DIST, 0, 0);
		this.camera.lookAt(0, 0, 0);

		this.startPos = new THREE.Vector3();
		this.targetPos = new THREE.Vector3();
	}

	public update(dt: number): void {
		if (!this.isTransitioning)
			return;

		this.transitionProgress += dt / this.transitionDuration;
		const p = Math.min(1, this.transitionProgress);
		
		// 过渡结束，不再更新位置
		if (p >= 1) {
			this.isTransitioning = false;
			this.keepRotating = false;
			this.rotateToOrigin = false;
			// 注意：不再在这里设置 state，由 Modes.ts 的 updateTransition 统一处理
			// 避免重复设置导致摄像头跳动
			return;
		}

		const easedP = this.easeOutExpo(p);

		if (this.transitionMode === 'orbit')
			this.updateOrbitTransition(p, easedP, dt);
		else
			this.updatePositionTransition(easedP);
	}

	public setTransition(dist: number, settings: CameraTransitionSettings = {}): void {
		const { duration = 2.0, keepRotating: keep = false, rotateToOrigin: rotate = false } = settings;

		// 使用摄像机当前的实际位置，而不是 state 中的位置
		// 这样可以确保 Blog → Home 时从正确的位置开始过渡
		const startPos = this.camera.position.clone();
		
		// 获取当前球坐标
		const currentDist = startPos.length();
		const currentYaw = Math.atan2(startPos.x, startPos.z);
		const currentPitch = Math.asin(Math.max(-1, Math.min(1, startPos.y / currentDist)));

		// 记录起始状态
		this.startDist = currentDist;
		this.startYaw = currentYaw;
		this.startPitch = currentPitch;

		// 目标状态
		this.targetDist = dist;
		this.targetPitch = 0.02;      // 稍微向上一点
		this.targetYaw = 0;           // Blog → Home 时，目标是 yaw = 0

		// 过渡选项
		this.keepRotating = keep;
		this.rotateToOrigin = rotate;
		this.transitionMode = 'orbit';

		// 开始过渡
		this.transitionDuration = duration;
		this.transitionProgress = 0;
		this.isTransitioning = true;
	}

	/**
	 * 规范化角度到 [-π, π] 范围
	 */
	private normalizeAngle(angle: number): number {
		while (angle > Math.PI) angle -= Math.PI * 2;
		while (angle < -Math.PI) angle += Math.PI * 2;
		return angle;
	}

	public setPosition(position: { x: number; y: number; z: number }, settings: CameraPositionSettings = {}): void {
		const { duration = 1.8 } = settings;

		this.state.copyExplorePos(this.camera.position);

		this.startPos.copy(this.camera.position);
		this.targetPos.set(position.x, position.y, position.z);

		this.transitionMode = 'position';
		this.transitionDuration = duration;
		this.transitionProgress = 0;
		this.isTransitioning = true;
	}

	public goToExplore(): void {
		// Home → Blog：保持旋转效果，使用 easeOutExpo 惯性过渡
		this.setTransition(BLOG_DIST, { duration: 3.0, keepRotating: true });
		this.state.setMode('transition-to-explore');
		this.state.setAutoRotate(true);
	}

	public goToHome(): void {
		// Blog → Home：从当前位置开始，逐渐过渡到 Home 视角
		// 保持旋转效果，让过渡更加平滑
		this.setTransition(HOME_DIST, { duration: 3.5, rotateToOrigin: true });
		this.state.setMode('transition-to-far');
		this.state.setAutoRotate(true);
	}

	public isMoving(): boolean {
		return this.isTransitioning;
	}

	public stop(): void {
		this.isTransitioning = false;
		this.keepRotating = false;
		this.rotateToOrigin = false;
	}

	/**
	 * easeOutExpo - 指数缓出函数，带有惯性效果
	 * 用于 Home → Blog 过渡，使结束更加生动
	 */
	private easeOutExpo(t: number): number {
		return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
	}

	/**
	 * easeInOutExpo - 指数缓入缓出函数
	 * 用于 Home → Blog 旋转，让旋转在中间快、两端慢
	 */
	private easeInOutExpo(t: number): number {
		if (t === 0 || t === 1) return t;
		return t < 0.5
			? Math.pow(2, 20 * t - 10) / 2
			: (2 - Math.pow(2, -20 * t + 10)) / 2;
	}

	/**
	 * easeOutCubic - 三次缓出函数
	 * 用于 Blog → Home 过渡
	 */
	private easeOutCubic(t: number): number {
		return 1 - Math.pow(1 - t, 3);
	}

	/**
	 * easeInOutCubic - 三次缓入缓出函数
	 */
	private easeInOutCubic(t: number): number {
		return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
	}

	private updateOrbitTransition(p: number, easedP: number, dt: number): void {
		let currentYaw: number;
		let currentPitch: number;

		// 始终插值距离（使用 easeOutExpo 惯性效果）
		const dist = this.startDist + (this.targetDist - this.startDist) * easedP;

		if (this.keepRotating) {
			// Home → Blog：使用与距离相同的非线性缓动
			// 这样当过渡结束时（完全停止移动），旋转也同时完全停止
			// 旋转角度使用 easeOutExpo，让旋转在后期有减速效果
			const rotateEasedP = this.easeOutExpo(p);
			const maxRotateAngle = Math.PI / 2; // 最大旋转约 90 度
			currentYaw = this.startYaw + maxRotateAngle * rotateEasedP; // 向右旋转
			currentPitch = this.startPitch + (this.targetPitch - this.startPitch) * easedP;
		} else if (this.rotateToOrigin) {
			// Blog → Home：过渡过程中持续向右旋转
			// 使用与距离相同的非线性缓动
			const rotateAngle = this.ROTATE_SPEED * this.transitionDuration * easedP;
			currentYaw = this.startYaw + rotateAngle; // 向右持续旋转
			currentPitch = this.startPitch + (this.targetPitch - this.startPitch) * easedP;
		} else {
			// 静态过渡（直接使用起始值）
			currentYaw = this.startYaw;
			currentPitch = this.startPitch;
		}

		const cp = Math.cos(currentPitch);
		this.camera.position.x = Math.sin(currentYaw) * cp * dist;
		this.camera.position.y = Math.sin(currentPitch) * dist;
		this.camera.position.z = Math.cos(currentYaw) * cp * dist;

		// 始终看向星系中心 (0, 0, 0)
		this.camera.lookAt(0, 0, 0);
	}

	private updatePositionTransition(easedP: number): void {
		this.camera.position.lerpVectors(this.startPos, this.targetPos, easedP);
	}
}
