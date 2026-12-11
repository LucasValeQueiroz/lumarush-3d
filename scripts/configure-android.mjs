import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Configures the generated Capacitor Android project for LumaRush 3D with full
 * native Android Gaming optimizations:
 * - Enforces minSdkVersion = 29 (Android 10+) and compile/targetSdkVersion = 34
 * - Classifies app officially as a Game (appCategory="game", isGame="true",
 *   game_mode_config.xml) so Samsung Game Booster, Xiaomi Game Turbo, Motorola
 *   Gametime & Android Game Dashboard recognize and boost the app automatically
 * - Requests expanded RAM heap (largeHeap="true") and OpenGL ES 3.0 / WebGL 2
 * - Generates a native gaming MainActivity.java (immersive sticky fullscreen,
 *   notch/cutout support, keep-screen-on, max refresh rate 60/90/120Hz,
 *   WebView hardware layer tuning, and Android 12+ GameManager mode bridge)
 * - Installs the LumaRush 3D launcher icon from build/icon.png
 * - Configures release APK signing via environment variables when present
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ANDROID_DIR = process.env.LUMARUSH_ANDROID_DIR
  ? path.resolve(process.env.LUMARUSH_ANDROID_DIR)
  : path.join(ROOT_DIR, 'android');

if (!fs.existsSync(ANDROID_DIR)) {
  console.error(`android/ directory not found at ${ANDROID_DIR}. Run \`npx cap add android\` first.`);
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
  console.log('Updated android/variables.gradle -> minSdkVersion = 29 (Android 10+), targetSdk = 34');
}

// 2. Create res/xml/game_mode_config.xml for Android Game Mode API (Performance + Battery modes)
const xmlDir = path.join(ANDROID_DIR, 'app', 'src', 'main', 'res', 'xml');
fs.mkdirSync(xmlDir, { recursive: true });
const gameModeXmlPath = path.join(xmlDir, 'game_mode_config.xml');
fs.writeFileSync(
  gameModeXmlPath,
  `<?xml version="1.0" encoding="utf-8"?>
<game-mode-config xmlns:android="http://schemas.android.com/apk/res/android"
    android:supportsBatteryGameMode="true"
    android:supportsPerformanceGameMode="true" />
`,
  'utf8',
);
console.log('Created res/xml/game_mode_config.xml (Performance & Battery Game Modes)');

