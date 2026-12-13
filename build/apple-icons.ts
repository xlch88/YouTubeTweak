import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const canvasSize = 1024;
const bodySize = 824;
const bodyOffset = Math.round((canvasSize - bodySize) / 2);
const macLogoSize = 620;
const iosLogoSize = Math.round((canvasSize * macLogoSize) / bodySize);
export const appleLogoPath = "src/assets/img/logo_apple.svg";
const outputSizes = [16, 32, 64, 128, 256, 512, 1024];
const macAppIconEntries = [
	{ filename: "mac-16.png", idiom: "mac", size: "16x16", scale: "1x", pixels: 16 },
	{ filename: "mac-32.png", idiom: "mac", size: "16x16", scale: "2x", pixels: 32 },
	{ filename: "mac-32.png", idiom: "mac", size: "32x32", scale: "1x", pixels: 32 },
	{ filename: "mac-64.png", idiom: "mac", size: "32x32", scale: "2x", pixels: 64 },
	{ filename: "mac-128.png", idiom: "mac", size: "128x128", scale: "1x", pixels: 128 },
	{ filename: "mac-256.png", idiom: "mac", size: "128x128", scale: "2x", pixels: 256 },
	{ filename: "mac-256.png", idiom: "mac", size: "256x256", scale: "1x", pixels: 256 },
	{ filename: "mac-512.png", idiom: "mac", size: "256x256", scale: "2x", pixels: 512 },
	{ filename: "mac-512.png", idiom: "mac", size: "512x512", scale: "1x", pixels: 512 },
	{ filename: "mac-1024.png", idiom: "mac", size: "512x512", scale: "2x", pixels: 1024 },
];
const iosAppIconEntries = [
	{ filename: "ios-20@2x.png", idiom: "iphone", size: "20x20", scale: "2x", pixels: 40 },
	{ filename: "ios-20@3x.png", idiom: "iphone", size: "20x20", scale: "3x", pixels: 60 },
	{ filename: "ios-29@2x.png", idiom: "iphone", size: "29x29", scale: "2x", pixels: 58 },
	{ filename: "ios-29@3x.png", idiom: "iphone", size: "29x29", scale: "3x", pixels: 87 },
	{ filename: "ios-40@2x.png", idiom: "iphone", size: "40x40", scale: "2x", pixels: 80 },
	{ filename: "ios-40@3x.png", idiom: "iphone", size: "40x40", scale: "3x", pixels: 120 },
	{ filename: "ios-60@2x.png", idiom: "iphone", size: "60x60", scale: "2x", pixels: 120 },
	{ filename: "ios-60@3x.png", idiom: "iphone", size: "60x60", scale: "3x", pixels: 180 },
	{ filename: "ipad-20@1x.png", idiom: "ipad", size: "20x20", scale: "1x", pixels: 20 },
	{ filename: "ipad-20@2x.png", idiom: "ipad", size: "20x20", scale: "2x", pixels: 40 },
	{ filename: "ipad-29@1x.png", idiom: "ipad", size: "29x29", scale: "1x", pixels: 29 },
	{ filename: "ipad-29@2x.png", idiom: "ipad", size: "29x29", scale: "2x", pixels: 58 },
	{ filename: "ipad-40@1x.png", idiom: "ipad", size: "40x40", scale: "1x", pixels: 40 },
	{ filename: "ipad-40@2x.png", idiom: "ipad", size: "40x40", scale: "2x", pixels: 80 },
	{ filename: "ipad-76@1x.png", idiom: "ipad", size: "76x76", scale: "1x", pixels: 76 },
	{ filename: "ipad-76@2x.png", idiom: "ipad", size: "76x76", scale: "2x", pixels: 152 },
	{ filename: "ipad-83.5@2x.png", idiom: "ipad", size: "83.5x83.5", scale: "2x", pixels: 167 },
	{ filename: "ios-marketing-1024.png", idiom: "ios-marketing", size: "1024x1024", scale: "1x", pixels: 1024 },
];
const iconVariants = [
	{
		outputDir: ".output/apple-app-icons/safari-mv2/icons",
		appIconSetDir: "apple-app/YouTweak/Assets.xcassets/AppIcon.appiconset",
	},
	{
		outputDir: ".output/apple-app-icons/safari-mv2-dev/icons",
		appIconSetDir: "apple-app/YouTweak/Assets.xcassets/AppIconDebug.appiconset",
	},
];

