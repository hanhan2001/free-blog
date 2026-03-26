/**
 * GalaxyStateManager - 状态管理类
 * 管理银河系引擎的所有状态
 */

import * as THREE from 'three';
import type { GalaxyState } from '../types';

export class GalaxyStateManager {
	private state: GalaxyState;

	constructor({ planetColor, planetHoverColor }: { planetColor: string; planetHoverColor: string }) {
		const isHome = window.location.pathname === '/' || window.location.pathname === '';
		const planetColorValue = new THREE.Color(planetColor || '#69a6ff');
		const planetHoverColorValue = new THREE.Color(planetHoverColor || '#9fd0ff');

		this.state = {
			mode: 'far',
			pageState: isHome ? 'home' : 'blog',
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
			touch: this.initTouchState(),

			articleOrbitTarget: null,
			articleOrbitYaw: 0,
			articleOrbitPitch: 0.14,
			articleOrbitDist: 145,

			lastPath: window.location.pathname,
			routeSyncQueued: false,

			planets: [],
			planetLabels: new Map(),
			planetsSignature: '',
			hoverPlanet: null,
			mouseNdc: new THREE.Vector2(0, 0),
			aimNdc: new THREE.Vector2(0, 0),
			targetPlanetTitle: '',

			PLANET_COLOR: planetColorValue,
			PLANET_HOVER_COLOR: planetHoverColorValue,
		};
	}

	private initTouchState() {
		const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
		return {
			enabled: isTouchDevice,
			moveX: 0,
			moveY: 0,
			lookActive: false,
			lookId: null,
			lookX: 0,
			lookY: 0,
			joystickId: null,
			enterPressed: false,
			sprintPressed: false,
		};
	}

	public getState(): GalaxyState {
		return this.state;
	}

	public getLastTime(): number {
		return this.state.last;
	}

	public setLastTime(time: number): void {
		this.state.last = time;
	}

	public getMode(): string {
		return this.state.mode;
	}

	public setMode(mode: string): void {
		this.state.mode = mode as GalaxyState['mode'];
	}

	public getPageState(): string {
		return this.state.pageState;
	}

	public setPageState(pageState: 'home' | 'blog' | 'article'): void {
		this.state.pageState = pageState;
	}

	public isAutoRotate(): boolean {
		return this.state.autoRotate;
	}

	public setAutoRotate(value: boolean): void {
		this.state.autoRotate = value;
	}

	public getKeys(): Record<string, boolean> {
		return this.state.keys;
	}

	public setKey(key: string, value: boolean): void {
		this.state.keys[key] = value;
	}

	public isSprinting(): boolean {
		return this.state.sprinting;
	}

	public setSprinting(value: boolean): void {
		this.state.sprinting = value;
	}

	public isPointerLocked(): boolean {
		return this.state.pointerLocked;
	}

	public setPointerLocked(value: boolean): void {
		this.state.pointerLocked = value;
	}

	public getTouchState() {
		return this.state.touch;
	}

	public getMoveVelocity() {
		return this.state.moveVelocity;
	}

	public getExplorePos() {
		return this.state.explorePos;
	}

	public getPlanets() {
		return this.state.planets;
	}

	public setPlanets(planets: THREE.Object3D[]): void {
		this.state.planets = planets;
	}

	public getHoverPlanet(): THREE.Object3D | null {
		return this.state.hoverPlanet;
	}

	public setHoverPlanet(planet: THREE.Object3D | null): void {
		this.state.hoverPlanet = planet;
	}

	public getPlanetLabels(): Map<THREE.Object3D, HTMLElement> {
		return this.state.planetLabels;
	}

	public getMouseNdc(): THREE.Vector2 {
		return this.state.mouseNdc;
	}

	public setMouseNdc(x: number, y: number): void {
		this.state.mouseNdc.set(x, y);
	}

	public getAimNdc(): THREE.Vector2 {
		return this.state.aimNdc;
	}

	public setAimNdc(x: number, y: number): void {
		this.state.aimNdc.set(x, y);
	}

	public getTargetPlanetTitle(): string {
		return this.state.targetPlanetTitle;
	}

	public setTargetPlanetTitle(title: string): void {
		this.state.targetPlanetTitle = title;
	}

	public getPlanetColor(): THREE.Color {
		return this.state.PLANET_COLOR;
	}

	public getPlanetHoverColor(): THREE.Color {
		return this.state.PLANET_HOVER_COLOR;
	}

	public getCurrentDist(): number {
		return this.state.currentDist;
	}

	public setCurrentDist(dist: number): void {
		this.state.currentDist = dist;
	}

	public getCurrentYaw(): number {
		return this.state.currentYaw;
	}

	public setCurrentYaw(yaw: number): void {
		this.state.currentYaw = yaw;
	}

	public getCurrentPitch(): number {
		return this.state.currentPitch;
	}

	public setCurrentPitch(pitch: number): void {
		this.state.currentPitch = pitch;
	}

	public getExploreYaw(): number {
		return this.state.exploreYaw;
	}

	public setExploreYaw(yaw: number): void {
		this.state.exploreYaw = yaw;
	}

	public getExplorePitch(): number {
		return this.state.explorePitch;
	}

	public setExplorePitch(pitch: number): void {
		this.state.explorePitch = pitch;
	}

	public copyExplorePos(pos: THREE.Vector3): void {
		this.state.explorePos.copy(pos);
	}
}