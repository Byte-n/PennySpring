package com.pennyspring.quickbook.draft

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.widget.Toast
import com.pennyspring.R
import java.io.File
import java.util.UUID

/**
 * 系统分享图片的无窗口入口。
 *
 * 只有一本可用账本时同步压缩落盘并启动 Headless 任务后立即结束；
 * 多本可用账本且有悬浮窗权限时，交给 [ShareBookPickerService] 在其它应用之上
 * 浮出账本选择卡片；没有权限时退回当前账本并提示。
 */
class ShareDraftActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState != null) {
            // 分享跳板不恢复：重建后重新处理会重复生成草稿。
            finish()
            return
        }
        try {
            handleShare(intent)
        } catch (error: Exception) {
            Log.w(TAG, "处理分享图片失败", error)
            showToast(R.string.quick_book_share_unreadable)
            finish()
        }
    }

    private fun handleShare(intent: Intent?) {
        if (intent == null || !isImageShare(intent)) {
            finish()
            return
        }
        val uri = extractImageUri(intent)
        if (uri == null) {
            finish()
            return
        }
        if (QuickBookShareImageStore.isTooLarge(this, uri)) {
            showToast(R.string.quick_book_share_too_large)
            finish()
            return
        }
        val catalog = QuickBookCaptureCatalogStore.read(this)
        if (catalog == null) {
            showToast(R.string.quick_book_share_no_local_book)
            finish()
            return
        }
        val books = catalog.books.filter { it.available }
        if (books.isEmpty()) {
            showToast(R.string.quick_book_share_no_local_book)
            finish()
            return
        }
        if (books.size == 1) {
            val onlyBook = books.first()
            if (!onlyBook.aiAvailable) {
                showUnavailableToast(onlyBook)
                finish()
                return
            }
            dispatch(uri, onlyBook)
            return
        }
        if (handOffToPicker(uri)) {
            return
        }
        val fallbackBook =
            books.firstOrNull { it.key == catalog.currentBookKey && it.aiAvailable }
                ?: books.firstOrNull { it.aiAvailable }
        if (fallbackBook == null) {
            showUnavailableToast(books.firstOrNull { it.key == catalog.currentBookKey } ?: books.first())
            finish()
            return
        }
        showToast(R.string.quick_book_share_picker_unavailable)
        dispatch(uri, fallbackBook)
    }

    /** 交给悬浮层选择账本；返回 false 表示选择浮层不可用，调用方需要回退。 */
    private fun handOffToPicker(uri: Uri): Boolean {
        if (!Settings.canDrawOverlays(this)) {
            return false
        }
        val draftId = UUID.randomUUID().toString()
        val file = QuickBookShareImageStore.save(this, uri, draftId)
        if (file == null) {
            showToast(R.string.quick_book_share_unreadable)
            finish()
            return true
        }
        if (ShareBookPickerService.start(this, draftId, Uri.fromFile(file).toString())) {
            finish()
            return true
        }
        file.delete()
        return false
    }

    private fun dispatch(
        uri: Uri,
        book: QuickBookCaptureCatalogStore.Book,
    ) {
        val draftId = UUID.randomUUID().toString()
        val file = QuickBookShareImageStore.save(this, uri, draftId)
        if (file == null) {
            showToast(R.string.quick_book_share_unreadable)
            finish()
            return
        }
        startJob(file, draftId, book)
        finish()
    }

    private fun startJob(
        file: File,
        draftId: String,
        book: QuickBookCaptureCatalogStore.Book,
    ) {
        val startResult =
            try {
                QuickBookJobService.start(
                    this,
                    draftId,
                    Uri.fromFile(file).toString(),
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
            QuickBookJobService.StartResult.STARTED -> Unit
            QuickBookJobService.StartResult.BUSY -> {
                file.delete()
                showToast(R.string.quick_book_share_busy)
            }
            QuickBookJobService.StartResult.FAILED -> {
                file.delete()
                showToast(R.string.quick_book_capture_send_failed)
            }
        }
    }

    private fun isImageShare(intent: Intent): Boolean =
        (intent.action == Intent.ACTION_SEND || intent.action == Intent.ACTION_SEND_MULTIPLE) &&
            intent.type?.startsWith("image/") == true

    /** 一期只取第一张图；一条草稿组只关联一张截图。 */
    @Suppress("DEPRECATION")
    private fun extractImageUri(intent: Intent): Uri? {
        if (intent.action == Intent.ACTION_SEND_MULTIPLE) {
            val streamList = intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
            if (!streamList.isNullOrEmpty()) {
                return streamList.first()
            }
        } else {
            val stream = intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
            if (stream != null) {
                return stream
            }
        }
        val clipData = intent.clipData ?: return null
        if (clipData.itemCount == 0) {
            return null
        }
        return clipData.getItemAt(0).uri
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

    companion object {
        private const val TAG = "ShareDraftActivity"
        private const val INVALID_ID = 0
    }
}
