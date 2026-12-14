package com.vega

import android.animation.ValueAnimator
import android.app.Activity
import android.app.Application
import android.app.Dialog
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.Animatable2
import android.graphics.drawable.AnimatedVectorDrawable
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.Drawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.ContextThemeWrapper
import android.view.Gravity
import android.view.View
import android.view.ViewTreeObserver.OnPreDrawListener
import android.view.WindowManager
import android.view.animation.AccelerateInterpolator
import android.view.animation.LinearInterpolator
import android.view.animation.PathInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.annotation.RequiresApi
import androidx.annotation.StyleRes
import androidx.core.content.ContextCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import com.zoontek.rnbootsplash.R as BootSplashR

/**
 * Plays a hardware-accelerated cinematic splash reveal (ambient radial lighting,
 * subtle particle depth, AAK emblem reveal, and wordmark) in a full-screen
 * Dialog after the launcher transition completes, then fades smoothly into Home.
 */
internal object AnimatedSplashHandoff {
    private const val DRAW_DURATION_MS = 1280L
    private const val WORDMARK_DELAY_MS = 280L
    private const val WORDMARK_DURATION_MS = 560L
    private const val ENTER_ANIMATION_FALLBACK_MS = 500L
    private const val ANIMATION_END_BUFFER_MS = 260L
    private const val FADE_OUT_DURATION_MS = 340L
    private const val HARD_CAP_MS = 3200L

    private val CINEMATIC_EASE = PathInterpolator(0.22f, 1f, 0.36f, 1f)
    private val ZOOM_THROUGH_EASE = PathInterpolator(0.32f, 0f, 0.16f, 1f)

    private val mainHandler = Handler(Looper.getMainLooper())
    private val pendingPromises = mutableListOf<Promise>()

    private var active = false
    private var currentActivity: Activity? = null
    private var lifecycleCallbacks: Application.ActivityLifecycleCallbacks? = null
    private var dialog: AnimatedSplashDialog? = null
    private var container: FrameLayout? = null
    private var auraView: CinematicAuraView? = null
    private var ribbonsView: CinemaRibbonsView? = null
    private var particlesView: CinematicParticlesView? = null
    private var logoView: ImageView? = null
    private var wordmarkView: View? = null
    private var splashDrawable: Drawable? = null
    private var animatedDrawable: AnimatedVectorDrawable? = null
    private var animationCallback: Animatable2.AnimationCallback? = null

    private var dialogShown = false
    private var enterAnimationCompleted = false
    private var animationStarted = false
    private var animationFinished = false
    private var hideRequested = false
    private var hideFade = true
    private var hiding = false

    private val enterFallbackRunnable = Runnable {
        if (active && !animationStarted) {
            startAnimationIfReady()
        }
    }

    private val animationEndFallbackRunnable = Runnable {
        onAnimationFinished()
    }

    private val hardCapRunnable = Runnable {
        if (!active) return@Runnable
        animationFinished = true
        hideRequested = true
        maybeDismiss()
    }

    fun install(activity: Activity, @StyleRes bootTheme: Int): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return false
        if (!ValueAnimator.areAnimatorsEnabled()) return false

        val loaded = loadSplashDrawable(activity, bootTheme) ?: return false
        val backgroundColor = resolveBackgroundColor(activity, bootTheme)

        finishAndCleanup()

        applyPostBootSplashTheme(activity)
        setupSplashExit(activity)

        active = true
        currentActivity = activity
        splashDrawable = loaded
        animatedDrawable = loaded as? AnimatedVectorDrawable
        dialogShown = false
        enterAnimationCompleted = false
        animationStarted = false
        animationFinished = false
        hideRequested = false
        hideFade = true
        hiding = false

        holdFirstFrameUntilDialogShown(activity)
        registerDestroyCleanup(activity)

        val splashContainer = createSplashContainer(activity, backgroundColor, loaded)
        val splashDialog = AnimatedSplashDialog(activity, bootTheme, splashContainer)
        container = splashContainer
        dialog = splashDialog

        mainHandler.post {
            if (!active || activity.isFinishing || activity.isDestroyed) {
                finishAndCleanup()
                return@post
            }
            splashDialog.showWithCallback {
                if (!active) return@showWithCallback
                dialogShown = true
                mainHandler.postDelayed(enterFallbackRunnable, ENTER_ANIMATION_FALLBACK_MS)
                mainHandler.postDelayed(hardCapRunnable, HARD_CAP_MS)
                if (enterAnimationCompleted) {
                    startAnimationIfReady()
                }
            }
        }

