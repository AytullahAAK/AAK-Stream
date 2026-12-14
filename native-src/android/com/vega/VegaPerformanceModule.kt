package com.vega

import android.app.ActivityManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.display.DisplayManager
import android.os.Build
import android.os.PowerManager
import android.view.Display
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlin.math.roundToInt

/**
 * Lightweight native performance and hardware telemetry bridge for AAK Stream.
 * - Reports display refresh rates, Power Save mode, thermal state, and memory state.
 * - Never alters CPU/GPU clocks or injects fake FPS.
 */
class VegaPerformanceModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext), LifecycleEventListener {

    companion object {
        const val NAME = "VegaPerformance"
        private const val EVENT_STATE_CHANGE = "onVegaPerformanceStateChange"
        private const val EVENT_MEMORY_PRESSURE = "onVegaMemoryPressure"

        @Volatile
        private var instance: VegaPerformanceModule? = null

        fun notifyMemoryPressure(level: Int) {
            instance?.emitMemoryPressure(level)
        }

        private fun thermalLabel(status: Int): String = when (status) {
            0 -> "none"
            1 -> "light"
            2 -> "moderate"
            3 -> "severe"
            4 -> "critical"
            5 -> "emergency"
            6 -> "shutdown"
            else -> "unavailable"
        }
    }

    private val powerManager =
        reactContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
    private val displayManager =
        reactContext.getSystemService(Context.DISPLAY_SERVICE) as? DisplayManager
    private val activityManager =
        reactContext.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager

    private var listenersRegistered = false
    private var thermalListener: Any? = null
    private var powerSaveReceiver: BroadcastReceiver? = null
    private var displayListener: DisplayManager.DisplayListener? = null

    init {
        instance = this
        reactContext.addLifecycleEventListener(this)
    }

    override fun getName(): String = NAME

    override fun getConstants(): Map<String, Any> {
        val state = readCurrentState()
        return hashMapOf(
            "refreshRate" to state.refreshRate.toDouble(),
            "supportedRefreshRates" to state.supportedRefreshRates,
            "isHighRefreshCapable" to state.isHighRefreshCapable,
            "isPowerSaveMode" to state.isPowerSaveMode,
            "thermalStatus" to state.thermalStatus,
            "thermalLabel" to state.thermalLabel,
            "isLowRamDevice" to (activityManager?.isLowRamDevice ?: false),
        )
    }

    private data class Snapshot(
        val refreshRate: Float,
        val supportedRefreshRates: List<Int>,
        val isHighRefreshCapable: Boolean,
        val isPowerSaveMode: Boolean,
        val thermalStatus: Int,
        val thermalLabel: String,
    )

