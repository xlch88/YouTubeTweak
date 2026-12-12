export type MediaListItem = {
	key: string;
	title: string;
	meta: string[];
	sort?: (number | undefined)[];
	group?: string;
	details?: Record<string, string | { index: number; name: string }[]>;
};
export type MediaSection = {
	key: string;
	items: MediaListItem[];
	columns?: { key: string; items: MediaListItem[] }[];
	message?: string;
	count?: number;
};
export type InsightFlag = {
	key: string;
	active: boolean | null;
	danger: boolean;
	value?: string;
	loading?: boolean;
};
