// Contratos 4 e 5 do ICM 92 (#386): identidade, versão, orientação, ícone e
// abertura dos projetos nativos guardados no repositório.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  ADAPTIVE_ICON_DP,
  ADAPTIVE_SAFE_DIAMETER_DP,
  DENSITIES,
  IOS_SPLASH_FILES,
  IOS_SPLASH_POINTS,
  IOS_SPLASH_SCALES,
  LEGACY_ICON_DP,
  SPLASH_ICON_DP,
} from "./generate-assets.mjs";

const mobile = fileURLToPath(new URL("../", import.meta.url));
const repo = path.join(mobile, "..");
const read = (...parts) => readFileSync(path.join(mobile, ...parts), "utf8");
const bytes = (...parts) => readFileSync(path.join(mobile, ...parts));
const res = (...parts) => path.join(mobile, "android", "app", "src", "main", "res", ...parts);
const iosAssets = (...parts) => path.join(mobile, "ios", "App", "App", "Assets.xcassets", ...parts);

test("as imagens de origem são as do site", () => {
  assert.deepEqual(bytes("assets", "icon-1024.png"), readFileSync(path.join(repo, "app", "public", "brand", "app-icon-1024.png")));
  assert.deepEqual(bytes("assets", "symbol.svg"), readFileSync(path.join(repo, "app", "public", "brand", "symbol-flat.svg")));
});

