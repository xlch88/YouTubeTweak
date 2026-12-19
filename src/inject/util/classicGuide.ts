export const sidebarStorageKey = "YTTweak-plugin-ClassicGuide";

type GuideEntry = {
	guideEntryRenderer?: { navigationEndpoint?: { browseEndpoint?: { browseId?: string } } };
	guideCollapsibleSectionEntryRenderer?: {
		headerEntry?: GuideEntry;
		sectionItems?: GuideEntry[];
		handlerDatas?: unknown;
		expandedItemCount?: number;
		isCollapsed?: boolean;
	};
};

export type GuideData = {
	items?: { guideSectionRenderer?: { items?: GuideEntry[] }; guideSubscriptionsSectionRenderer?: unknown }[];
};

// Fox nests the library and subscriptions in one section. Reuse the native
// entries and handlers so links, badges and selected state still belong to YouTube.
export function classicGuide(data: GuideData) {
	if (!Array.isArray(data.items) || data.items.length !== 1) return data;
	const section = data.items[0]?.guideSectionRenderer;
	if (!section || !Array.isArray(section.items)) return data;

	const leading: GuideEntry[] = [];
	const remaining: GuideEntry[] = [];
	let library: GuideEntry | undefined;
	let subscriptions: GuideEntry["guideCollapsibleSectionEntryRenderer"];
	for (const item of section.items) {
		const group = item?.guideCollapsibleSectionEntryRenderer;
		if (!group) {
			if (library || subscriptions || !item?.guideEntryRenderer) return data;
			leading.push(item);
			continue;
		}
		const id = group.headerEntry?.guideEntryRenderer?.navigationEndpoint?.browseEndpoint?.browseId;
		if (id === "FEsubscriptions") {
			if (subscriptions) return data;
			subscriptions = group;
		} else if (id === "FElibrary") {
			if (library) return data;
			library = item;
		} else remaining.push(item);
	}
	if (!leading.length || !library || !Array.isArray(subscriptions?.sectionItems)) return data;

	const { sectionItems, handlerDatas, ...header } = subscriptions;
	// In the classic renderer subscriptions are siblings of the heading.
	delete header.isCollapsed;
	delete header.expandedItemCount;
	return {
		...data,
		items: [
			{ guideSectionRenderer: { ...section, items: leading } },
			{
				guideSubscriptionsSectionRenderer: {
					handlerDatas,
					items: [{ guideCollapsibleSectionEntryRenderer: header }, ...sectionItems],
				},
			},
			{ guideSectionRenderer: { items: [library] } },
			...remaining.map((item) => ({ guideSectionRenderer: { items: [item] } })),
		],
	};
}
