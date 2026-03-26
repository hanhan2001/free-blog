/**
 * Galaxy - 银河系 3D 引擎主类
 * 类似 THREE 的类风格模块化
 */
import type { GalaxyOptions } from './types';
import { GalaxyScene } from './core/Scene';
import { GalaxyStateManager } from './core/State';
import { GalaxyCameraController } from './core/Camera';
import { GalaxyPlanets } from './systems/Planets';
import { GalaxyModes } from './systems/Modes';
import { GalaxyInput } from './systems/Input';

export class Galaxy {
	// 核心模块
	private scene: any;
	private state: any;
	private camera: any;
	private planets: any;
	private modes: any;
	private input: any;

	// 渲染循环
	private animationId: number | null = null;

	constructor(options: GalaxyOptions = {}) {
		this.scene = new GalaxyScene();
		this.state = new GalaxyStateManager({
			planetColor: options.planetColor || '#69a6ff',
			planetHoverColor: options.planetHoverColor || '#9fd0ff',
		});
		this.camera = new GalaxyCameraController(this.state, this.scene.camera);
		this.planets = new GalaxyPlanets(this.state, this.scene, this.camera.camera);
		this.modes = new GalaxyModes(this.state, this.scene, this.camera, this.planets);
		this.input = new GalaxyInput(this.state, this.modes, this.scene.canvas);

		this.init();
	}

	private init(): void {
		const dom = this.scene.ensureDomElements();

		this.scene.setupRenderer();
		this.scene.addStars(this.scene.getRandom());
		this.scene.resize();

		this.modes.applyRouteState();
		this.planets.loadPlanets();

		this.startRenderLoop();
		this.setupResizeHandler();
		this.setupInputHandlers(dom.rebind);

		this.exposeToWindow();
	}

	private startRenderLoop(): void {
		const tick = (now: number) => {
			this.update(now);
			this.scene.renderer.render(this.scene.scene, this.scene.camera);
			this.animationId = requestAnimationFrame(tick);
		};

		this.animationId = requestAnimationFrame(tick);
	}

	private update(now: number): void {
		const dt = Math.min(0.033, (now - this.state.getLastTime()) / 1000);
		this.state.setLastTime(now);

		this.camera.update(dt);
		this.modes.update(dt);
		this.planets.update(dt);
	}

	private setupResizeHandler(): void {
		window.addEventListener('resize', () => this.scene.resize());
	}

	private setupInputHandlers(rebind: () => void): void {
		const queueRouteSync = () => this.modes.queueRouteSync();
		this.input.setup(rebind, queueRouteSync);
	}

	private exposeToWindow(): void {
		window.__GALAXY_BG__ = {
			setModeByPath: (pathname: string) => this.modes.setModeByPath(pathname),
			loadPlanets: () => this.planets.loadPlanets(),
			rebind: () => this.scene.rebind(),
			queueRouteSync: () => this.modes.queueRouteSync(),
		};
	}

	// 公开方法
	public dispose(): void {
		if (this.animationId) {
			cancelAnimationFrame(this.animationId);
			this.animationId = null;
		}
		this.input.dispose();
		this.planets.dispose();
	}
}

// 导出静态常量和工具
export * from './core/index';
export * from './systems/index';
export * from './types';