    private fun readDisplay(): Display? {
        val activityDisplay = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            reactContext.currentActivity?.display
        } else {
            @Suppress("DEPRECATION")
            reactContext.currentActivity?.windowManager?.defaultDisplay
        }
        return activityDisplay ?: displayManager?.getDisplay(Display.DEFAULT_DISPLAY)
    }

    private fun readCurrentState(): Snapshot {
        val display = readDisplay()
        val refreshRate = display?.refreshRate ?: 60f
        val modes = runCatching { display?.supportedModes }.getOrNull()
        val supported = if (modes != null && modes.isNotEmpty()) {
            modes.map { it.refreshRate.roundToInt() }.distinct().sorted()
        } else {
            listOf(refreshRate.roundToInt())
        }
        val highRefresh = supported.any { it >= 85 } || refreshRate >= 85f
        val powerSave = runCatching { powerManager?.isPowerSaveMode ?: false }.getOrDefault(false)
        val thermal = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            runCatching { powerManager?.currentThermalStatus ?: -1 }.getOrDefault(-1)
        } else {
            -1
        }
        return Snapshot(
            refreshRate = refreshRate,
            supportedRefreshRates = supported,
            isHighRefreshCapable = highRefresh,
            isPowerSaveMode = powerSave,
            thermalStatus = thermal,
            thermalLabel = thermalLabel(thermal),
        )
    }

    private fun buildStateMap(): WritableMap {
        val snap = readCurrentState()
        val runtime = Runtime.getRuntime()
        val maxMB = (runtime.maxMemory() / (1024.0 * 1024.0))
        val totalAllocatedMB = (runtime.totalMemory() / (1024.0 * 1024.0))
        val freeMB = (runtime.freeMemory() / (1024.0 * 1024.0))
        val usedMB = (totalAllocatedMB - freeMB).coerceAtLeast(0.0)

        val memInfo = ActivityManager.MemoryInfo()
        val hasMemInfo = runCatching {
            activityManager?.getMemoryInfo(memInfo)
            true
        }.getOrDefault(false)

        val ratesArray = Arguments.createArray().apply {
            snap.supportedRefreshRates.forEach { pushInt(it) }
        }

        return Arguments.createMap().apply {
            putDouble("refreshRate", snap.refreshRate.toDouble())
            putArray("supportedRefreshRates", ratesArray)
            putBoolean("isHighRefreshCapable", snap.isHighRefreshCapable)
            putBoolean("isPowerSaveMode", snap.isPowerSaveMode)
            putInt("thermalStatus", snap.thermalStatus)
            putString("thermalLabel", snap.thermalLabel)
            putBoolean("isLowRamDevice", activityManager?.isLowRamDevice ?: false)
            putDouble("heapUsedMB", (usedMB * 10.0).roundToInt() / 10.0)
            putDouble("heapMaxMB", (maxMB * 10.0).roundToInt() / 10.0)
            if (hasMemInfo) {
                putDouble("availMemMB", (memInfo.availMem / (1024.0 * 1024.0)).roundToInt().toDouble())
                putDouble("totalRamMB", (memInfo.totalMem / (1024.0 * 1024.0)).roundToInt().toDouble())
                putBoolean("lowMemory", memInfo.lowMemory)
            }
        }
    }

    private fun emitStateChange() {
        if (!reactContext.hasActiveReactInstance()) return
        runCatching {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_STATE_CHANGE, buildStateMap())
        }
    }

    private fun emitMemoryPressure(level: Int) {
        if (!reactContext.hasActiveReactInstance()) return
        runCatching {
            val map = Arguments.createMap().apply { putInt("level", level) }
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_MEMORY_PRESSURE, map)
        }
    }

    @ReactMethod
    fun getState(promise: Promise) {
        try {
            promise.resolve(buildStateMap())
        } catch (e: Exception) {
            promise.reject("PERF_STATE_ERROR", e.message, e)
        }
    }

    private fun registerOsListeners() {
        if (listenersRegistered) return
        listenersRegistered = true

        val filter = IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                emitStateChange()
            }
        }
        powerSaveReceiver = receiver
        runCatching { reactContext.registerReceiver(receiver, filter) }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val listener = PowerManager.OnThermalStatusChangedListener {
                emitStateChange()
            }
            thermalListener = listener
            runCatching { powerManager?.addThermalStatusListener(listener) }
        }

        val dListener = object : DisplayManager.DisplayListener {
            override fun onDisplayAdded(displayId: Int) {}
            override fun onDisplayRemoved(displayId: Int) {}
            override fun onDisplayChanged(displayId: Int) {
                if (displayId == Display.DEFAULT_DISPLAY) {
                    emitStateChange()
                }
            }
        }
        displayListener = dListener
        runCatching { displayManager?.registerDisplayListener(dListener, null) }
    }

    private fun unregisterOsListeners() {
        if (!listenersRegistered) return
        listenersRegistered = false

        powerSaveReceiver?.let { runCatching { reactContext.unregisterReceiver(it) } }
        powerSaveReceiver = null

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            (thermalListener as? PowerManager.OnThermalStatusChangedListener)?.let { listener ->
                runCatching { powerManager?.removeThermalStatusListener(listener) }
            }
        }
        thermalListener = null

        displayListener?.let { runCatching { displayManager?.unregisterDisplayListener(it) } }
        displayListener = null
    }

    override fun onHostResume() {
        registerOsListeners()
        emitStateChange()
    }

    override fun onHostPause() {
        unregisterOsListeners()
    }

    override fun onHostDestroy() {
        unregisterOsListeners()
    }

    override fun invalidate() {
        if (instance === this) instance = null
        unregisterOsListeners()
        super.invalidate()
    }
}