        return true
    }

    fun onEnterAnimationComplete(activity: Activity) {
        mainHandler.post {
            if (!active || activity !== currentActivity) return@post
            enterAnimationCompleted = true
            startAnimationIfReady()
        }
    }

    fun requestHide(fade: Boolean, promise: Promise? = null) {
        mainHandler.post {
            if (!active) {
                promise?.resolve(true)
                return@post
            }
            if (promise != null) {
                pendingPromises.add(promise)
            }
            if (!hideRequested) {
                hideFade = fade
            } else if (!fade) {
                hideFade = false
            }
            hideRequested = true
            maybeDismiss()
        }
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private fun setupSplashExit(activity: Activity) {
        val splash = activity.splashScreen
        splash.setOnExitAnimationListener { view ->
            view.remove()
            splash.clearOnExitAnimationListener()
        }
    }

    private fun applyPostBootSplashTheme(activity: Activity) {
        val typedValue = TypedValue()
        if (activity.theme.resolveAttribute(BootSplashR.attr.postBootSplashTheme, typedValue, true)) {
            if (typedValue.resourceId != 0) {
                activity.setTheme(typedValue.resourceId)
            }
        }
    }

    private fun resolveBackgroundColor(activity: Activity, @StyleRes bootTheme: Int): Int {
        val themed = ContextThemeWrapper(activity, bootTheme)
        val typedValue = TypedValue()
        if (themed.theme.resolveAttribute(BootSplashR.attr.bootSplashBackground, typedValue, true)) {
            if (typedValue.type in TypedValue.TYPE_FIRST_COLOR_INT..TypedValue.TYPE_LAST_COLOR_INT) {
                return typedValue.data
            }
            if (typedValue.resourceId != 0) {
                return ContextCompat.getColor(themed, typedValue.resourceId)
            }
        }
        return ContextCompat.getColor(activity, R.color.bootsplash_background)
    }

    private fun loadSplashDrawable(
        activity: Activity,
        @StyleRes bootTheme: Int,
    ): Drawable? {
        val drawableRes = when (bootTheme) {
            R.style.BootTheme_Tomato -> R.drawable.bootsplash_logo_tomato
            R.style.BootTheme_Gray -> R.drawable.bootsplash_logo_gray
            R.style.BootTheme_Blue -> R.drawable.bootsplash_logo_blue
            R.style.BootTheme_Lavender -> R.drawable.bootsplash_logo_lavender
            else -> R.drawable.bootsplash_logo_white
        }
        return ContextCompat.getDrawable(activity, drawableRes)?.mutate()
    }

    private fun createSplashContainer(
        activity: Activity,
        backgroundColor: Int,
        drawable: Drawable,
    ): FrameLayout {
        val density = activity.resources.displayMetrics.density
        val maxLogoPx = (224f * density).toInt()
        val accentColor = resolveAccentColor(activity)

        val aura = CinematicAuraView(activity, accentColor).apply {
            alpha = 0f
            scaleX = 0.72f
            scaleY = 0.72f
        }
        auraView = aura

        val ribbons = CinemaRibbonsView(activity, accentColor).apply {
            alpha = 0f
        }
        ribbonsView = ribbons

        val particles = CinematicParticlesView(activity, accentColor).apply {
            alpha = 0f
        }
        particlesView = particles

        val imageView = ImageView(activity).apply {
            setImageDrawable(drawable)
            scaleType = ImageView.ScaleType.FIT_CENTER
            scaleX = 0.70f
            scaleY = 0.70f
            alpha = 0.25f
        }
        logoView = imageView

        val wordmark = createWordmarkView(activity, density, accentColor).apply {
            alpha = 0f
            translationY = 18f * density
            scaleX = 0.94f
            scaleY = 0.94f
        }
        wordmarkView = wordmark

        val logoParams = FrameLayout.LayoutParams(maxLogoPx, maxLogoPx, Gravity.CENTER)
        val wordmarkParams = FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.WRAP_CONTENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.CENTER,
        ).apply {
            topMargin = (146f * density).toInt()
        }

        return FrameLayout(activity).apply {
            setBackgroundColor(backgroundColor)
            addView(
                aura,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT,
                ),
            )
            addView(
                ribbons,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT,
                ),
            )
            addView(
                particles,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT,
                ),
            )
            addView(imageView, logoParams)
            addView(wordmark, wordmarkParams)
        }
    }

    private fun resolveAccentColor(activity: Activity): Int {
        val resId = activity.resources.getIdentifier("colorPrimary", "color", activity.packageName)
        return if (resId != 0) ContextCompat.getColor(activity, resId) else Color.parseColor("#E5484D")
    }

    private fun createWordmarkView(
        context: Context,
        density: Float,
        accentColor: Int,
    ): LinearLayout {
        val brandTypeface = MainApplication.cachedConcertOne ?: runCatching {
            Typeface.createFromAsset(context.assets, "fonts/ConcertOne-Regular.ttf").also {
                MainApplication.cachedConcertOne = it
            }
        }.getOrElse {
            Typeface.create("sans-serif-medium", Typeface.BOLD)
        }
        val aakText = TextView(context).apply {
            text = "AAK"
            setTextColor(Color.parseColor("#F4F2ED"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            typeface = brandTypeface
            letterSpacing = 0.16f
        }
        val streamText = TextView(context).apply {
            text = "STREAM"
            setTextColor(accentColor)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            letterSpacing = 0.30f
            setPadding((8f * density).toInt(), 0, 0, 0)
        }
        return LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(aakText)
            addView(streamText)
        }
    }

    private fun holdFirstFrameUntilDialogShown(activity: Activity) {
        val contentView = activity.findViewById<View>(android.R.id.content) ?: return
        contentView.viewTreeObserver.addOnPreDrawListener(object : OnPreDrawListener {
            override fun onPreDraw(): Boolean {
                if (active && !dialogShown) {
                    return false
                }
                contentView.viewTreeObserver.removeOnPreDrawListener(this)
                return true
            }
        })
    }

    private fun registerDestroyCleanup(activity: Activity) {
        val callbacks = object : Application.ActivityLifecycleCallbacks {
            override fun onActivityDestroyed(destroyed: Activity) {
                if (destroyed === currentActivity) {
                    finishAndCleanup()
                }
            }
            override fun onActivityCreated(a: Activity, s: Bundle?) = Unit
            override fun onActivityStarted(a: Activity) = Unit
            override fun onActivityResumed(a: Activity) = Unit
            override fun onActivityPaused(a: Activity) = Unit
            override fun onActivityStopped(a: Activity) = Unit
            override fun onActivitySaveInstanceState(a: Activity, outState: Bundle) = Unit
        }
        lifecycleCallbacks = callbacks
        activity.application.registerActivityLifecycleCallbacks(callbacks)
    }

    private fun startAnimationIfReady() {
        if (!active || !dialogShown || animationStarted) return
        animationStarted = true
        mainHandler.removeCallbacks(enterFallbackRunnable)

        auraView?.animate()
            ?.alpha(1f)
            ?.scaleX(1.12f)
            ?.scaleY(1.12f)
            ?.setDuration(DRAW_DURATION_MS)
            ?.setInterpolator(CINEMATIC_EASE)
            ?.withLayer()
            ?.start()

        ribbonsView?.apply {
            animate()
                .alpha(0.95f)
                .setDuration(420L)
                .setInterpolator(CINEMATIC_EASE)
                .start()
            startSweep(DRAW_DURATION_MS + 180L)
        }

        particlesView?.apply {
            animate()
                .alpha(1f)
                .setDuration(480L)
                .setInterpolator(CINEMATIC_EASE)
                .start()
            startDrift(DRAW_DURATION_MS + 360L)
        }

        wordmarkView?.animate()
            ?.alpha(1f)
            ?.translationY(0f)
            ?.scaleX(1f)
            ?.scaleY(1f)
            ?.setStartDelay(WORDMARK_DELAY_MS)
            ?.setDuration(WORDMARK_DURATION_MS)
            ?.setInterpolator(CINEMATIC_EASE)
            ?.withLayer()
            ?.start()

        val avd = animatedDrawable
        if (avd != null) {
            logoView?.apply {
                animate()
                    .scaleX(1f)
                    .scaleY(1f)
                    .alpha(1f)
                    .setDuration(720L)
                    .setInterpolator(CINEMATIC_EASE)
                    .withLayer()
                    .start()
            }
            val callback = object : Animatable2.AnimationCallback() {
                override fun onAnimationEnd(drawable: Drawable?) {
                    mainHandler.post { onAnimationFinished() }
                }
            }
            animationCallback = callback
            avd.registerAnimationCallback(callback)
            mainHandler.postDelayed(animationEndFallbackRunnable, DRAW_DURATION_MS + ANIMATION_END_BUFFER_MS)
            avd.start()
            return
        }

        val view = logoView ?: run {
            onAnimationFinished()
            return
        }
        mainHandler.postDelayed(animationEndFallbackRunnable, DRAW_DURATION_MS + ANIMATION_END_BUFFER_MS)
        view.animate()
            .scaleX(1f)
            .scaleY(1f)
            .alpha(1f)
            .setDuration(860L)
            .setInterpolator(CINEMATIC_EASE)
            .withLayer()
            .withEndAction { onAnimationFinished() }
            .start()
    }

    private fun onAnimationFinished() {
        if (!active || animationFinished) return
        animationFinished = true
        mainHandler.removeCallbacks(animationEndFallbackRunnable)
        maybeDismiss()
    }

    private fun maybeDismiss() {
        if (!active || hiding || !animationFinished || !hideRequested) return
        hiding = true
        mainHandler.removeCallbacks(hardCapRunnable)

        val splashContainer = container
        if (hideFade && splashContainer != null) {
            // Netflix-inspired zoom-through reveal directly into the blurred Home screen.
            logoView?.animate()
                ?.scaleX(3.4f)
                ?.scaleY(3.4f)
                ?.alpha(0f)
                ?.setDuration(FADE_OUT_DURATION_MS)
                ?.setInterpolator(ZOOM_THROUGH_EASE)
                ?.withLayer()
                ?.start()
            ribbonsView?.animate()
                ?.scaleX(2.4f)
                ?.scaleY(1.6f)
                ?.alpha(0f)
                ?.setDuration(FADE_OUT_DURATION_MS)
                ?.setInterpolator(ZOOM_THROUGH_EASE)
                ?.withLayer()
                ?.start()
            wordmarkView?.animate()
                ?.alpha(0f)
                ?.translationY(20f)
                ?.setDuration(180L)
                ?.setInterpolator(AccelerateInterpolator())
                ?.withLayer()
                ?.start()
            splashContainer
                .animate()
                .alpha(0f)
                .setDuration(FADE_OUT_DURATION_MS)
                .setInterpolator(ZOOM_THROUGH_EASE)
                .withLayer()
                .withEndAction { finishAndCleanup() }
                .start()
        } else {
            finishAndCleanup()
        }
    }

    private fun finishAndCleanup() {
        mainHandler.removeCallbacks(enterFallbackRunnable)
        mainHandler.removeCallbacks(animationEndFallbackRunnable)
        mainHandler.removeCallbacks(hardCapRunnable)

        animatedDrawable?.let { avd ->
            animationCallback?.let { avd.unregisterAnimationCallback(it) }
            if (avd.isRunning) {
                avd.stop()
            }
        }
        animationCallback = null
        animatedDrawable = null
        splashDrawable = null
        logoView?.animate()?.cancel()
        logoView = null
        wordmarkView?.animate()?.cancel()
        wordmarkView = null
        auraView?.animate()?.cancel()
        auraView = null
        ribbonsView?.stopAndCleanup()
        ribbonsView = null
        particlesView?.stopAndCleanup()
        particlesView = null

        container?.animate()?.cancel()
        container = null

        dialog?.let { splashDialog ->
            if (splashDialog.isShowing) {
                runCatching { splashDialog.dismiss() }
            }
        }
        dialog = null

        val activity = currentActivity
        val callbacks = lifecycleCallbacks
        if (activity != null && callbacks != null) {
            activity.application.unregisterActivityLifecycleCallbacks(callbacks)
        }
        lifecycleCallbacks = null
        currentActivity = null

        active = false
        hiding = false
        dialogShown = false
        enterAnimationCompleted = false
        animationStarted = false
        animationFinished = false
        hideRequested = false
        hideFade = true

        if (pendingPromises.isNotEmpty()) {
            val toResolve = pendingPromises.toList()
            pendingPromises.clear()
            for (promise in toResolve) {
                promise.resolve(true)
            }
        }
    }
}