test("iPhone: nome, identificador, versão 1.0.0 (1), só iPhone e só retrato", () => {
  const project = read("ios", "App", "App.xcodeproj", "project.pbxproj");
  const settings = (name) => [...project.matchAll(new RegExp(`\\b${name} = ([^;]+);`, "g"))].map(([, value]) => value);
  assert.deepEqual(settings("PRODUCT_BUNDLE_IDENTIFIER"), ["br.com.polimatch.app", "br.com.polimatch.app"]);
  assert.deepEqual(settings("MARKETING_VERSION"), ["1.0.0", "1.0.0"]);
  assert.deepEqual(settings("CURRENT_PROJECT_VERSION"), ["1", "1"]);
  assert.deepEqual(settings("TARGETED_DEVICE_FAMILY"), ["1", "1"]);
  assert.equal(/DEVELOPMENT_TEAM = [^"; ]/.test(project), false, "nenhum time de assinatura no projeto");

  const plist = read("ios", "App", "App", "Info.plist");
  assert.match(plist, /<key>CFBundleDisplayName<\/key>\s*<string>PoliMatch<\/string>/);
  // O nome que o iOS mostra no aviso do login do Google (ICM 93) vem daqui.
  assert.match(plist, /<key>CFBundleName<\/key>\s*<string>PoliMatch<\/string>/);
  assert.match(plist, /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
  const orientations = plist.match(/<key>UISupportedInterfaceOrientations<\/key>\s*<array>([\s\S]*?)<\/array>/)[1];
  assert.deepEqual([...orientations.matchAll(/<string>([^<]+)<\/string>/g)].map(([, value]) => value), ["UIInterfaceOrientationPortrait"]);
  assert.equal(plist.includes("UISupportedInterfaceOrientations~ipad"), false);
});

test("iPhone: o pacote do Capacitor no Swift Package Manager tem a versão do npm", () => {
  const pkg = JSON.parse(read("package.json"));
  const swift = read("ios", "App", "CapApp-SPM", "Package.swift");
  assert.match(swift, new RegExp(`capacitor-swift-pm\\.git", exact: "${pkg.dependencies["@capacitor/ios"].replaceAll(".", "\\.")}"`));
});

test("Android: nome, identificador, versão 1.0.0 (1), SDKs do modelo e só retrato", () => {
  const gradle = read("android", "app", "build.gradle");
  assert.match(gradle, /applicationId "br\.com\.polimatch\.app"/);
  assert.match(gradle, /versionCode 1\n/);
  assert.match(gradle, /versionName "1\.0\.0"\n/);
  const variables = read("android", "variables.gradle");
  assert.match(variables, /minSdkVersion = 24\n/);
  assert.match(variables, /compileSdkVersion = 36\n/);
  assert.match(variables, /targetSdkVersion = 36\n/);
  assert.match(read("android", "app", "src", "main", "res", "values", "strings.xml"), /<string name="app_name">PoliMatch<\/string>/);
  const manifest = read("android", "app", "src", "main", "AndroidManifest.xml");
  assert.match(manifest, /android:name="\.MainActivity"[\s\S]*android:screenOrientation="portrait"/);
});

async function size(file) {
  const meta = await sharp(file).metadata();
  return [meta.width, meta.height];
}

test("iPhone: ícone de 1024 sem transparência e abertura branca com o símbolo", async () => {
  const icon = iosAssets("AppIcon.appiconset", "AppIcon-512@2x.png");
  assert.deepEqual(readFileSync(icon), bytes("assets", "icon-1024.png"));
  assert.equal((await sharp(icon).metadata()).hasAlpha, false);
  // ICM 97: o símbolo pequeno, em 1x, 2x e 3x, e nada mais na pasta.
  const splash = JSON.parse(readFileSync(iosAssets("Splash.imageset", "Contents.json"), "utf8"));
  assert.deepEqual(
    splash.images.map((image) => [image.filename, image.scale]),
    Object.entries(IOS_SPLASH_SCALES).map(([name, scale]) => [name, `${scale}x`]),
  );
  assert.deepEqual(readdirSync(iosAssets("Splash.imageset")).sort(), ["Contents.json", ...IOS_SPLASH_FILES].sort());
  for (const [name, scale] of Object.entries(IOS_SPLASH_SCALES)) {
    const file = iosAssets("Splash.imageset", name);
    const side = IOS_SPLASH_POINTS * scale;
    assert.deepEqual(await size(file), [side, side]);
    const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixel = (x, y) => [...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)];
    assert.deepEqual(pixel(0, 0), [255, 255, 255], "fundo branco");
    assert.notDeepEqual(pixel(Math.round(side / 2), Math.round(side / 2 + 6 * scale)), [255, 255, 255], "símbolo no centro");
  }
});

test("iPhone: a abertura é o símbolo de 160 pontos no centro do branco fixo, sem esticar", () => {
  const storyboard = read("ios", "App", "App", "Base.lproj", "LaunchScreen.storyboard");
  assert.match(storyboard, /launchScreen="YES"/);
  assert.match(storyboard, /<imageView [^>]*contentMode="scaleAspectFit"[^>]*image="Splash"/);
  assert.match(storyboard, new RegExp(`<image name="Splash" width="${IOS_SPLASH_POINTS}" height="${IOS_SPLASH_POINTS}"/>`));
  assert.match(storyboard, /firstAttribute="width" constant="160"/);
  assert.match(storyboard, /firstAttribute="height" constant="160"/);
  assert.match(storyboard, /firstAttribute="centerX"/);
  assert.match(storyboard, /firstAttribute="centerY"/);
  // Branco fixo, como a página: a cor do sistema ficaria preta no modo escuro.
  assert.match(storyboard, /<color key="backgroundColor" white="1" alpha="1"/);
  assert.doesNotMatch(storyboard, /systemBackgroundColor|scaleAspectFill/);
});

test("iPhone: o logo da abertura fica na frente até a página desenhar a primeira tela", () => {
  const scene = read("ios", "App", "App", "SceneDelegate.swift");
  assert.match(scene, /window\.backgroundColor = \.white/, "nada de preto por trás da página");
  assert.match(scene, /UIStoryboard\(name: "LaunchScreen", bundle: nil\)/, "a capa é a própria tela de abertura");
  assert.match(scene, /static let message = "pmLaunchCover"/, "o mesmo nome que a página usa");
  assert.match(scene, /removeScriptMessageHandler\(forName: LaunchCover\.message\)/);
  // Sem aviso da página, a capa sai sozinha: depois de a página carregar, ou no limite.
  assert.match(scene, /observe\(\\\.isLoading/);
  assert.match(scene, /asyncAfter\(deadline: \.now\(\) \+ LaunchCover\.afterLoad\)/);
  assert.match(scene, /asyncAfter\(deadline: \.now\(\) \+ LaunchCover\.limit\)/);
  const page = readFileSync(path.join(repo, "app", "src", "app-launch.js"), "utf8");
  assert.match(page, /export const LAUNCH_MESSAGE = "pmLaunchCover";/);
});

test("Android: ícones em todas as densidades, com as cartas dentro do círculo seguro", async () => {
  for (const [density, scale] of Object.entries(DENSITIES)) {
    const legacy = Math.round(LEGACY_ICON_DP * scale);
    assert.deepEqual(await size(res(`mipmap-${density}`, "ic_launcher.png")), [legacy, legacy]);
    assert.deepEqual(await size(res(`mipmap-${density}`, "ic_launcher_round.png")), [legacy, legacy]);
    const canvas = Math.round(ADAPTIVE_ICON_DP * scale);
    assert.deepEqual(await size(res(`mipmap-${density}`, "ic_launcher_background.png")), [canvas, canvas]);
    const foreground = res(`mipmap-${density}`, "ic_launcher_foreground.png");
    assert.deepEqual(await size(foreground), [canvas, canvas]);
    const { data, info } = await sharp(foreground).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const safeRadius = (ADAPTIVE_SAFE_DIAMETER_DP * scale) / 2;
    let opaque = 0;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (data[(y * info.width + x) * 4 + 3] === 0) continue;
        opaque++;
        const distance = Math.hypot(x + 0.5 - info.width / 2, y + 0.5 - info.height / 2);
        assert.ok(distance <= safeRadius + 1, `${density}: pixel visível fora do círculo seguro (${x}, ${y})`);
      }
    }
    assert.ok(opaque > info.width * info.height * 0.1, `${density}: a frente do ícone tem as cartas`);
  }
  for (const name of ["ic_launcher.xml", "ic_launcher_round.xml"]) {
    const xml = readFileSync(res("mipmap-anydpi-v26", name), "utf8");
    assert.match(xml, /<background android:drawable="@mipmap\/ic_launcher_background"\/>/);
    assert.match(xml, /<foreground android:drawable="@mipmap\/ic_launcher_foreground"\/>/);
  }
});

test("Android: abertura branca com o símbolo, sem as imagens esticadas do modelo", async () => {
  for (const [density, scale] of Object.entries(DENSITIES)) {
    const side = Math.round(SPLASH_ICON_DP * scale);
    assert.deepEqual(await size(res(`drawable-${density}`, "splash_icon.png")), [side, side]);
  }
  const leftovers = readdirSync(res()).filter((folder) => existsSync(res(folder, "splash.png")));
  assert.deepEqual(leftovers, []);
  const splash = readFileSync(res("drawable", "splash.xml"), "utf8");
  assert.match(splash, /@android:color\/white/);
  assert.match(splash, /<bitmap android:gravity="center" android:src="@drawable\/splash_icon" \/>/);
  const styles = read("android", "app", "src", "main", "res", "values", "styles.xml");
  assert.match(styles, /<item name="windowSplashScreenBackground">@android:color\/white<\/item>/);
  assert.match(styles, /<item name="windowSplashScreenAnimatedIcon">@drawable\/splash_icon<\/item>/);
});

test("a cópia da web e a configuração copiada ficam fora do git", () => {
  const ios = read("ios", ".gitignore");
  for (const entry of ["App/App/public", "App/App/capacitor.config.json", "App/App/config.xml"]) assert.ok(ios.split("\n").includes(entry), entry);
  const android = read("android", ".gitignore");
  for (const entry of ["app/src/main/assets/public", "app/src/main/assets/capacitor.config.json", "app/src/main/assets/capacitor.plugins.json", "build/"]) {
    assert.ok(android.split("\n").includes(entry), entry);
  }
  assert.ok(readFileSync(path.join(repo, ".dockerignore"), "utf8").split("\n").includes("mobile"), "mobile fora do contexto das imagens Docker");
});