// 3. Update AndroidManifest.xml with official Game classification, largeHeap, GLES 3.0 & landscape
const manifestPath = path.join(ANDROID_DIR, 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');

  if (!manifest.includes('android:glEsVersion=')) {
    manifest = manifest.replace(
      '<application',
      '<uses-feature android:glEsVersion="0x00030000" android:required="true" />\n\n    <application',
    );
  }

  const appAttrs = [
    ['android:appCategory=', 'android:appCategory="game"'],
    ['android:isGame=', 'android:isGame="true"'],
    ['android:largeHeap=', 'android:largeHeap="true"'],
    ['android:hardwareAccelerated=', 'android:hardwareAccelerated="true"'],
  ];
  for (const [check, attr] of appAttrs) {
    if (!manifest.includes(check)) {
      manifest = manifest.replace('<application', `<application\n        ${attr}`);
    }
  }

  if (!manifest.includes('android.game_mode_config')) {
    manifest = manifest.replace(
      '</application>',
      '        <meta-data\n            android:name="android.game_mode_config"\n            android:resource="@xml/game_mode_config" />\n    </application>',
    );
  }

  if (!manifest.includes('android:screenOrientation=')) {
    manifest = manifest.replace(
      'android:name=".MainActivity"',
      'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"\n            android:resizeableActivity="false"',
    );
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Updated AndroidManifest.xml -> game category, largeHeap, GLES 3.0, game_mode_config & sensorLandscape');
}

// 4. Generate native gaming MainActivity.java (immersive fullscreen, high refresh rate, WebView GPU tuning, GameManager)
const mainActivityPath = path.join(
  ANDROID_DIR,
  'app',
  'src',
  'main',
  'java',
  'com',
  'lumairam',
  'lumarush3d',
  'MainActivity.java',
);
fs.mkdirSync(path.dirname(mainActivityPath), { recursive: true });
fs.writeFileSync(
  mainActivityPath,
  `package com.lumairam.lumarush3d;

import android.app.GameManager;
import android.app.GameState;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        window.getDecorView().setBackgroundColor(Color.parseColor("#0f172a"));

        WindowManager.LayoutParams lp = window.getAttributes();
        lp.layoutInDisplayCutoutMode =
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;

        // Request native high refresh rate up to 120 Hz at current resolution (60/90/120Hz)
        Display display = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
            ? getDisplay()
            : getWindowManager().getDefaultDisplay();
        if (display != null) {
            Display.Mode current = display.getMode();
            Display.Mode best = current;
            for (Display.Mode mode : display.getSupportedModes()) {
                if (mode.getPhysicalWidth() == current.getPhysicalWidth()
                    && mode.getPhysicalHeight() == current.getPhysicalHeight()
                    && mode.getRefreshRate() <= 120.5f
                    && mode.getRefreshRate() > best.getRefreshRate()) {
                    best = mode;
                }
            }
            lp.preferredDisplayModeId = best.getModeId();
            lp.preferredRefreshRate = Math.min(120f, best.getRefreshRate());
        }
        window.setAttributes(lp);

        // Android 15-16 (API 35+): keep LTPO display boosted to 120 Hz during touch gameplay
        // Invoked via reflection so Capacitor's compileSdk 34 builds cleanly with zero symbol errors
        if (Build.VERSION.SDK_INT >= 35) {
            try {
                Window.class
                    .getMethod("setFrameRateBoostOnTouchEnabled", boolean.class)
                    .invoke(window, true);
            } catch (Throwable ignored) {
                // Unsupported on older Android builds
            }
        }

        // Android 11–16: minimize display post-processing for lowest touch-to-photon input latency
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setPreferMinimalPostProcessing(true);
        }

        // Android 13–16: signal initial loading boost to GameManager / ADPF
        reportAndroidGameState("loading");

        enableImmersiveFullscreen();
    }

    @Override
    public void onStart() {
        super.onStart();
        configureGamingWebView();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enableImmersiveFullscreen();
            syncAndroidGameMode();
        }
    }

    private void enableImmersiveFullscreen() {
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }
    }

    private void configureGamingWebView() {
        if (getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;

        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setBackgroundColor(Color.parseColor("#0f172a"));

        WebSettings settings = webView.getSettings();
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setDomStorageEnabled(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        webView.addJavascriptInterface(new AndroidGameBridge(), "AndroidGameBridge");
        syncAndroidGameMode();
    }

    private void reportAndroidGameState(String state) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        GameManager gm = getSystemService(GameManager.class);
        if (gm == null) return;
        if ("loading".equals(state)) {
            gm.setGameState(new GameState(true, GameState.MODE_NONE));
        } else if ("gameplay".equals(state)) {
            gm.setGameState(new GameState(false, GameState.MODE_GAMEPLAY_UNINTERRUPTIBLE));
        } else {
            gm.setGameState(new GameState(false, GameState.MODE_NONE));
        }
    }

    private final class AndroidGameBridge {
        @JavascriptInterface
        public void setGameState(String state) {
            runOnUiThread(() -> reportAndroidGameState(state));
        }
    }

    private void syncAndroidGameMode() {
        if (getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;

        String modeLabel = "standard";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            GameManager gm = getSystemService(GameManager.class);
            if (gm != null) {
                int gmMode = gm.getGameMode();
                if (gmMode == GameManager.GAME_MODE_PERFORMANCE) {
                    modeLabel = "performance";
                } else if (gmMode == GameManager.GAME_MODE_BATTERY) {
                    modeLabel = "battery";
                }
            }
        }
        final String js = "window.__ANDROID_GAME_MODE__='" + modeLabel + "';"
            + "window.dispatchEvent(new CustomEvent('androidgamemode',{detail:'" + modeLabel + "'}));";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }
}
`,
  'utf8',
);
console.log('Generated native gaming MainActivity.java (fullscreen, 90/120Hz, GPU WebView, GameManager)');

// 5. Copy build/icon.png into mipmap launcher icon folders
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

// 6. Configure release signing in android/app/build.gradle using env vars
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
