const fs = require('fs');
const {addVideoPlayerAlias} = require('./video-player-intents');
const path = require('path');
const {
  withAndroidManifest,
  withAndroidStyles,
  withDangerousMod,
  withMainActivity,
} = require('expo/config-plugins');

const variants = [
  {id: 'White', color: '#FFF5F3EE', bgStart: '#12151C', bgEnd: '#07080B', enabled: false},
  {id: 'Tomato', color: '#FFE5484D', bgStart: '#3A0F13', bgEnd: '#150709', enabled: false},
  {id: 'Gray', color: '#FFA6ACB8', bgStart: '#242831', bgEnd: '#0F1116', enabled: false},
  {id: 'Blue', color: '#FF4E92F9', bgStart: '#102444', bgEnd: '#070F1C', enabled: false},
  {id: 'Lavender', color: '#FFB2A4D4', bgStart: '#2A2142', bgEnd: '#100C1A', enabled: false},
];

const setStyleItem = (style, name, value) => {
  style.item = Array.isArray(style.item) ? style.item : [];
  const existing = style.item.find(item => item?.$?.name === name);
  if (existing) {
    existing._ = value;
    return;
  }
  style.item.push({$: {name}, _: value});
};

const upsertStyle = (styles, name, parent, items = []) => {
  let style = styles.find(entry => entry?.$?.name === name);
  if (!style) {
    style = {$: {name}, item: []};
    styles.push(style);
  }
  if (parent) {
    style.$.parent = parent;
  }
  for (const [itemName, value] of items) {
    setStyleItem(style, itemName, value);
  }
};

const createLauncherAlias = (
  packageName,
  variant,
  name = `.Launcher${variant.id}`,
  enabled = variant.enabled,
) => ({
  $: {
    'android:name': name,
    'android:enabled': String(enabled),
    'android:exported': 'true',
    'android:icon': `@drawable/ic_launcher_${variant.id.toLowerCase()}`,
    'android:roundIcon': `@drawable/ic_launcher_${variant.id.toLowerCase()}`,
    'android:banner': `@drawable/tv_banner_${variant.id.toLowerCase()}`,
    'android:targetActivity': '.MainActivity',
    'android:theme': `@style/BootTheme.${variant.id}`,
  },
  'intent-filter': [
    {
      action: [{$: {'android:name': 'android.intent.action.MAIN'}}],
      category: [
        {$: {'android:name': 'android.intent.category.LAUNCHER'}},
        {$: {'android:name': 'android.intent.category.LEANBACK_LAUNCHER'}},
      ],
    },
  ],
});

const removeLauncherIntent = activity => {
  activity['intent-filter'] = (activity['intent-filter'] || []).filter(
    filter =>
      !filter.action?.some(
        action => action?.$?.['android:name'] === 'android.intent.action.MAIN',
      ),
  );
};

const withLauncherManifest = config =>
  withAndroidManifest(config, manifestConfig => {
    const application = manifestConfig.modResults.manifest.application?.[0];
    if (!application) {
      return manifestConfig;
    }
    // TV artwork belongs to the selected launcher alias. A fixed application
    // banner lets TV launchers keep showing the default color after alias changes.
    delete application.$['android:banner'];
    const mainActivity = application.activity?.find(
      activity => activity?.$?.['android:name'] === '.MainActivity',
    );
    if (mainActivity) {
      removeLauncherIntent(mainActivity);
      delete mainActivity.$['android:banner'];
      mainActivity.$['android:theme'] = '@style/BootTheme';
    }
    // The install-time entry is a separate white alias. Every selectable color,
    // white included, starts disabled so switching always enables a component
    // that was off. Google TV keeps the previous banner when the newly enabled
    // alias is one the manifest already enables.
    const packageName = manifestConfig.android?.package;
    application['activity-alias'] = [
      createLauncherAlias(packageName, variants[0], '.LauncherDefault', true),
      ...variants.map(variant => createLauncherAlias(packageName, variant)),
    ];
    addVideoPlayerAlias(application);
    return manifestConfig;
  });

