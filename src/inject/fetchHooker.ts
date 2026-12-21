export const UNCHANGED = Symbol("unchanged response");
export type Hook = {
	match: ((...args: Parameters<typeof window.fetch>) => boolean) | string;
	handler: (result: any, url: string, responseClone: Response) => any;
	mutator?: boolean;
};

export default {
	requestObservers: new Set<(url: string, input: RequestInfo | URL, init?: RequestInit) => void>(),
	initializedWindow: undefined as Window | undefined,
	hooks: {} as Record<string, Hook>,
	addHook(name: string, hook: Hook) {
		localStorage.setItem("YTTweak-EnableFetchHooker", "1");
		this.hooks[name] = hook;
	},

	init() {
		if (this.initializedWindow === window) return;
		const originalFetch = window.fetch;

		Object.defineProperty(window, "fetch", {
			value: async (...args: Parameters<typeof window.fetch>) => {
				let url: string | undefined;
				try {
					const input = args[0];
					url = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url;
					if (url) for (const observe of this.requestObservers) observe(url, input, args[1]);
				} catch (error) {
					console.warn("Unable to read fetch URL for hooks:", error);
				}

				const matchedHooks = Object.values(this.hooks).filter((v) => {
					try {
						if (typeof v.match === "function") return v.match(...args);
						return typeof url === "string" && url.includes(v.match);
					} catch (error) {
						console.warn("Unable to match fetch hook:", error);
						return false;
					}
				});
				if (matchedHooks.length === 0 || typeof url !== "string") return originalFetch.apply(window, args);

				const response = await originalFetch.apply(window, args);
				if (!response.ok) return response;
				try {
					const responseClone = response.clone();

					if (!matchedHooks.some((v) => v.mutator)) {
						void responseClone
							.json()
							.then(async (result) => {
								for (const hook of matchedHooks) {
									try {
										await hook.handler(result, url, responseClone);
									} catch (error) {
										console.warn("Unable to run fetch observer:", error);
									}
								}
							})
							.catch((error) => console.warn("Unable to read fetch response for observers:", error));

						return response;
					}
					let data = await responseClone.json();
					let modified = false;
					for (const hook of matchedHooks) {
						if (hook.mutator) {
							const result = await hook.handler(data, url, responseClone);
							if (result === UNCHANGED) continue;
							data = result;
							modified = true;
						} else {
							await hook.handler(data, url, responseClone);
						}
					}

					if (!modified) return response;
					const body = JSON.stringify(data);
					if (body === undefined) throw new Error("Fetch hook returned no JSON response");
					const headers = new Headers(response.headers);
					headers.delete("content-length");
					headers.delete("content-encoding");
					const rewritten = new Response(body, {
						status: response.status,
						statusText: response.statusText,
						headers,
					});
					// A constructed Response and its native clones lack the original network metadata.
					const { url: responseUrl, redirected, type } = response;
					function preserveMetadata(copy: Response): Response {
						return Object.defineProperties(copy, {
							url: { value: responseUrl, configurable: true },
							redirected: { value: redirected, configurable: true },
							type: { value: type, configurable: true },
							clone: {
								value(this: Response) {
									return preserveMetadata(Response.prototype.clone.call(this));
								},
								configurable: true,
								writable: true,
							},
						});
					}
					return preserveMetadata(rewritten);
				} catch (error) {
					console.warn("Unable to transform fetch response:", error);
					return response;
				}
			},
			// Other extensions such as SponsorBlock wrap the previous fetch during document_start.
			writable: true,
			configurable: true,
			enumerable: true,
		});
		this.initializedWindow = window;
	},
};
