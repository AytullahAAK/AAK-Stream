const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const RULES = `
# Add any project specific keep options here:

# libtorrent4j (Required for JNI to find the classes and methods)
-keep class org.libtorrent4j.** { *; }
-keep interface org.libtorrent4j.** { *; }
-keep enum org.libtorrent4j.** { *; }

# Keep custom native modules (both com.vega and dynamic package)
-keep class com.vega.** { *; }
`;
// Keep Google Cast SDK options provider, local HTTP server, FFmpegKit & JavascriptInterface under R8.
const EXTRA_RUNTIME_RULES = `
# Keep Google Cast SDK options provider and WebView JavascriptInterface bridges under R8
-keep class com.reactnative.googlecast.** { *; }
-keep class fi.iki.elonen.** { *; }
-keep class com.arthenica.ffmpegkit.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
`;
// org.jitsi:webrtc:155.0.1 omits Dav1dDecoder and its Natives interface,
// but includes a leftover Dav1dDecoderJni stub. No decoder factory uses it.
const WEBRTC_RULES = `
# Optional AV1 JNI stub in the WebRTC data-channel dependency
-dontwarn org.webrtc.Dav1dDecoder$Natives
`;

module.exports = function withProguardRules(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const proguardRulesFile = path.join(
        cfg.modRequest.projectRoot,
        'android',
        'app',
        'proguard-rules.pro'
      );
      
      const packageName = cfg.android?.package || 'com.vega';

      if (fs.existsSync(proguardRulesFile)) {
        let content = fs.readFileSync(proguardRulesFile, 'utf8');
        if (!content.includes('org.libtorrent4j')) {
          content += RULES;
        }
        if (packageName !== 'com.vega' && !content.includes(`-keep class ${packageName}.**`)) {
          content += `\n-keep class ${packageName}.** { *; }\n`;
        }
        if (!content.includes('com.reactnative.googlecast.**')) {
          content += EXTRA_RUNTIME_RULES;
        }
        if (!content.includes('-dontwarn org.webrtc.Dav1dDecoder$Natives')) {
          content += WEBRTC_RULES;
        }
        fs.writeFileSync(proguardRulesFile, content, 'utf8');
      }
      return cfg;
    },
  ]);
};
