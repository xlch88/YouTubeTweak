import DefaultConfig, { type Config } from "../defaultConfig";
import { mergeSettings } from "../util/settings";
import { createLogger } from "../logger";
import wirelessRedstone from "./wirelessRedstone";
import type { MetronomeLabels } from "./types";
const logger = createLogger("config");

const pending = new Map<keyof Config, Partial<Config>>();

export default {
	config: { ...DefaultConfig },
	memory: {},
	filterReveal: "",
	translateLyrics: "",
	retryTranslation: "",
	musicSpeed: "",
	musicGain: "",
	pitchLabel: "",
	metronome: null as MetronomeLabels | null,
	onUpdate: null as null | ((data: any) => void),

	init() {
		return new Promise((resolve, reject) => {
			wirelessRedstone.handlers.configUpdate = (data: {
				settings?: {
					oldValue?: Partial<Config>;
					newValue?: Partial<Config>;
				};
				memory?: {
					oldValue: Record<string, any>;
					newValue: Record<string, any>;
				};
			}) => {
				logger.log("config update:", data);

				if (data.settings) {
					const oldValue = this.config;
					const newValue = mergeSettings(data.settings.newValue);
					// Keep newer local edits while applying unrelated updates from other tabs.
					let changed = false;
					for (const key of Object.keys(newValue) as (keyof Config)[]) {
						const patch = pending.get(key);
						if (patch && JSON.stringify(patch[key]) === JSON.stringify(newValue[key])) pending.delete(key);
						if (
							pending.has(key) ||
							(typeof newValue[key] === "object" && JSON.stringify(oldValue[key]) === JSON.stringify(newValue[key]))
						)
							Reflect.set(newValue, key, oldValue[key]);
						else if (newValue[key] !== oldValue[key]) changed = true;
					}
					this.config = newValue;
					data.settings = changed ? { oldValue, newValue } : undefined;
				}
				if (data.memory) {
					this.memory = { ...this.memory, ...data.memory.newValue };
				}

				if (data.settings || data.memory) this.onUpdate?.(data);
			};
			const request = (attempt: number) => {
				const timeout = setTimeout(() => {
					if (id) delete wirelessRedstone.callbackStack[id];
					if (attempt < 3) request(attempt + 1);
					else reject(new Error("Configuration bridge timed out"));
				}, 3000);
				const id = wirelessRedstone.send(
					"getConfig",
					["settings", "memory"],
					(result: {
						settings: Partial<Config>;
						memory: Record<string, any>;
						filterReveal: string;
						musicSpeed: string;
						musicGain: string;
						pitchLabel: string;
						metronome: MetronomeLabels;
						translateLyrics: string;
						retryTranslation: string;
					}) => {
						if (!result || typeof result !== "object") return;
						clearTimeout(timeout);
						this.filterReveal = result.filterReveal;
						this.translateLyrics = result.translateLyrics;
						this.retryTranslation = result.retryTranslation;
						this.musicSpeed = result.musicSpeed;
						this.musicGain = result.musicGain;
						this.pitchLabel = result.pitchLabel;
						this.metronome = result.metronome;
						this.config = mergeSettings(result.settings);
						this.memory = result.memory ?? {};

						resolve(this.config);
					},
				);
			};
			request(1);
		});
	},
	get<K extends keyof Config>(key: K, defaultValue?: Config[K]): Config[K] {
		return this.config[key] ?? defaultValue;
	},
	getAll() {
		return this.config;
	},
	set<K extends keyof Config>(key: K, value: Config[K]) {
		logger.log(`set setting : ${key} ->`, value);
		this.setMany({ [key]: value });
	},
	setMany(values: Partial<Config>) {
		this.config = { ...this.config, ...values };
		const keys = Object.keys(values) as (keyof Config)[];
		for (const key of keys) pending.set(key, values);
		wirelessRedstone.send("setConfig", { settings: values }, (saved) => {
			for (const key of keys) {
				if (pending.get(key) === values) pending.delete(key);
			}
			if (!saved) {
				wirelessRedstone.send("getConfig", ["settings"], (data) => {
					wirelessRedstone.handlers.configUpdate({ settings: { newValue: data.settings } }, () => {});
				});
			}
		});
	},
};
