package com.vega

import android.content.Intent
import android.os.Handler
import android.os.Looper
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Restarts the React Native runtime in both debug and standalone release builds
 * without killing the Android process or altering package identity.
 */
class AppRestartModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        const val NAME = "AppRestart"
        private const val TAG = "AppRestartModule"
        private const val RELOAD_TIMEOUT_SECONDS = 15L
        private val restarting = AtomicBoolean(false)
        private val executor = Executors.newSingleThreadExecutor { runnable ->
            Thread(runnable, "aak-app-restart").apply { isDaemon = true }
        }
    }

    private val mainHandler = Handler(Looper.getMainLooper())

    override fun getName(): String = NAME

    @ReactMethod
    fun restart(reason: String?, promise: Promise) {
        if (!restarting.compareAndSet(false, true)) {
            promise.resolve(true)
            return
        }

        val safeReason = reason?.takeIf { it.isNotBlank() } ?: "App restart"
        val appContext = reactContext.applicationContext
        val reactHost = (appContext as? ReactApplication)?.reactHost

        if (reactHost == null) {
            relaunchLauncherTask(appContext, promise)
            return
        }

        executor.execute {
            try {
                val reloadTask = reactHost.reload(safeReason)
                val completed = reloadTask.waitForCompletion(RELOAD_TIMEOUT_SECONDS, TimeUnit.SECONDS)
                if (completed && !reloadTask.isFaulted() && !reloadTask.isCancelled()) {
                    restarting.set(false)
                    runCatching { promise.resolve(true) }
                    return@execute
                }
                val fault = reloadTask.getError()
                VegaLog.w(TAG, "ReactHost reload did not complete cleanly (completed=$completed)", fault)
                fallbackDestroyAndRelaunch(reactHost, appContext, safeReason, promise, fault)
            } catch (error: Exception) {
                VegaLog.w(TAG, "ReactHost reload threw; falling back to task relaunch", error)
                fallbackDestroyAndRelaunch(reactHost, appContext, safeReason, promise, error)
            }
        }
    }

    private fun fallbackDestroyAndRelaunch(
        reactHost: ReactHost,
        appContext: android.content.Context,
        reason: String,
        promise: Promise,
        cause: Exception?,
    ) {
        try {
            reactHost.destroy("Restart fallback: $reason", cause) {
                relaunchLauncherTask(appContext, promise)
            }
        } catch (_: Exception) {
            relaunchLauncherTask(appContext, promise)
        }
    }

    private fun relaunchLauncherTask(appContext: android.content.Context, promise: Promise) {
        mainHandler.post {
            try {
                val launchIntent = appContext.packageManager
                    .getLaunchIntentForPackage(appContext.packageName)
                    ?.apply {
                        addFlags(
                            Intent.FLAG_ACTIVITY_NEW_TASK or
                                Intent.FLAG_ACTIVITY_CLEAR_TASK,
                        )
                    }
                if (launchIntent == null) {
                    promise.reject("RESTART_UNAVAILABLE", "Unable to resolve launcher intent for ${appContext.packageName}")
                    return@post
                }
                val activity = reactContext.currentActivity
                if (activity != null && !activity.isFinishing) {
                    activity.startActivity(launchIntent)
                    activity.finish()
                } else {
                    appContext.startActivity(launchIntent)
                }
                runCatching { promise.resolve(true) }
            } catch (error: Exception) {
                runCatching { promise.reject("RESTART_FAILED", error.message, error) }
            } finally {
                restarting.set(false)
            }
        }
    }
}

class AppRestartPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(AppRestartModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