const withLauncherStyles = config =>
  withAndroidStyles(config, stylesConfig => {
    const styles = stylesConfig.modResults.resources.style || [];
    stylesConfig.modResults.resources.style = styles;
    upsertStyle(styles, 'BootTheme', 'BootTheme.White');
    const bootTheme = styles.find(style => style?.$?.name === 'BootTheme');
    if (bootTheme) {
      bootTheme.item = [];
    }
    upsertStyle(styles, 'BootTheme.Base', 'Theme.BootSplash.EdgeToEdge', [
      ['postBootSplashTheme', '@style/AppTheme'],
      ['bootSplashBackground', '@color/bootsplash_background'],
      ['android:windowBackground', '@drawable/vega_bootsplash_background'],
    ]);
    for (const variant of variants) {
      upsertStyle(styles, `BootTheme.${variant.id}`, 'BootTheme.Base', [
        [
          'bootSplashLogo',
          `@drawable/bootsplash_logo_${variant.id.toLowerCase()}`,
        ],
      ]);
    }
    return stylesConfig;
  });

const bootThemeMethod = `  private fun getBootTheme(): Int {
    val launchedAlias = intent?.component?.className?.substringAfterLast('.')
    val selectedIcon = getSharedPreferences("vega_launcher", MODE_PRIVATE)
      .getString("icon", null) ?: when (launchedAlias) {
      "LauncherWhite" -> "white"
      "LauncherTomato" -> "tomato"
      "LauncherGray" -> "gray"
      "LauncherBlue" -> "blue"
      "LauncherLavender" -> "lavender"
      else -> "white"
    }
    return when (selectedIcon) {
      "tomato" -> R.style.BootTheme_Tomato
      "gray" -> R.style.BootTheme_Gray
      "blue" -> R.style.BootTheme_Blue
      "lavender" -> R.style.BootTheme_Lavender
      else -> R.style.BootTheme_White
    }
  }

`;

const enterAnimationCompleteMethod = `  override fun onEnterAnimationComplete() {
    super.onEnterAnimationComplete()
    AnimatedSplashHandoff.onEnterAnimationComplete(this)
  }

`;

const bootSplashInitialization = `val bootTheme = getBootTheme()
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
      splashScreen.setSplashScreenTheme(bootTheme)
    }
    if (!AnimatedSplashHandoff.install(this, bootTheme)) {
      RNBootSplash.init(this, bootTheme)
    }`;

const patchBootSplashInitialization = contents => {
  let updated = contents
    .replace(
      /RNBootSplash\.init\(this,\s*(?:R\.style\.BootTheme|getBootTheme\(\))\)/,
      bootSplashInitialization,
    )
    .replace(
      /RNBootSplash\.init\(this, bootTheme\)\r?\n    AnimatedSplashHandoff\.install\(this\)/,
      'if (!AnimatedSplashHandoff.install(this, bootTheme)) {\n      RNBootSplash.init(this, bootTheme)\n    }',
    )
    .replace(
      /(?<!  )RNBootSplash\.init\(this, bootTheme\)(?!\r?\n    \})/,
      'if (!AnimatedSplashHandoff.install(this, bootTheme)) {\n      RNBootSplash.init(this, bootTheme)\n    }',
    );
  if (!updated.includes('override fun onEnterAnimationComplete()')) {
    updated = updated.replace(
      /  override fun onCreate\(savedInstanceState: Bundle\?\)/,
      match => `${enterAnimationCompleteMethod}${match}`,
    );
  }
  return updated;
};

