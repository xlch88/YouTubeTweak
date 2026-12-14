export const YOUTUBE_REGION_CODES = `
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO
JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR
MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO
RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV
TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW
`
	.trim()
	.split(/\s+/);

export const FALLBACK_REGION_NAMES: Record<string, string> = {
	AD: "Andorra",
	AF: "Afghanistan",
	AG: "Antigua & Barbuda",
	AI: "Anguilla",
	AL: "Albania",
	AO: "Angola",
	AQ: "Antarctica",
	AS: "American Samoa",
	AW: "Aruba",
	AX: "Åland Islands",
	BB: "Barbados",
	BF: "Burkina Faso",
	BI: "Burundi",
	BJ: "Benin",
	BL: "St. Barthélemy",
	BM: "Bermuda",
	BN: "Brunei",
	BQ: "Caribbean Netherlands",
	BS: "Bahamas",
	BT: "Bhutan",
	BV: "Bouvet Island",
	BW: "Botswana",
	BZ: "Belize",
	CC: "Cocos (Keeling) Islands",
	CD: "Congo - Kinshasa",
	CF: "Central African Republic",
	CG: "Congo - Brazzaville",
	CI: "Côte d’Ivoire",
	CK: "Cook Islands",
	CM: "Cameroon",
	CN: "China",
	CU: "Cuba",
	CV: "Cape Verde",
	CW: "Curaçao",
	CX: "Christmas Island",
	DJ: "Djibouti",
	DM: "Dominica",
	EH: "Western Sahara",
	ER: "Eritrea",
	ET: "Ethiopia",
	FJ: "Fiji",
	FK: "Falkland Islands",
	FM: "Micronesia",
	FO: "Faroe Islands",
	GA: "Gabon",
	GD: "Grenada",
	GF: "French Guiana",
	GG: "Guernsey",
	GI: "Gibraltar",
	GL: "Greenland",
	GM: "Gambia",
	GN: "Guinea",
	GP: "Guadeloupe",
	GQ: "Equatorial Guinea",
	GS: "South Georgia & South Sandwich Islands",
	GU: "Guam",
	GW: "Guinea-Bissau",
	GY: "Guyana",
	HM: "Heard & McDonald Islands",
	HT: "Haiti",
	IM: "Isle of Man",
	IO: "British Indian Ocean Territory",
	IR: "Iran",
	JE: "Jersey",
	KG: "Kyrgyzstan",
	KI: "Kiribati",
	KM: "Comoros",
	KN: "St. Kitts & Nevis",
	KP: "North Korea",
	KY: "Cayman Islands",
	LC: "St. Lucia",
	LR: "Liberia",
	LS: "Lesotho",
	MC: "Monaco",
	MF: "St. Martin",
	MG: "Madagascar",
	MH: "Marshall Islands",
	ML: "Mali",
	MM: "Myanmar (Burma)",
	MN: "Mongolia",
	MO: "Macao SAR China",
	MP: "Northern Mariana Islands",
	MQ: "Martinique",
	MR: "Mauritania",
	MS: "Montserrat",
	MU: "Mauritius",
	MV: "Maldives",
	MW: "Malawi",
	MZ: "Mozambique",
	NA: "Namibia",
	NC: "New Caledonia",
	NE: "Niger",
	NF: "Norfolk Island",
	NR: "Nauru",
	NU: "Niue",
	PF: "French Polynesia",
	PM: "St. Pierre & Miquelon",
	PN: "Pitcairn Islands",
	PS: "Palestinian Territories",
	PW: "Palau",
	RE: "Réunion",
	RW: "Rwanda",
	SB: "Solomon Islands",
	SC: "Seychelles",
	SD: "Sudan",
	SH: "St. Helena",
	SJ: "Svalbard & Jan Mayen",
	SL: "Sierra Leone",
	SM: "San Marino",
	SO: "Somalia",
	SR: "Suriname",
	SS: "South Sudan",
	ST: "São Tomé & Príncipe",
	SX: "Sint Maarten",
	SY: "Syria",
	SZ: "Eswatini",
	TC: "Turks & Caicos Islands",
	TD: "Chad",
	TF: "French Southern Territories",
	TG: "Togo",
	TJ: "Tajikistan",
	TK: "Tokelau",
	TL: "Timor-Leste",
	TM: "Turkmenistan",
	TO: "Tonga",
	TT: "Trinidad & Tobago",
	TV: "Tuvalu",
	UM: "U.S. Outlying Islands",
	UZ: "Uzbekistan",
	VA: "Vatican City",
	VC: "St. Vincent & Grenadines",
	VG: "British Virgin Islands",
	VI: "U.S. Virgin Islands",
	VU: "Vanuatu",
	WF: "Wallis & Futuna",
	WS: "Samoa",
	YT: "Mayotte",
	ZM: "Zambia",
};

