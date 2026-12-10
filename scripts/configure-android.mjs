import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Configures the generated Capacitor Android project for LumaRush 3D:
 * - Enforces minSdkVersion = 29 (Android 10+) and target/compileSdkVersion = 34
 * - Forces landscape orientation and hardware acceleration for smooth 3D WebGL
 * - Installs the LumaRush 3D launcher icon from build/icon.png
 * - Configures release APK signing via environment variables when present
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(ROOT_DIR, 'android');

if (!fs.existsSync(ANDROID_DIR)) {
  console.error('android/ directory not found. Run `npx cap add android` first.');
  process.exit(1);
}

// 1. Update SDK versions in android/variables.gradle (Android 10+ = API 29)
const varsPath = path.join(ANDROID_DIR, 'variables.gradle');
if (fs.existsSync(varsPath)) {
  let vars = fs.readFileSync(varsPath, 'utf8');
  vars = vars.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 29');
  vars = vars.replace(/compileSdkVersion\s*=\s*\d+/, 'compileSdkVersion = 34');
  vars = vars.replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 34');
  fs.writeFileSync(varsPath, vars, 'utf8');
  console.log('Updated android/variables.gradle -> minSdkVersion = 29 (Android 10+)');
}

// 2. Update AndroidManifest.xml for landscape racing + hardware-accelerated WebGL
const manifestPath = path.join(ANDROID_DIR, 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');

  if (!manifest.includes('android:hardwareAccelerated=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:hardwareAccelerated="true"',
    );
  }

  if (!manifest.includes('android:screenOrientation=')) {
    manifest = manifest.replace(
      'android:name=".MainActivity"',
      'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"',
    );
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Updated AndroidManifest.xml -> sensorLandscape + hardwareAccelerated');
}

// 3. Copy build/icon.png into mipmap launcher icon folders
const iconSrc = path.join(ROOT_DIR, 'build', 'icon.png');
const resDir = path.join(ANDROID_DIR, 'app', 'src', 'main', 'res');
if (fs.existsSync(iconSrc) && fs.existsSync(resDir)) {
  const mipmapDirs = fs
    .readdirSync(resDir)
    .filter((d) => d.startsWith('mipmap-') && !d.includes('anydpi'));

  for (const dir of mipmapDirs) {
    const targetDir = path.join(resDir, dir);
    for (const fileName of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
      const targetFile = path.join(targetDir, fileName);
      if (fs.existsSync(targetFile)) {
        fs.copyFileSync(iconSrc, targetFile);
      }
    }
  }
  console.log('Installed LumaRush 3D launcher icons into Android mipmap directories');
}

// 4. Configure release signing in android/app/build.gradle using env vars
const appGradlePath = path.join(ANDROID_DIR, 'app', 'build.gradle');
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  if (!gradle.includes('LUMARUSH_RELEASE_SIGNING')) {
    const signingBlock = `
    // LUMARUSH_RELEASE_SIGNING
    signingConfigs {
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
`;
    gradle = gradle.replace(
      'release {',
      'release {\n            if (System.getenv("ANDROID_KEYSTORE_PATH")) {\n                signingConfig signingConfigs.release\n            }',
    );
    gradle = gradle.replace('buildTypes {', `${signingBlock}\n    buildTypes {`);
    fs.writeFileSync(appGradlePath, gradle, 'utf8');
    console.log('Configured release signing in android/app/build.gradle');
  }
}