const withLauncherMainActivity = config =>
  withMainActivity(config, activityConfig => {
    let contents = activityConfig.modResults.contents;
    if (contents.includes('private fun getBootTheme()')) {
      contents = contents.replace(/  private fun getBootTheme\(\): Int \{[\s\S]*?\r?\n  \}\r?\n(?:\r?\n)?/, bootThemeMethod);
    } else {
      contents = contents.replace(
        /class MainActivity\s*:\s*ReactActivity\(\)\s*\{\n/,
        match => `${match}${bootThemeMethod}`,
      );
    }
    activityConfig.modResults.contents = patchBootSplashInitialization(contents);
    return activityConfig;
  });

const writeLauncherResources = resRoot => {
  const drawable = path.join(resRoot, 'drawable');
  const drawableV26 = path.join(resRoot, 'drawable-v26');
  fs.mkdirSync(drawable, {recursive: true});
  fs.mkdirSync(drawableV26, {recursive: true});
  for (const variant of variants) {
    const id = variant.id.toLowerCase();
    fs.writeFileSync(
      path.join(drawable, `ic_launcher_background_${id}.xml`),
      `<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:angle="270"
        android:startColor="${variant.bgStart}"
        android:endColor="${variant.bgEnd}" />
</shape>\n`,
    );
    fs.writeFileSync(
      path.join(drawable, `ic_launcher_foreground_${id}.xml`),
      `<inset xmlns:android="http://schemas.android.com/apk/res/android"
    android:inset="2%">
    <bitmap
        android:gravity="fill"
        android:src="@mipmap/ic_launcher_foreground" />
</inset>\n`,
    );
    fs.writeFileSync(
      path.join(drawableV26, `ic_launcher_${id}.xml`),
      `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background_${id}" />
    <foreground android:drawable="@drawable/ic_launcher_foreground_${id}" />
</adaptive-icon>\n`,
    );
  }
};

const writeAakSplashResources = (projectRoot, resRoot) => {
  const androidXml = '<?xml version="1.0" encoding="utf-8"?>\n';
  const drawable = path.join(resRoot, 'drawable');
  const valuesV31 = path.join(resRoot, 'values-v31');
  fs.mkdirSync(drawable, {recursive: true});
  fs.mkdirSync(valuesV31, {recursive: true});

  fs.writeFileSync(
    path.join(drawable, 'vega_bootsplash_background.xml'),
    `${androidXml}<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="?attr/bootSplashBackground" />
  <item android:drawable="?attr/bootSplashLogo" android:gravity="center" />
</layer-list>\n`,
  );

  fs.writeFileSync(
    path.join(valuesV31, 'vega_splash.xml'),
    `${androidXml}<resources>
${variants
  .map(
    variant => `  <style name="BootTheme.${variant.id}" parent="BootTheme.Base">
    <item name="bootSplashLogo">@drawable/bootsplash_logo_${variant.id.toLowerCase()}</item>
    <item name="android:windowSplashScreenAnimatedIcon">@drawable/bootsplash_logo_${variant.id.toLowerCase()}</item>
  </style>`,
  )
  .join('\n')}
</resources>\n`,
  );

  for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
    const bucket = `drawable-${density}`;
    const srcBucket = path.join(projectRoot, 'assets', 'bootsplash', 'android', bucket);
    const dstBucket = path.join(resRoot, bucket);
    if (!fs.existsSync(srcBucket)) continue;
    fs.mkdirSync(dstBucket, {recursive: true});
    for (const file of fs.readdirSync(srcBucket)) {
      if (!file.endsWith('.png')) continue;
      fs.copyFileSync(path.join(srcBucket, file), path.join(dstBucket, file));
    }
  }

  for (const variant of variants) {
    const id = variant.id.toLowerCase();
    for (const stale of [
      `bootsplash_logo_${id}.xml`,
      `bootsplash_motion_${id}.xml`,
      `bootsplash_animated_${id}.xml`,
    ]) {
      const target = path.join(drawable, stale);
      if (fs.existsSync(target)) fs.unlinkSync(target);
    }
  }
  const animatorDir = path.join(resRoot, 'animator');
  if (fs.existsSync(animatorDir)) {
    for (const file of fs.readdirSync(animatorDir)) {
      if (/^bootsplash_.*\.xml$/.test(file)) {
        fs.unlinkSync(path.join(animatorDir, file));
      }
    }
  }
};

const copyTvBannerResources = (projectRoot, resRoot) => {
  const targetDir = path.join(resRoot, 'drawable-nodpi');
  fs.mkdirSync(targetDir, {recursive: true});
  for (const variant of variants) {
    const filename = `tv_banner_${variant.id.toLowerCase()}.png`;
    fs.copyFileSync(
      path.join(projectRoot, 'assets', 'tv-banners', filename),
      path.join(targetDir, filename),
    );
  }
};

const patchGeneratedBootSplashFiles = (projectRoot, packageName) => {
  const mainActivityPath = path.join(
    projectRoot,
    'android',
    'app',
    'src',
    'main',
    'java',
    ...packageName.split('.'),
    'MainActivity.kt',
  );
  const mainActivity = patchBootSplashInitialization(
    fs.readFileSync(mainActivityPath, 'utf8'),
  );
  fs.writeFileSync(mainActivityPath, mainActivity, 'utf8');
};

const withLauncherResources = config =>
  withDangerousMod(config, [
    'android',
    async modConfig => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const resRoot = path.join(
        projectRoot,
        'android',
        'app',
        'src',
        'main',
        'res',
      );
      writeLauncherResources(resRoot);
      copyTvBannerResources(projectRoot, resRoot);
      writeAakSplashResources(projectRoot, resRoot);
      patchGeneratedBootSplashFiles(
        projectRoot,
        modConfig.android?.package || 'com.vega',
      );
      return modConfig;
    },
  ]);

module.exports = function withDynamicLauncherSplash(config) {
  config = withLauncherManifest(config);
  config = withLauncherStyles(config);
  config = withLauncherMainActivity(config);
  return withLauncherResources(config);
};

module.exports.writeLauncherResources = writeLauncherResources;