private class AnimatedSplashDialog(
    activity: Activity,
    @StyleRes themeResId: Int,
    private val splashContent: View,
) : Dialog(activity, themeResId) {
    init {
        setOwnerActivity(activity)
        setCancelable(false)
        setCanceledOnTouchOutside(false)
    }

    @Deprecated("Deprecated in favor of OnBackPressedCallback")
    override fun onBackPressed() {
        ownerActivity?.moveTaskToBack(true)
    }

    fun showWithCallback(onShown: () -> Unit) {
        if (!isShowing) {
            setOnShowListener { onShown() }
            runCatching { super.show() }.onFailure { onShown() }
        } else {
            onShown()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        window?.apply {
            setFormat(PixelFormat.TRANSLUCENT)
            setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
            setLayout(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
            )
            setWindowAnimations(BootSplashR.style.BootSplashNoAnimation)
        }
        super.onCreate(savedInstanceState)
        setContentView(
            splashContent,
            WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
            ),
        )
    }
}

class AnimatedSplashModule(
    reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {
    override fun getName(): String = "AnimatedSplash"

    @ReactMethod
    fun hide(fade: Boolean, promise: Promise) {
        AnimatedSplashHandoff.requestHide(fade, promise)
    }
}

class AnimatedSplashPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(AnimatedSplashModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}

private class CinematicAuraView(
    context: Context,
    private val accentColor: Int,
) : View(context) {
    private val primaryPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val warmPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val coolPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private var centerX = 0f
    private var centerY = 0f
    private var primaryRadius = 0f
    private var warmRadius = 0f
    private var coolRadius = 0f

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (w <= 0 || h <= 0) return
        val minDim = minOf(w, h).toFloat()
        centerX = w * 0.5f
        centerY = h * 0.5f

        primaryRadius = minDim * 0.58f
        val crimsonCore = Color.argb(68, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor))
        val crimsonMid = Color.argb(22, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor))
        primaryPaint.shader = RadialGradient(
            centerX,
            centerY,
            primaryRadius,
            intArrayOf(crimsonCore, crimsonMid, Color.TRANSPARENT),
            floatArrayOf(0f, 0.45f, 1f),
            Shader.TileMode.CLAMP,
        )

        warmRadius = minDim * 0.44f
        val warmCx = centerX + minDim * 0.12f
        val warmCy = centerY - minDim * 0.08f
        warmPaint.shader = RadialGradient(
            warmCx,
            warmCy,
            warmRadius,
            intArrayOf(Color.argb(34, 245, 166, 35), Color.TRANSPARENT),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )

        coolRadius = minDim * 0.64f
        val coolCx = centerX - minDim * 0.16f
        val coolCy = centerY + minDim * 0.12f
        coolPaint.shader = RadialGradient(
            coolCx,
            coolCy,
            coolRadius,
            intArrayOf(Color.argb(46, 48, 72, 128), Color.TRANSPARENT),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )
    }

    override fun onDraw(canvas: Canvas) {
        if (primaryRadius <= 0f) return
        val w = width.toFloat()
        val h = height.toFloat()
        canvas.drawRect(0f, 0f, w, h, coolPaint)
        canvas.drawRect(0f, 0f, w, h, primaryPaint)
        canvas.drawRect(0f, 0f, w, h, warmPaint)
    }
}