export function textOf(value: any) {
	if (typeof value === "string") return value;
	return value?.simpleText || value?.runs?.map((run: Record<string, any>) => run.text).join("") || "";
}

export function codecName(mimeType = "") {
	const codec = mimeType.match(/codecs="([^"]+)/)?.[1] || "";
	if (codec.startsWith("avc1")) return "H.264";
	if (codec.startsWith("av01")) return "AV1";
	if (codec.startsWith("vp9")) return "VP9";
	if (codec.startsWith("mp4a")) return "AAC";
	if (codec.startsWith("opus")) return "Opus";
	return codec || "—";
}

export function isHdrFormat(format: Record<string, any>) {
	return /hdr/i.test(format.qualityLabel || "") || /2084|hlg/i.test(JSON.stringify(format.colorInfo || {}));
}

export function hasAgeRestriction(status: unknown) {
	return /age.?restrict|age.?verification|age.?check|required.*confirm.*age|confirm your age|desktopLegacyAgeGateReason/i.test(
		typeof status === "string" ? status : JSON.stringify(status || {}),
	);
}

export function formatSize(contentLength: string | number | undefined) {
	const bytes = Number(contentLength);
	if (!Number.isFinite(bytes) || bytes <= 0) return "";
	return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

export function formatMetric(value: unknown) {
	const text = String(value ?? "").trim();
	const match = text.replace(/,/g, "").match(/([\d.]+)\s*(万|萬|亿|億|만|억|[KMB])?/i);
	if (!match) return text || "—";

	const unit = match[2]?.toUpperCase();
	const multiplier =
		unit === "万" || unit === "萬" || unit === "만"
			? 10_000
			: unit === "亿" || unit === "億" || unit === "억"
				? 100_000_000
				: unit === "K"
					? 1_000
					: unit === "M"
						? 1_000_000
						: unit === "B"
							? 1_000_000_000
							: 1;
	const number = Number(match[1]) * multiplier;

	return Number.isFinite(number) ? Math.round(number).toLocaleString("en-US") : text;
}

export function formatDetails(f: Record<string, any>) {
	// Only display technical fields, never signed media URLs or playback tokens.
	const details: Record<string, string> = { mimeType: f.mimeType };
	for (const [field, unit] of Object.entries({
		bitrate: "bps",
		averageBitrate: "bps",
		contentLength: "B",
		approxDurationMs: "ms",
		audioSampleRate: "Hz",
		loudnessDb: "dB",
		trackAbsoluteLoudnessLkfs: "LKFS",
	})) {
		if (f[field] != null) details[field] = f[field] + " " + unit;
	}
	for (const field of ["quality", "projectionType", "audioQuality", "audioChannels", "isDrc", "highReplication"]) {
		if (f[field] != null) details[field] = String(f[field]);
	}
	for (const field of ["primaries", "transferCharacteristics", "matrixCoefficients"]) {
		if (f.colorInfo?.[field]) details[field] = f.colorInfo[field];
	}
	for (const field of ["initRange", "indexRange"]) {
		if (f[field]?.start != null && f[field].end != null) details[field] = f[field].start + "–" + f[field].end + " B";
	}
	if (f.audioTrack?.id) details.audioTrack = f.audioTrack.id;
	const modified = new Date(Number(f.lastModified) / 1000);
	if (f.lastModified && Number.isFinite(modified.getTime())) details.lastModified = modified.toLocaleString();
	return details;
}
