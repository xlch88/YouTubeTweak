import { captionCode, type CaptionChoice } from "../../../util/subtitleTracks";
import { languages } from "./languages";

// Google Movies & TV subtitle metadata codes are a seed, not a limit on YouTube tracks.
// https://support.google.com/moviestvpartners/answer/10026150?hl=en
const originals = `
aa ab af am ar arc as ay az ba be bg bh bi bn bo br bs ca cho chr co cs cy da de de-AT de-CH de-DE dz el en en-CA
en-GB en-IE en-US eo es es-419 es-ES es-MX es-US et eu fa fa-AF fa-IR ff fi fil fj fo fr fr-BE fr-CA fr-CH fr-FR
fy ga gd gl gn gu ha hak hak-TW hi hi-Latn ho hr ht hu hy id ig ik is it iu iw ja jv ka kk kl km kn ko ks ku ky la
lb ln lo lt lus lv mas mg mi mk ml mn mni mo mr ms mt my na nan nan-TW ne nl nl-BE nl-NL no nv oc om or pa pl ps
pt pt-BR pt-PT qu rm rn ro ru ru-Latn rw sa sc scn sd sg sh si sk sl sm sn so sr sr-Cyrl sr-Latn ss st su sv sw ta
te tg th ti tk tl tlh tn to tpi tr ts tt tw uk ur uz vi vor wo xh yi yo yue yue-HK zh zh-CN zh-HK zh-Hans zh-Hant
zh-SG zh-TW zu
`
	.trim()
	.split(/\s+/);

// YouTube Help, automatic captions for videos and Shorts.
// https://support.google.com/youtube/answer/6373554?hl=en
const generated = `
af am ar az be bg bn cs da de el en es et eu fa fi fil fr gl gu hi hu hy id is it iw ja jv ka km kn ko lo lt lv mk
ml mn mr ms my ne nl no pa pl pt ro ru si sk sq su sv sw ta te th tr uk uz vi zh-HK zu
`
	.trim()
	.split(/\s+/);

// Offline fallback from the YouTube player's captions.translationLanguages (HNIypYrVlkA).
const translations = `
aa ab af ak am ar as ay az ba be bg bho bn bo br bs ca ceb co crs cs cy da de dv dz ee el en eo es et eu fa fi fil
fj fo fr fy ga gaa gd gl gn gu gv ha haw hi hmn hr ht hu hy id ig is it iu iw ja jv ka kha kk kl km kn ko kri ku
ky la lb lg ln lo lt lua luo lv mfe mg mi mk ml mn mr ms mt my ne new nl no nso ny oc om or os pa pam pl ps pt
pt-PT qu rn ro ru rw sa sd sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tn to tr ts tt tum ug uk ur
uz ve vi war wo xh yi yo zh-Hans zh-Hant zu
`
	.trim()
	.split(/\s+/);

const defaults = [
	...Object.keys(languages),
	...originals,
	...generated,
	...translations,
	...generated.map((code) => code + ":asr"),
	...translations.map(captionCode),
	"zh:translate",
	"zh-CN:translate",
	"zh-TW:translate",
];

export function subtitleChoices(renderer?: { captionTracks?: CaptionChoice[]; translationLanguages?: CaptionChoice[] }) {
	const choices = new Set(defaults);
	for (const key of ["captionTracks", "translationLanguages"] as const) {
		const entries = renderer?.[key];
		if (!Array.isArray(entries)) continue;
		for (const track of entries) {
			if (typeof track?.languageCode !== "string" || !/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(track.languageCode)) continue;
			choices.add(captionCode(key === "captionTracks" ? track : track.languageCode));
		}
	}
	return choices;
}