function iconBackgroundSvg() {
	return Buffer.from(`
<svg width="${canvasSize}" height="${canvasSize}" viewBox="0 0 ${canvasSize} ${canvasSize}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="155%" color-interpolation-filters="sRGB">
      <feDropShadow dx="0" dy="22" stdDeviation="19" flood-color="#000000" flood-opacity="0.20"/>
    </filter>
  </defs>
  <rect x="${bodyOffset}" y="${bodyOffset}" width="${bodySize}" height="${bodySize}" rx="184" ry="184" fill="#ffffff" filter="url(#shadow)"/>
</svg>`);
}

async function loadCenteredLogo(sourcePath: string, size: number) {
	const buffer = await sharp(sourcePath)
		.ensureAlpha()
		.trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 8 })
		.resize({ width: size, height: size, fit: "inside", withoutEnlargement: false })
		.png()
		.toBuffer();
	const metadata = await sharp(buffer).metadata();
	const width = metadata.width || size;
	const height = metadata.height || size;
	return {
		buffer,
		left: Math.round((canvasSize - width) / 2),
		top: Math.round((canvasSize - height) / 2),
	};
}

async function makeMasterIcon(
	sourcePath: string,
	background: { r: number; g: number; b: number; alpha: number },
	size: number,
	transparentBackground = false,
) {
	const logo = await loadCenteredLogo(sourcePath, size);
	return sharp({
		create: {
			width: canvasSize,
			height: canvasSize,
			channels: 4,
			background,
		},
	})
		.composite(
			transparentBackground
				? [
						{ input: iconBackgroundSvg(), left: 0, top: 0 },
						{ input: logo.buffer, left: logo.left, top: logo.top },
					]
				: [{ input: logo.buffer, left: logo.left, top: logo.top }],
		)
		.png()
		.toBuffer();
}

async function writeAppIconSet(variant: (typeof iconVariants)[number], macMaster: Buffer, iosMaster: Buffer) {
	const appIconSetDir = path.resolve(variant.appIconSetDir);
	await mkdir(appIconSetDir, { recursive: true });

	await Promise.all([
		...macAppIconEntries.map((entry) =>
			sharp(macMaster)
				.resize(entry.pixels, entry.pixels, { fit: "contain", kernel: sharp.kernel.lanczos3 })
				.png()
				.toFile(path.join(appIconSetDir, entry.filename)),
		),
		...iosAppIconEntries.map((entry) =>
			sharp(iosMaster)
				.resize(entry.pixels, entry.pixels, { fit: "cover", kernel: sharp.kernel.lanczos3 })
				.removeAlpha()
				.png()
				.toFile(path.join(appIconSetDir, entry.filename)),
		),
	]);

	await writeFile(
		path.join(appIconSetDir, "Contents.json"),
		`${JSON.stringify(
			{
				images: [...macAppIconEntries, ...iosAppIconEntries].map(({ pixels, ...entry }) => entry),
				info: { author: "xcode", version: 1 },
			},
			null,
			"\t",
		)}\n`,
	);
}

async function writeIconVariant(variant: (typeof iconVariants)[number], macMaster: Buffer, iosMaster: Buffer) {
	const outputDir = path.resolve(variant.outputDir);
	await mkdir(outputDir, { recursive: true });
	await Promise.all(
		outputSizes.map((size) =>
			sharp(macMaster)
				.resize(size, size, { fit: "contain", kernel: sharp.kernel.lanczos3 })
				.png()
				.toFile(path.join(outputDir, `${size}.png`)),
		),
	);
	await writeAppIconSet(variant, macMaster, iosMaster);
	console.log(
		`generated ${variant.outputDir} from ${appleLogoPath} (body ${bodySize}/${canvasSize}, mac logo ${macLogoSize}/${canvasSize}, ios logo ${iosLogoSize}/${canvasSize})`,
	);
}

export async function runIcons() {
	const [mac, ios] = await Promise.all([
		makeMasterIcon(path.resolve(appleLogoPath), { r: 0, g: 0, b: 0, alpha: 0 }, macLogoSize, true),
		makeMasterIcon(path.resolve(appleLogoPath), { r: 255, g: 255, b: 255, alpha: 1 }, iosLogoSize),
	]);
	await Promise.all(iconVariants.map((variant) => writeIconVariant(variant, mac, ios)));
}