private class CinematicParticlesView(
    context: Context,
    accentColor: Int,
) : View(context) {
    private data class Particle(
        val angleRad: Float,
        val startDistFrac: Float,
        val driftDistFrac: Float,
        val radiusPx: Float,
        val maxAlpha: Int,
        val isAccent: Boolean,
    )

    private val density = context.resources.displayMetrics.density
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val accentRgb = accentColor and 0x00FFFFFF
    private val particles = Array(16) { i ->
        val angleDeg = (i * 22.5f + (i % 3) * 7f)
        Particle(
            angleRad = Math.toRadians(angleDeg.toDouble()).toFloat(),
            startDistFrac = 0.10f + (i % 5) * 0.055f,
            driftDistFrac = 0.08f + (i % 4) * 0.045f,
            radiusPx = (1.3f + (i % 3) * 0.7f) * density,
            maxAlpha = 65 + (i % 4) * 22,
            isAccent = i % 3 == 0,
        )
    }
    private var progress = 0f
    private var animator: ValueAnimator? = null

    fun startDrift(durationMs: Long) {
        animator?.cancel()
        animator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = durationMs
            interpolator = LinearInterpolator()
            addUpdateListener {
                progress = it.animatedValue as Float
                invalidate()
            }
            start()
        }
    }

    fun stopAndCleanup() {
        animator?.cancel()
        animator = null
        animate().cancel()
    }

    override fun onDraw(canvas: Canvas) {
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return
        val cx = w * 0.5f
        val cy = h * 0.5f
        val baseSpan = minOf(w, h) * 0.5f

        val envelope = when {
            progress < 0.25f -> progress / 0.25f
            progress > 0.75f -> (1f - progress) / 0.25f
            else -> 1f
        }.coerceIn(0f, 1f)

        for (p in particles) {
            val dist = (p.startDistFrac + p.driftDistFrac * progress) * baseSpan
            val px = cx + kotlin.math.cos(p.angleRad) * dist
            val py = cy + kotlin.math.sin(p.angleRad) * dist - (18f * density * progress)
            val alpha = (p.maxAlpha * envelope).toInt().coerceIn(0, 255)
            if (alpha <= 0) continue
            paint.color = (alpha shl 24) or (if (p.isAccent) accentRgb else 0xF4F2ED)
            canvas.drawCircle(px, py, p.radiusPx, paint)
        }
    }
}

