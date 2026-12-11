import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('configure-android.mjs configures native Android Game Mode, largeHeap, GLES 3.0, MainActivity and release signing', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumarush-android-test-'));
  try {
    const mockAndroid = path.join(tmpDir, 'android');
    fs.mkdirSync(path.join(mockAndroid, 'app', 'src', 'main', 'res', 'mipmap-hdpi'), { recursive: true });
    fs.writeFileSync(
      path.join(mockAndroid, 'variables.gradle'),
      'ext {\n    minSdkVersion = 22\n    compileSdkVersion = 34\n    targetSdkVersion = 34\n}\n',
    );
    fs.writeFileSync(
      path.join(mockAndroid, 'app', 'src', 'main', 'AndroidManifest.xml'),
      `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="LumaRush 3D">
        <activity android:name=".MainActivity" android:exported="true" />
    </application>
</manifest>
`,
    );
    fs.writeFileSync(
      path.join(mockAndroid, 'app', 'build.gradle'),
      `android {
    buildTypes {
        release {
            minifyEnabled false
        }
    }
}
`,
    );

    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'configure-android.mjs')], {
      env: { ...process.env, LUMARUSH_ANDROID_DIR: mockAndroid },
      stdio: 'pipe',
    });

    const vars = fs.readFileSync(path.join(mockAndroid, 'variables.gradle'), 'utf8');
    assert.match(vars, /minSdkVersion = 29/);
    assert.match(vars, /compileSdkVersion = 34/);
    assert.match(vars, /targetSdkVersion = 34/);

    const manifest = fs.readFileSync(path.join(mockAndroid, 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
    assert.match(manifest, /android:appCategory="game"/);
    assert.match(manifest, /android:isGame="true"/);
    assert.match(manifest, /android:largeHeap="true"/);
    assert.match(manifest, /android:hardwareAccelerated="true"/);
    assert.match(manifest, /android:glEsVersion="0x00030000"/);
    assert.match(manifest, /android\.game_mode_config/);
    assert.match(manifest, /android:screenOrientation="sensorLandscape"/);

    const gmXml = fs.readFileSync(
      path.join(mockAndroid, 'app', 'src', 'main', 'res', 'xml', 'game_mode_config.xml'),
      'utf8',
    );
    assert.match(gmXml, /android:supportsPerformanceGameMode="true"/);
    assert.match(gmXml, /android:supportsBatteryGameMode="true"/);

    const java = fs.readFileSync(
      path.join(mockAndroid, 'app', 'src', 'main', 'java', 'com', 'lumairam', 'lumarush3d', 'MainActivity.java'),
      'utf8',
    );
    assert.match(java, /FLAG_KEEP_SCREEN_ON/);
    assert.match(java, /LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES/);
    assert.match(java, /LAYER_TYPE_HARDWARE/);
    assert.match(java, /GameManager/);
    assert.match(java, /__ANDROID_GAME_MODE__/);

    const gradle = fs.readFileSync(path.join(mockAndroid, 'app', 'build.gradle'), 'utf8');
    const signingPos = gradle.indexOf('signingConfigs {');
    const buildTypesPos = gradle.indexOf('buildTypes {');
    const signingAssignPos = gradle.indexOf('signingConfig signingConfigs.release');
    assert.ok(signingPos > 0 && buildTypesPos > signingPos && signingAssignPos > buildTypesPos);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
