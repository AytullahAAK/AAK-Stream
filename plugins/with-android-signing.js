const fs = require('fs');
const path = require('path');
const {withDangerousMod} = require('expo/config-plugins');

/**
 * Adds release signing configuration that reads from env vars after prebuild.
 * Uses a Gradle file that applies signing config during the android block evaluation.
 */
module.exports = function withAndroidSigning(config) {
  return withDangerousMod(config, [
    'android',
    async cfg => {
      const projectRoot = cfg.modRequest.projectRoot;
      const appDir = path.join(projectRoot, 'android', 'app');
      const buildGradle = path.join(appDir, 'build.gradle');
      const signingGradle = path.join(appDir, 'with-signing.gradle');

      // Auto-copy keystore to android/app if it exists
      const keystoreSrc = path.join(projectRoot, 'vega-key.keystore');
      const keystoreDest = path.join(appDir, 'vega-key.keystore');
      if (fs.existsSync(keystoreSrc)) {
        fs.copyFileSync(keystoreSrc, keystoreDest);
      }

      // Create signing gradle that extends signingConfigs during android block
      const signingContent = `// Auto-applied by with-android-signing config plugin
def envStoreFile = System.getenv('MYAPP_UPLOAD_STORE_FILE')?.trim()
def envStorePassword = System.getenv('MYAPP_UPLOAD_STORE_PASSWORD')
def envKeyAlias = System.getenv('MYAPP_UPLOAD_KEY_ALIAS')?.trim()
def envKeyPassword = System.getenv('MYAPP_UPLOAD_KEY_PASSWORD')

def signingEnvStatus = [
    MYAPP_UPLOAD_STORE_FILE    : (envStoreFile != null && !envStoreFile.isEmpty()),
    MYAPP_UPLOAD_STORE_PASSWORD: (envStorePassword != null && !envStorePassword.isEmpty()),
    MYAPP_UPLOAD_KEY_ALIAS     : (envKeyAlias != null && !envKeyAlias.isEmpty()),
    MYAPP_UPLOAD_KEY_PASSWORD  : (envKeyPassword != null && !envKeyPassword.isEmpty()),
]
def hasAnySigningEnv = signingEnvStatus.values().any { it }
def hasAllSigningEnv = signingEnvStatus.values().every { it }
def resolvedStoreFile = envStoreFile ? file(envStoreFile) : null
def hasValidLocalReleaseKeystore = hasAllSigningEnv && resolvedStoreFile != null && resolvedStoreFile.isFile()

android {
    signingConfigs {
        release {
            if (hasValidLocalReleaseKeystore) {
                storeFile resolvedStoreFile
                storePassword envStorePassword
                keyAlias envKeyAlias
                keyPassword envKeyPassword
                println "Release signing config configured cleanly (\${resolvedStoreFile.name})"
            }
        }
    }
}

afterEvaluate {
    def releaseSigningConfig = android.signingConfigs.release
    def hasInjectedSigning = project.hasProperty('android.injected.signing.store.file') &&
        file(project.property('android.injected.signing.store.file')).isFile()

    if (hasValidLocalReleaseKeystore) {
        android.buildTypes.release.signingConfig = releaseSigningConfig
    } else if (hasInjectedSigning) {
        println "Release signing configured via injected Gradle signing properties."
    } else if (hasAnySigningEnv) {
        def missingVars = signingEnvStatus.findAll { !it.value }.keySet()
        if (!missingVars.isEmpty()) {
            println "Release signing incomplete; missing: \${missingVars.join(', ')} (debug keystore fallback disabled)."
        } else if (resolvedStoreFile != null && !resolvedStoreFile.isFile()) {
            println "Release signing keystore file not found at \${resolvedStoreFile.path} (debug keystore fallback disabled)."
        }
    } else {
        println "Release signing credentials not set; distributable Release packaging will fail (debug keystore fallback disabled)."
    }
}

gradle.taskGraph.whenReady { graph ->
    def releasePackagingTaskNames = [
        'assembleRelease',
        'packageRelease',
        'bundleRelease',
        'packageReleaseBundle',
        'signReleaseBundle',
        'validateSigningRelease',
    ] as Set
    boolean buildingDistributableRelease = graph.allTasks.any { task ->
        task.project.path == project.path && task.name in releasePackagingTaskNames
    }
    if (!buildingDistributableRelease) {
        return
    }
    def releaseSigningConfig = android.signingConfigs.release
    def hasInjectedSigning = project.hasProperty('android.injected.signing.store.file') &&
        file(project.property('android.injected.signing.store.file')).isFile()
    def hasConfiguredReleaseSigning =
        (releaseSigningConfig.storeFile != null && releaseSigningConfig.storeFile.isFile()) ||
        hasInjectedSigning
    if (!hasConfiguredReleaseSigning) {
        def details = []
        def missingVars = signingEnvStatus.findAll { !it.value }.keySet()
        if (!missingVars.isEmpty()) {
            details << "Missing environment variable(s): \${missingVars.join(', ')}"
        }
        if (envStoreFile && (resolvedStoreFile == null || !resolvedStoreFile.isFile())) {
            details << "Keystore file not found at MYAPP_UPLOAD_STORE_FILE=\${envStoreFile}"
        }
        throw new GradleException(
            "Refusing to build unsigned or debug-signed Release APK/AAB. " +
            details.join('; ') +
            ". Set MYAPP_UPLOAD_STORE_FILE, MYAPP_UPLOAD_STORE_PASSWORD, MYAPP_UPLOAD_KEY_ALIAS, and MYAPP_UPLOAD_KEY_PASSWORD."
        )
    }
}
`;
      fs.writeFileSync(signingGradle, signingContent, 'utf8');

      // Idempotently add apply from with-signing.gradle
      let gradleText = fs.readFileSync(buildGradle, 'utf8');
      if (!gradleText.includes("apply from: 'with-signing.gradle'")) {
        // Find the last apply from line and add our line after it
        const applyFromLines = gradleText.match(/apply from: '[^']+'/g);
        if (applyFromLines && applyFromLines.length > 0) {
          const lastApplyFrom = applyFromLines[applyFromLines.length - 1];
          gradleText = gradleText.replace(
            lastApplyFrom,
            `${lastApplyFrom}\napply from: 'with-signing.gradle'`,
          );
        } else {
          // If no apply from lines found, add after React plugin
          gradleText = gradleText.replace(
            /apply plugin: "com\.facebook\.react"/,
            `apply plugin: "com.facebook.react"\napply from: 'with-signing.gradle'`,
          );
        }
        fs.writeFileSync(buildGradle, gradleText, 'utf8');
      }

      // Fix release buildType to use signingConfigs.release instead of debug
      gradleText = fs.readFileSync(buildGradle, 'utf8');
      gradleText = gradleText.replace(
        /release\s*\{[^}]*signingConfig\s+signingConfigs\.debug/,
        match =>
          match.replace('signingConfigs.debug', 'signingConfigs.release'),
      );
      fs.writeFileSync(buildGradle, gradleText, 'utf8');

      return cfg;
    },
  ]);
};
