package com.pennyspring.quickbook.draft

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.TextUtils
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.content.ContextCompat
import com.pennyspring.R
import kotlin.math.roundToInt

/**
 * 分享记账的账本选择浮层。
 *
 * 透明窗口上的一张紧凑卡片，样式与截图预设栏一致；点选账本后立即生成草稿，
 * 点击卡片外或返回键取消。
 */
class ShareBookPickerView(
    context: Context,
    books: List<QuickBookCaptureCatalogStore.Book>,
    currentBookKey: String?,
) : LinearLayout(context) {
    var onPick: ((QuickBookCaptureCatalogStore.Book) -> Unit)? = null

    /** 点击未配置 AI 的账本时回调，由宿主提示原因。 */
    var onUnavailable: ((QuickBookCaptureCatalogStore.Book) -> Unit)? = null

    private val colorSurface = ContextCompat.getColor(context, R.color.quick_book_bg)
    private val colorText = ContextCompat.getColor(context, R.color.quick_book_text)
    private val colorTextTertiary = ContextCompat.getColor(context, R.color.quick_book_text_tertiary)
    private val colorPrimary = ContextCompat.getColor(context, R.color.quick_book_primary)
    private val colorLine = ContextCompat.getColor(context, R.color.quick_book_line)

    init {
        orientation = VERTICAL
        background = roundedDrawable(colorSurface, CARD_CORNER_RADIUS_DP.toFloat(), colorLine)
        elevation = dp(CARD_ELEVATION_DP).toFloat()
        clipToOutline = true
        isClickable = true
        setPadding(dp(CARD_PADDING_DP), dp(CARD_PADDING_DP), dp(CARD_PADDING_DP), dp(CARD_PADDING_DP))

        addView(createTitle())

        val rows =
            LinearLayout(context).apply {
                orientation = VERTICAL
            }
        books.forEach { book ->
            rows.addView(
                createRow(book, book.key == currentBookKey),
                LayoutParams(LayoutParams.MATCH_PARENT, dp(ROW_HEIGHT_DP)),
            )
        }
        val visibleRows = books.size.coerceAtMost(MAX_VISIBLE_ROWS)
        addView(
            ScrollView(context).apply {
                isVerticalScrollBarEnabled = false
                addView(rows, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
            },
            LayoutParams(LayoutParams.MATCH_PARENT, dp(ROW_HEIGHT_DP * visibleRows)),
        )
    }

    private fun createTitle(): TextView =
        TextView(context).apply {
            setText(R.string.quick_book_share_book_title)
            setTextColor(colorTextTertiary)
            textSize = TITLE_TEXT_SP
            setPadding(
                dp(TITLE_HORIZONTAL_PADDING_DP),
                dp(TITLE_TOP_PADDING_DP),
                dp(TITLE_HORIZONTAL_PADDING_DP),
                dp(TITLE_BOTTOM_PADDING_DP),
            )
        }

    private fun createRow(
        book: QuickBookCaptureCatalogStore.Book,
        isCurrent: Boolean,
    ): TextView =
        TextView(context).apply {
            val isUnavailable = !book.aiAvailable
            text =
                if (isCurrent) {
                    context.getString(R.string.quick_book_share_book_current, book.name)
                } else {
                    book.name
                }
            textSize = ROW_TEXT_SP
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(ROW_HORIZONTAL_PADDING_DP), 0, dp(ROW_HORIZONTAL_PADDING_DP), 0)
            setSingleLine(true)
            ellipsize = TextUtils.TruncateAt.END
            setTextColor(
                when {
                    isUnavailable -> colorTextTertiary
                    isCurrent -> colorPrimary
                    else -> colorText
                },
            )
            if (isCurrent && !isUnavailable) {
                setTypeface(typeface, Typeface.BOLD)
            }
            background = RippleDrawable(ColorStateList.valueOf(colorLine), null, null)
            setOnClickListener {
                if (isUnavailable) {
                    onUnavailable?.invoke(book)
                } else {
                    onPick?.invoke(book)
                }
            }
        }

    private fun roundedDrawable(
        fillColor: Int,
        cornerRadiusDp: Float,
        strokeColor: Int,
    ): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(cornerRadiusDp)
            setColor(fillColor)
            setStroke(dp(STROKE_WIDTH_DP), strokeColor)
        }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).roundToInt()

    private fun dp(value: Float): Float = value * resources.displayMetrics.density

    private companion object {
        const val MAX_VISIBLE_ROWS = 5
        const val ROW_HEIGHT_DP = 44
        const val ROW_HORIZONTAL_PADDING_DP = 4
        const val ROW_TEXT_SP = 14f
        const val TITLE_TEXT_SP = 12f
        const val TITLE_HORIZONTAL_PADDING_DP = 4
        const val TITLE_TOP_PADDING_DP = 4
        const val TITLE_BOTTOM_PADDING_DP = 8
        const val CARD_PADDING_DP = 6
        const val CARD_CORNER_RADIUS_DP = 16f
        const val CARD_ELEVATION_DP = 12
        const val STROKE_WIDTH_DP = 1
    }
}
