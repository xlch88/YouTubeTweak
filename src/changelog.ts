const messages = {
	"zh-CN": {
		locale: "zh-CN", loading: "正在加载更新日志…", error: "暂时无法加载更新日志。", retry: "重试", more: "加载更多", empty: "暂无更新记录。",
		groups: { added: "新增", updated: "更新", changed: "调整", fixed: "修复", removed: "移除", deprecated: "弃用", security: "安全" },
	},
	en: {
		locale: "en-US", loading: "Loading releases…", error: "Couldn’t load the changelog.", retry: "Try again", more: "Load more", empty: "No releases yet.",
		groups: { added: "Added", updated: "Updated", changed: "Changed", fixed: "Fixed", removed: "Removed", deprecated: "Deprecated", security: "Security" },
	},
	ja: {
		locale: "ja-JP", loading: "更新履歴を読み込み中…", error: "更新履歴を読み込めませんでした。", retry: "再試行", more: "もっと見る", empty: "更新履歴はありません。",
		groups: { added: "追加", updated: "更新", changed: "変更", fixed: "修正", removed: "削除", deprecated: "非推奨", security: "セキュリティ" },
	},
};

type Release = {
	version: string;
	date?: string;
	changes: Record<string, Record<string, { scope?: string; text: string }[]>>;
};

async function fetchReleases(version: string): Promise<Release[]> {
	const response = await fetch(`https://raw.githubusercontent.com/xlch88/YouTubeTweak/refs/tags/v${version}/changelog.json`, { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout?.(15000) });
	if (!response.ok) throw new Error(String(response.status));
	const data = await response.json();
	if (!Array.isArray(data.releases)) throw new Error("Invalid releases");
	return data.releases;
}

export function loadChangelog(page: HTMLElement) {
	const lang = document.documentElement.lang as keyof typeof messages;
	const t = messages[lang];
	const list = page.querySelector<HTMLElement>("#releases")!;
	const status = page.querySelector<HTMLElement>("[role=status]")!;
	const button = page.querySelector("button")!;
	const shown = new Set<string>();
	let archive: Release[] | undefined;
	let cursor = 0;

	async function next() {
		button.disabled = true;
		button.hidden = true;
		status.textContent = t.loading;
		try {
			archive ??= await fetchReleases(page.dataset.version!);
			const fragment = document.createDocumentFragment();
			const batch = new Set<string>();
			for (const release of archive.slice(cursor, cursor + 5)) {
				if (typeof release.version !== "string" || !release.version) throw new Error("Invalid version");
				if (shown.has(release.version) || batch.has(release.version)) continue;
				const groups = release.changes[t.locale] ?? release.changes[lang] ?? release.changes.en ?? Object.values(release.changes)[0];
				const article = document.createElement("article");
				const heading = document.createElement("h2");
				heading.textContent = "v" + release.version;
				const date = document.createElement("time");
				date.textContent = release.date ?? "";
				heading.append(date);
				article.append(heading);
				for (const [key, label] of Object.entries(t.groups)) {
					if (!groups?.[key]?.length) continue;
					const title = document.createElement("h3");
					title.className = key;
					title.textContent = label;
					const items = document.createElement("ul");
					for (const item of groups[key]) {
						const row = document.createElement("li");
						if (item.scope) {
							const scope = document.createElement("strong");
							scope.textContent = item.scope;
							row.append(scope, " · ");
						}
						row.append(item.text);
						items.append(row);
					}
					article.append(title, items);
				}
				fragment.append(article);
				batch.add(release.version);
			}
			list.append(fragment);
			batch.forEach((version) => shown.add(version));
			status.textContent = shown.size ? "" : t.empty;
			button.textContent = t.more;
			cursor += 5;
			button.hidden = cursor >= archive.length;
		} catch {
			archive = undefined;
			status.textContent = t.error;
			button.textContent = t.retry;
			button.hidden = false;
		} finally {
			button.disabled = false;
		}
	}
	button.onclick = next;
	void next();
}