private class CinemaRibbonsView(
    context: Context,
    accentColor: Int,
) : View(context) {
    private data class RibbonSpec(
        val offsetFrac: Float,
        val widthDp: Float,
        val color: Int,
        val speedScale: Float,
        val phaseShift: Float,
    )

    private val density = context.resources.displayMetrics.density
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val specs = arrayOf(
        RibbonSpec(-0.34f, 6f, Color.parseColor("#E50914"), 1.0f, 0.00f),
        RibbonSpec(-0.22f, 11f, accentColor, 1.15f, 0.08f),
        RibbonSpec(-0.11f, 5f, Color.parseColor("#F59E0B"), 1.05f, 0.14f),
        RibbonSpec(0.00f, 14f, Color.parseColor("#FB7185"), 1.25f, 0.04f),
        RibbonSpec(0.11f, 5f, Color.parseColor("#38BDF8"), 1.08f, 0.16f),
        RibbonSpec(0.22f, 11f, Color.parseColor("#E50914"), 1.18f, 0.10f),
        RibbonSpec(0.34f, 6f, Color.parseColor("#F4F2ED"), 0.96f, 0.02f),
    )
    private var sweepProgress = 0f
    private var animator: ValueAnimator? = null

    fun startSweep(durationMs: Long) {
        animator?.cancel()
        animator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = durationMs
            interpolator = PathInterpolator(0.22f, 1f, 0.36f, 1f)
            addUpdateListener {
                sweepProgress = it.animatedValue as Float
                invalidate()
            }
            start()
        }
    }

    fun stopAndCleanup() {
        animator?.cancel()
        animator = null
        animate().cancel()
    }

    override fun onDraw(canvas: Canvas) {
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return
        val cx = w * 0.5f
        val cy = h * 0.5f
        val spread = minOf(w, h) * 0.55f
        val fadeEnvelope = when {
            sweepProgress < 0.20f -> sweepProgress / 0.20f
            sweepProgress > 0.85f -> (1f - sweepProgress) / 0.15f
            else -> 1f
        }.coerceIn(0f, 1f)

        for (spec in specs) {
            val localP = ((sweepProgress - spec.phaseShift) * spec.speedScale).coerceIn(0f, 1f)
            val beamHalfH = h * (0.12f + localP * 0.44f)
            val halfW = spec.widthDp * density * 0.5f * (1f + localP * 0.45f)
            val xPos = cx + spec.offsetFrac * spread * (0.45f + localP * 0.72f)
            val alpha = (78f * fadeEnvelope * (1f - (localP * 0.25f))).toInt().coerceIn(0, 255)
            if (alpha <= 0) continue
            paint.color = (alpha shl 24) or (spec.color and 0x00FFFFFF)
            canvas.drawRoundRect(
                xPos - halfW,
                cy - beamHalfH,
                xPos + halfW,
                cy + beamHalfH,
                halfW,
                halfW,
                paint,
            )
        }
    }
}
