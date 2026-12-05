package com.pennyspring.quickbook.draft

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Point
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.KeyEvent
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.Toast
import com.pennyspring.R
import java.io.File
import kotlin.math.roundToInt

/**
 * 分享记账的账本选择浮层。
 *
 * 用 SYSTEM_ALERT_WINDOW 在其它应用之上浮出卡片；选中账本后启动 Headless 任务，
 * 点卡片外、返回或超时都会取消并清掉已落盘的临时图片。
 */
class ShareBookPickerService : Service() {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val timeoutRunnable = Runnable { cancelPicker() }
    private lateinit var windowManager: WindowManager
    private var overlayView: FrameLayout? = null
    private var pickerView: ShareBookPickerView? = null
    private var pendingDraftId = ""
    private var pendingImagePath = ""

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(WindowManager::class.java)
    }

    override fun onStartCommand(
        intent: Intent?,
        flags: Int,
        startId: Int,
    ): Int {
        val draftId = intent?.getStringExtra(EXTRA_DRAFT_ID)?.trim().orEmpty()
        val imagePath = intent?.getStringExtra(EXTRA_IMAGE_PATH)?.trim().orEmpty()
        if (draftId.isEmpty() || imagePath.isEmpty()) {
            stopSelf()
            return START_NOT_STICKY
        }
        // 新的分享到来时替换还在等待的旧任务。
        if (pendingImagePath.isNotEmpty()) {
            dismissOverlay(deleteImage = true)
        }
        pendingDraftId = draftId
        pendingImagePath = imagePath

        val catalog = QuickBookCaptureCatalogStore.read(this)
        if (catalog == null) {
            dismissOverlay(deleteImage = true)
            stopSelf()
            return START_NOT_STICKY
        }
        val books = catalog.books.filter { it.available }
        if (books.isEmpty()) {
            dismissOverlay(deleteImage = true)
            stopSelf()
            return START_NOT_STICKY
        }
        if (books.size == 1) {
            val onlyBook = books.first()
            if (!onlyBook.aiAvailable) {
                showUnavailableToast(onlyBook)
                dismissOverlay(deleteImage = true)
                stopSelf()
                return START_NOT_STICKY
            }
            confirmPick(onlyBook)
            return START_NOT_STICKY
        }
        if (!showOverlay(orderBooks(books, catalog.currentBookKey), catalog.currentBookKey)) {
            // 浮层加不上时退回当前账本，避免分享后静默丢草稿。
            val fallbackBook =
                books.firstOrNull { it.key == catalog.currentBookKey && it.aiAvailable }
                    ?: books.firstOrNull { it.aiAvailable }
            if (fallbackBook == null) {
                showUnavailableToast(books.firstOrNull { it.key == catalog.currentBookKey } ?: books.first())
                dismissOverlay(deleteImage = true)
                stopSelf()
                return START_NOT_STICKY
            }
            showToast(R.string.quick_book_share_picker_unavailable)
            confirmPick(fallbackBook)
            return START_NOT_STICKY
        }
        mainHandler.removeCallbacks(timeoutRunnable)
        mainHandler.postDelayed(timeoutRunnable, PICKER_TIMEOUT_MS)
        return START_NOT_STICKY
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        val picker = pickerView ?: return
        val params = picker.layoutParams as? FrameLayout.LayoutParams ?: return
        params.width = cardWidth()
        params.bottomMargin = cardBottomMargin()
        picker.layoutParams = params
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        cancelPicker()
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        mainHandler.removeCallbacks(timeoutRunnable)
        removeOverlayWindow()
        deletePendingImage()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun showOverlay(
        books: List<QuickBookCaptureCatalogStore.Book>,
        currentBookKey: String?,
    ): Boolean {
        val picker =
            ShareBookPickerView(this, books, currentBookKey).apply {
                onPick = { book -> confirmPick(book) }
                onUnavailable = { book -> showUnavailableToast(book) }
            }
        val root =
            OverlayRoot(this).apply {
                setBackgroundColor(Color.TRANSPARENT)
                onBack = { cancelPicker() }
                setOnClickListener { cancelPicker() }
                isFocusableInTouchMode = true
                addView(
                    picker,
                    FrameLayout
                        .LayoutParams(
                            cardWidth(),
                            FrameLayout.LayoutParams.WRAP_CONTENT,
                            Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL,
                        ).apply { bottomMargin = cardBottomMargin() },
                )
            }
        val params =
            WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                overlayWindowType(),
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT,
            )
        return try {
            windowManager.addView(root, params)
            root.requestFocus()
            overlayView = root
            pickerView = picker
            picker.alpha = 0f
            picker
                .animate()
                .alpha(1f)
                .setDuration(PICKER_FADE_IN_MS)
                .start()
            true
        } catch (error: Exception) {
            Log.w(TAG, "添加账本选择浮层失败", error)
            false
        }
    }

    private fun confirmPick(book: QuickBookCaptureCatalogStore.Book) {
        if (!book.aiAvailable) {
            showUnavailableToast(book)
            return
        }
        val draftId = pendingDraftId
        val imagePath = pendingImagePath
        if (draftId.isEmpty() || imagePath.isEmpty()) {
            stopSelf()
            return
        }
        mainHandler.removeCallbacks(timeoutRunnable)
        // 必须趁浮层还可见时启动前台服务：Android 15+ 只豁免有可见浮层的
        // SYSTEM_ALERT_WINDOW 应用在后台启动前台服务。
        val startResult =
            try {
                QuickBookJobService.start(
                    this,
                    draftId,
                    imagePath,
                    QuickBookCaptureCatalogStore.toRefJson(book.ref),
                    book.ref.booksId,
                    INVALID_ID,
                    INVALID_ID,
                    QuickBookDraftTaskContract.SOURCE_SHARE,
                )
            } catch (_: Exception) {
                QuickBookJobService.StartResult.FAILED
            }
        when (startResult) {
            QuickBookJobService.StartResult.STARTED -> {
                // 图片交给草稿任务管理，这里不再删除。
                pendingDraftId = ""
                pendingImagePath = ""
                removeOverlayWindow()
            }
            QuickBookJobService.StartResult.BUSY -> {
                showToast(R.string.quick_book_share_busy)
                dismissOverlay(deleteImage = true)
            }
            QuickBookJobService.StartResult.FAILED -> {
                showToast(R.string.quick_book_capture_send_failed)
                dismissOverlay(deleteImage = true)
            }
        }
        stopSelf()
    }

    private fun cancelPicker() {
        dismissOverlay(deleteImage = true)
        stopSelf()
    }

    private fun dismissOverlay(deleteImage: Boolean) {
        mainHandler.removeCallbacks(timeoutRunnable)
        removeOverlayWindow()
        pendingDraftId = ""
        if (deleteImage) {
            deletePendingImage()
        }
    }

    private fun removeOverlayWindow() {
        val view = overlayView ?: return
        overlayView = null
        pickerView = null
        runCatching { windowManager.removeView(view) }
            .onFailure { error -> Log.w(TAG, "移除账本选择浮层失败", error) }
    }

    private fun deletePendingImage() {
        val path = pendingImagePath
        pendingImagePath = ""
        if (path.isEmpty()) {
            return
        }
        val file = Uri.parse(path).path?.let { File(it) } ?: return
        if (file.exists()) {
            file.delete()
        }
    }

    private fun orderBooks(
        books: List<QuickBookCaptureCatalogStore.Book>,
        currentBookKey: String?,
    ): List<QuickBookCaptureCatalogStore.Book> =
        if (currentBookKey == null) {
            books
        } else {
            books.sortedBy { book -> if (book.key == currentBookKey) 0 else 1 }
        }

    private fun cardWidth(): Int {
        val bounds = screenBounds()
        return (bounds.width() - dp(CARD_SIDE_MARGIN_DP * 2)).coerceAtMost(dp(CARD_MAX_WIDTH_DP))
    }

    private fun cardBottomMargin(): Int = dp(CARD_BOTTOM_MARGIN_DP) + systemBarHeight("navigation_bar_height")

    @Suppress("DEPRECATION")
    private fun screenBounds(): Rect =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            windowManager.currentWindowMetrics.bounds
        } else {
            val point = Point()
            windowManager.defaultDisplay.getRealSize(point)
            Rect(0, 0, point.x, point.y)
        }

    @Suppress("DEPRECATION")
    private fun overlayWindowType(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            WindowManager.LayoutParams.TYPE_PHONE
        }

    private fun systemBarHeight(name: String): Int {
        val resourceId = resources.getIdentifier(name, "dimen", "android")
        return if (resourceId > 0) resources.getDimensionPixelSize(resourceId) else 0
    }

    private fun showToast(messageRes: Int) {
        Toast.makeText(applicationContext, messageRes, Toast.LENGTH_SHORT).show()
    }

    private fun showUnavailableToast(book: QuickBookCaptureCatalogStore.Book) {
        Toast
            .makeText(
                applicationContext,
                getString(R.string.quick_book_book_ai_unconfigured, book.name),
                Toast.LENGTH_SHORT,
            ).show()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).roundToInt()

    companion object {
        private const val TAG = "ShareBookPickerService"
        private const val EXTRA_DRAFT_ID = "draftId"
        private const val EXTRA_IMAGE_PATH = "imagePath"
        private const val INVALID_ID = 0
        private const val PICKER_TIMEOUT_MS = 60_000L
        private const val CARD_SIDE_MARGIN_DP = 24
        private const val CARD_MAX_WIDTH_DP = 360
        private const val CARD_BOTTOM_MARGIN_DP = 32
        private const val PICKER_FADE_IN_MS = 120L

        /** @return false 表示没有悬浮窗权限或启动服务失败。 */
        @JvmStatic
        fun start(
            context: Context,
            draftId: String,
            imagePath: String,
        ): Boolean {
            if (!Settings.canDrawOverlays(context)) {
                return false
            }
            return try {
                context.startService(
                    Intent(context, ShareBookPickerService::class.java).apply {
                        putExtra(EXTRA_DRAFT_ID, draftId)
                        putExtra(EXTRA_IMAGE_PATH, imagePath)
                    },
                )
                true
            } catch (error: Exception) {
                Log.w(TAG, "启动账本选择浮层失败", error)
                false
            }
        }
    }
}

/** 全屏透明根视图，负责点空白与返回键取消。 */
private class OverlayRoot(
    context: Context,
) : FrameLayout(context) {
    var onBack: (() -> Unit)? = null

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK) {
            if (event.action == KeyEvent.ACTION_UP) {
                onBack?.invoke()
            }
            return true
        }
        return super.dispatchKeyEvent(event)
    }
}
