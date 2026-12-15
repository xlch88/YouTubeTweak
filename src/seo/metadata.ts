import { appName, content, isSafari, productLogo, repo, stores } from "../content.ts";

export const sections = ["home", "functions", "privacy", "changelog"] as const;
export type Section = typeof sections[number];
type Language = keyof typeof content;
export const languages = Object.keys(content) as Language[];
const base = new URL(process.env.YTT_SITE_URL || (isSafari ? "https://pineapple.yttweak.com/" : "https://yttweak.com/"));
if (base.protocol !== "https:" || base.search || base.hash || base.username || base.password) throw new Error("Invalid YTT_SITE_URL");
if (!base.pathname.endsWith("/")) base.pathname += "/";
export const siteUrl = base.href;

const copy = {
	en: {
		title: isSafari ? "YouTweak – Video controls and bilingual subtitles for Safari" : "YouTube Tweak – Free, open-source YouTube enhancer",
		home: isSafari ? "Customize video playback in Safari with YouTweak. Set a preferred quality, remember playback speeds per channel and read bilingual subtitles." : content.en.intro,
		functions: `Learn how to set up ${appName}, save playback speeds per channel, translate subtitles and filter your feed.`,
		privacy: "Read how the YouTweak app and Safari extension handle settings, translation requests and other data on iOS, iPadOS and macOS.",
		changelog: `Browse ${appName} releases, new features, fixes and changes by version.`,
	},
	"zh-CN": {
		title: isSafari ? "YouTweak - Safari 视频播放增强与双语字幕扩展" : "YouTube Tweak - 免费开源的 YouTube 增强插件",
		home: isSafari ? "使用 YouTweak 自定义 Safari 中的视频播放体验，锁定画质、按频道记忆播放速度、开启双语字幕并过滤内容。" : "YouTube Tweak 是一款免费开源的 YouTube 增强插件，支持锁定画质、按频道记忆倍速、双语字幕、评论翻译和隐藏 Shorts。",
		functions: `查看 ${appName} 功能说明，了解如何设置默认画质、按频道保存倍速、翻译字幕和过滤首页内容。`,
		privacy: "了解 YouTweak 应用及 Safari 扩展在 iOS、iPadOS 和 macOS 上如何处理设置、翻译请求及其他数据。",
		changelog: `按版本查看 ${appName} 的新功能、体验改进和问题修复。`,
	},
	ja: {
		title: isSafari ? "YouTweak - Safari 向けの動画再生コントロールと二言語字幕" : "YouTube Tweak - 無料で使えるオープンソースの YouTube 拡張機能",
		home: isSafari ? "YouTweak で Safari の動画再生をカスタマイズ。画質の固定、チャンネルごとの再生速度の保存、二言語字幕の表示ができます。" : content.ja.intro,
		functions: `${appName} の設定方法を紹介します。画質の固定、チャンネルごとの再生速度の保存、字幕翻訳、フィルターの使い方を確認できます。`,
		privacy: "iOS、iPadOS、macOS で YouTweak アプリと Safari 拡張機能が設定や翻訳リクエストなどのデータをどのように扱うかを説明します。",
		changelog: `${appName} の新機能、改善点、不具合の修正をバージョンごとに確認できます。`,
	},
};

export function pageUrl(lang: Language, section: Section) {
	return siteUrl + (section === "home" ? "" : section + "/") + content[lang].file;
}

export function alternates(section: Section) {
	return [...languages, "x-default" as const].map((code) =>
		`rel="alternate" hreflang="${code}" href="${pageUrl(code === "x-default" ? "en" : code, section)}"`);
}

export function renderMetadata(lang: Language, section: Section, version: string) {
	const t = content[lang];
	const name = { home: appName, functions: t.help, privacy: t.privacy, changelog: t.nav.changelog }[section];
	const title = section === "home" ? copy[lang].title : name + " – " + appName;
	const description = copy[lang][section];
	const url = pageUrl(lang, section);
	const image = siteUrl + "assets/img/coast.webp";
	const graph: Record<string, unknown>[] = [
		{ "@type": "WebSite", "@id": siteUrl + "#website", url: siteUrl, name: appName, inLanguage: languages },
	];
	if (section === "home") {
		graph.push({
			"@type": "SoftwareApplication", "@id": siteUrl + "#software", name: appName, url: siteUrl,
			description, image: siteUrl + productLogo, softwareVersion: version, applicationCategory: "BrowserApplication",
			operatingSystem: isSafari ? ["iOS", "iPadOS", "macOS"] : ["Windows", "macOS", "Linux"],
			isAccessibleForFree: true, offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
			license: "https://www.gnu.org/licenses/gpl-3.0.html", featureList: Object.values(t.features).map(([feature]) => feature),
			sameAs: [repo, ...(isSafari ? [stores.Safari] : Object.values(stores))],
		}, {
			"@type": "SoftwareSourceCode", codeRepository: repo, url: repo,
			license: "https://www.gnu.org/licenses/gpl-3.0.html", targetProduct: { "@id": siteUrl + "#software" },
		}, {
			"@type": "FAQPage", "@id": url + "#faq", inLanguage: lang,
			mainEntity: t.questions.map(([question, answer]) => ({
				"@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
			})),
		});
	} else {
		graph.push({ "@type": "BreadcrumbList", itemListElement: [
			{ "@type": "ListItem", position: 1, name: appName, item: pageUrl(lang, "home") },
			{ "@type": "ListItem", position: 2, name, item: url },
		] });
		if (section === "functions") graph.push({ "@type": "TechArticle", headline: title, description, url, inLanguage: lang });
	}
	const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replaceAll("<", "\\u003c");
	return `<title>${title}</title>
	<meta name="description" content="${description}">
	<link rel="canonical" href="${url}">
	${alternates(section).map((attrs) => `<link ${attrs}>`).join("\n\t")}
	<meta property="og:type" content="${section === "functions" ? "article" : "website"}">
	<meta property="og:site_name" content="${appName}">
	<meta property="og:locale" content="${({ en: "en_US", "zh-CN": "zh_CN", ja: "ja_JP" })[lang]}">
	<meta property="og:url" content="${url}">
	<meta property="og:title" content="${title}">
	<meta property="og:description" content="${description}">
	<meta property="og:image" content="${image}">
	<meta name="twitter:card" content="summary_large_image">
	<meta name="twitter:title" content="${title}">
	<meta name="twitter:description" content="${description}">
	<meta name="twitter:image" content="${image}">
	<script type="application/ld+json">${json}</script>`;
}
