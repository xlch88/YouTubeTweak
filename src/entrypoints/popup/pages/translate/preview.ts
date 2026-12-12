import { computed } from "vue";
import { useI18n } from "vue-i18n";
import useConfigStore from "../../util/config";

const examples = {
	"zh-CN": {
		title: "湖畔日落",
		sunset: "太阳正缓缓落下。",
		lake: "湖面一片金黄。",
		visit: "好想去这里！",
		beautiful: "真美！",
	},
	"zh-TW": {
		title: "湖畔日落",
		sunset: "太陽正緩緩落下。",
		lake: "湖面一片金黃。",
		visit: "好想去這裡！",
		beautiful: "真美！",
	},
	en: {
		title: "Sunset by the lake",
		sunset: "The sun is slowly setting.",
		lake: "The lake is turning gold.",
		visit: "I want to go there!",
		beautiful: "Beautiful!",
	},
	ja: {
		title: "湖畔の夕日",
		sunset: "太陽がゆっくり沈んでいく。",
		lake: "湖が金色に染まる。",
		visit: "ここに行きたい！",
		beautiful: "きれい！",
	},
	ko: {
		title: "호숫가의 일몰",
		sunset: "해가 서서히 지고 있어요.",
		lake: "호수가 금빛으로 물들어요.",
		visit: "여기 가고 싶어요!",
		beautiful: "아름다워요!",
	},
	de: {
		title: "Sonnenuntergang am See",
		sunset: "Die Sonne geht langsam unter.",
		lake: "Der See schimmert golden.",
		visit: "Da möchte ich hin!",
		beautiful: "Wunderschön!",
	},
	es: {
		title: "Atardecer en el lago",
		sunset: "El sol se pone lentamente.",
		lake: "El lago se tiñe de oro.",
		visit: "¡Quiero ir allí!",
		beautiful: "¡Qué bonito!",
	},
	fr: {
		title: "Crépuscule au bord du lac",
		sunset: "Le soleil se couche lentement.",
		lake: "Le lac se teinte d’or.",
		visit: "Je veux y aller !",
		beautiful: "Magnifique !",
	},
	it: {
		title: "Tramonto sul lago",
		sunset: "Il sole tramonta lentamente.",
		lake: "Il lago si tinge d’oro.",
		visit: "Voglio andarci!",
		beautiful: "Bellissimo!",
	},
	pt: {
		title: "Pôr do sol no lago",
		sunset: "O sol se põe devagar.",
		lake: "O lago fica dourado.",
		visit: "Quero ir lá!",
		beautiful: "Que lindo!",
	},
	ru: {
		title: "Закат у озера",
		sunset: "Солнце медленно садится.",
		lake: "Озеро становится золотым.",
		visit: "Хочу туда!",
		beautiful: "Красота!",
	},
	uk: {
		title: "Захід сонця біля озера",
		sunset: "Сонце повільно сідає.",
		lake: "Озеро стає золотим.",
		visit: "Хочу туди!",
		beautiful: "Яка краса!",
	},
	id: {
		title: "Senja di tepi danau",
		sunset: "Matahari perlahan terbenam.",
		lake: "Danau berubah keemasan.",
		visit: "Aku ingin ke sana!",
		beautiful: "Indah sekali!",
	},
	ms: {
		title: "Senja di tepi tasik",
		sunset: "Matahari perlahan-lahan terbenam.",
		lake: "Tasik bertukar keemasan.",
		visit: "Saya mahu ke sana!",
		beautiful: "Cantiknya!",
	},
	vi: {
		title: "Hoàng hôn bên hồ",
		sunset: "Mặt trời đang dần lặn.",
		lake: "Mặt hồ nhuộm vàng.",
		visit: "Tôi muốn đến đó!",
		beautiful: "Đẹp quá!",
	},
	tr: {
		title: "Göl kenarında gün batımı",
		sunset: "Güneş yavaşça batıyor.",
		lake: "Göl altın rengine dönüyor.",
		visit: "Oraya gitmek istiyorum!",
		beautiful: "Çok güzel!",
	},
	ar: {
		title: "غروب الشمس على البحيرة",
		sunset: "تغرب الشمس ببطء.",
		lake: "تتحول البحيرة إلى اللون الذهبي.",
		visit: "أريد الذهاب إلى هناك!",
		beautiful: "ما أجملها!",
	},
	fa: {
		title: "غروب کنار دریاچه",
		sunset: "خورشید آرام غروب می‌کند.",
		lake: "دریاچه طلایی می‌شود.",
		visit: "دلم می‌خواهد آنجا بروم!",
		beautiful: "چه زیبا!",
	},
	hi: {
		title: "झील किनारे सूर्यास्त",
		sunset: "सूरज धीरे-धीरे डूब रहा है।",
		lake: "झील सुनहरी हो रही है।",
		visit: "मुझे वहाँ जाना है!",
		beautiful: "कितना सुंदर!",
	},
	bn: {
		title: "হ্রদের পাশে সূর্যাস্ত",
		sunset: "সূর্য ধীরে ধীরে অস্ত যাচ্ছে।",
		lake: "হ্রদ সোনালি হয়ে উঠছে।",
		visit: "আমি সেখানে যেতে চাই!",
		beautiful: "কী সুন্দর!",
	},
	mr: {
		title: "तलावाकाठी सूर्यास्त",
		sunset: "सूर्य हळूहळू मावळत आहे.",
		lake: "तलाव सोनेरी होत आहे.",
		visit: "मला तिथे जायचंय!",
		beautiful: "किती सुंदर!",
	},
	pa: {
		title: "جھیل کنارے شام",
		sunset: "سورج ہولی ہولی ڈب ریا اے۔",
		lake: "جھیل سنہری ہو رہی اے۔",
		visit: "میں اوتھے جانا چاہنا واں!",
		beautiful: "کنا سوہنا!",
	},
	ta: {
		title: "ஏரிக்கரையில் சூரிய மறைவு",
		sunset: "சூரியன் மெதுவாக மறைகிறது.",
		lake: "ஏரி பொன்னிறமாக மாறுகிறது.",
		visit: "அங்கே போக வேண்டும்!",
		beautiful: "அழகு!",
	},
	te: {
		title: "సరస్సు వద్ద సూర్యాస్తమయం",
		sunset: "సూర్యుడు నెమ్మదిగా అస్తమిస్తున్నాడు.",
		lake: "సరస్సు బంగారు రంగులోకి మారుతోంది.",
		visit: "అక్కడికి వెళ్లాలని ఉంది!",
		beautiful: "అందంగా ఉంది!",
	},
	th: {
		title: "อาทิตย์ตกริมทะเลสาบ",
		sunset: "ดวงอาทิตย์ค่อย ๆ ลับขอบฟ้า",
		lake: "ทะเลสาบกลายเป็นสีทอง",
		visit: "อยากไปที่นั่นจัง!",
		beautiful: "สวยมาก!",
	},
};

export function useTranslationPreview() {
	const config = useConfigStore();
	const { locale } = useI18n();
	return computed(() => {
		const requested = config["comment.targetLanguage"];
		const code = requested === "auto" ? locale.value : requested;
		const target = code === "zh-HK" ? "zh-TW" : code.startsWith("zh") ? code : code.split("-")[0];
		const fallback = locale.value.startsWith("zh") ? locale.value : locale.value.split("-")[0];
		const lang = Object.hasOwn(examples, target) ? target : fallback;
		const translated = examples[lang as keyof typeof examples] ?? examples.en;
		const source = translated === examples.en ? examples.ja : examples.en;
		return { source, translated, lang, skipped: translated === examples.ja || source === examples.ja ? examples.fr : examples.ja };
	});
}
