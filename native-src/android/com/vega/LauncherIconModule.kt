package com.vega

import android.app.UiModeManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import android.util.Log
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.util.concurrent.Executors

class LauncherIconModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext), LifecycleEventListener {
    companion object {
        private const val PREFS = "vega_launcher"
        private const val PREF_ICON = "icon"

        // Enabled by the manifest until the user picks a color, then always disabled.
        private const val DEFAULT_ALIAS = "LauncherDefault"

        private val ALIASES = mapOf(
            "white" to "LauncherWhite",
            "tomato" to "LauncherTomato",
            "gray" to "LauncherGray",
            "blue" to "LauncherBlue",
            "lavender" to "LauncherLavender",
        )
        private val ALL_ALIASES = ALIASES.values + DEFAULT_ALIAS
    }

    private val isTv: Boolean
        get() = (reactApplicationContext.getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager)
            ?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION

    // TV launchers redraw the banner on every alias change, so TV applies only the
    // last selection, when the user leaves Vega.
    private var pendingTvIcon: String? = null
    @Volatile
    private var lastSyncedIcon: String? = null
    private val aliasExecutor = Executors.newSingleThreadExecutor { runnable ->
        Thread(runnable, "VegaLauncherIcon").apply { isDaemon = true }
    }

    init {
        reactContext.addLifecycleEventListener(this)
    }

    override fun getName(): String = "LauncherIconModule"

    @Synchronized
    @ReactMethod
    fun setIcon(icon: String, promise: Promise) {
        val splashThemes = mapOf(
            "white" to R.style.BootTheme_White,
            "tomato" to R.style.BootTheme_Tomato,
            "gray" to R.style.BootTheme_Gray,
            "blue" to R.style.BootTheme_Blue,
            "lavender" to R.style.BootTheme_Lavender,
        )
        val selectedAlias = ALIASES[icon]
        val selectedSplashTheme = splashThemes[icon]
        if (selectedAlias == null || selectedSplashTheme == null) {
            promise.reject("LAUNCHER_ICON_ERROR", "Unknown launcher icon: $icon")
            return
        }

        try {
            // Android 12+ creates the first splash frame before MainActivity.onCreate.
            // Persist its native theme now so it matches RNBootSplash on the next launch.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                reactApplicationContext.currentActivity
                    ?.splashScreen
                    ?.setSplashScreenTheme(selectedSplashTheme)
            }
            reactApplicationContext
                .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(PREF_ICON, icon)
                .apply()
            lastSyncedIcon = null
            if (isTv) {
                pendingTvIcon = icon
            } else {
                applyLauncherAlias(selectedAlias)
                lastSyncedIcon = icon
            }
            promise.resolve(icon)
        } catch (error: Exception) {
            promise.reject("LAUNCHER_ICON_ERROR", error.message, error)
        }
    }

    private fun component(alias: String): ComponentName {
        val packageName = reactApplicationContext.packageName
        return ComponentName(packageName, "$packageName.$alias")
    }

    private fun isAliasEnabled(packageManager: PackageManager, alias: String): Boolean =
        when (packageManager.getComponentEnabledSetting(component(alias))) {
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
            PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> alias == DEFAULT_ALIAS
            else -> false
        }

    private fun applyLauncherAlias(selectedAlias: String) {
        val packageManager = reactApplicationContext.packageManager
        // Change only aliases in the wrong state; every change makes launchers reload.
        val changes = ALL_ALIASES.filter { alias ->
            isAliasEnabled(packageManager, alias) != (alias == selectedAlias)
        }
        if (changes.isEmpty()) return
        val stateOf = { alias: String ->
            if (alias == selectedAlias) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
            else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            packageManager.setComponentEnabledSettings(changes.map { alias ->
                PackageManager.ComponentEnabledSetting(
                    component(alias),
                    stateOf(alias),
                    PackageManager.DONT_KILL_APP,
                )
            })
        } else {
            // Enable the new alias first so the app always has a launcher entry.
            changes.sortedByDescending { it == selectedAlias }.forEach { alias ->
                packageManager.setComponentEnabledSetting(
                    component(alias),
                    stateOf(alias),
                    PackageManager.DONT_KILL_APP,
                )
            }
        }
    }

    @Synchronized
    private fun applyIcon(icon: String) {
        try {
            applyLauncherAlias(ALIASES[icon] ?: return)
        } catch (error: Exception) {
            VegaLog.w("LauncherIconModule", "Could not apply launcher color", error)
        }
    }

    override fun onHostResume() {
        // Bring the aliases in line with the saved color off the UI thread so PackageManager
        // Binder IPC never delays app resume frames.
        if (pendingTvIcon != null) return
        val knownSynced = lastSyncedIcon
        aliasExecutor.execute {
            val savedIcon = reactApplicationContext
                .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString(PREF_ICON, null) ?: return@execute
            if (savedIcon == knownSynced) return@execute
            applyIcon(savedIcon)
            lastSyncedIcon = savedIcon
        }
    }

    @Synchronized
    override fun onHostPause() {
        val icon = pendingTvIcon ?: return
        pendingTvIcon = null
        aliasExecutor.execute {
            applyIcon(icon)
            lastSyncedIcon = icon
        }
    }

    override fun onHostDestroy() {
        onHostPause()
    }

    override fun invalidate() {
        aliasExecutor.shutdown()
        super.invalidate()
    }
}

class LauncherIconPackage : com.facebook.react.ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
        return listOf(LauncherIconModule(reactContext))
    }

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
        return emptyList()
    }
}
