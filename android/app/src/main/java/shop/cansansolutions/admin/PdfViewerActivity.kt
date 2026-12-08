package shop.cansansolutions.admin

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.view.Gravity
import android.view.Menu
import android.view.MenuItem
import android.view.ScaleGestureDetector
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.Toolbar
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors

/** Intercepts pinch gestures (without consuming them) and reports the scale factor. */
private class PinchLayout(context: Context, private val listener: Listener) : FrameLayout(context) {
    interface Listener {
        fun onPinch(factor: Float)
        fun onPinchEnd(factor: Float)
    }

    private var factor = 1f
    private val detector = ScaleGestureDetector(context, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
        override fun onScaleBegin(d: ScaleGestureDetector): Boolean { factor = 1f; return true }
        override fun onScale(d: ScaleGestureDetector): Boolean {
            factor *= d.scaleFactor
            listener.onPinch(factor)
            return true
        }
        override fun onScaleEnd(d: ScaleGestureDetector) { listener.onPinchEnd(factor); factor = 1f }
    })

    override fun dispatchTouchEvent(ev: android.view.MotionEvent): Boolean {
        detector.onTouchEvent(ev)
        return super.dispatchTouchEvent(ev)
    }
}

class PdfViewerActivity : AppCompatActivity() {

    companion object {
        private const val EXTRA_URI = "uri"
        private const val EXTRA_NAME = "name"
        private const val MAX_ZOOM = 3f
        private const val MAX_BITMAP_WIDTH = 2400

        fun intent(context: Context, uri: Uri, name: String): Intent =
            Intent(context, PdfViewerActivity::class.java)
                .putExtra(EXTRA_URI, uri.toString())
                .putExtra(EXTRA_NAME, name)
    }

    private val io = Executors.newSingleThreadExecutor()
    private var pfd: ParcelFileDescriptor? = null
    private var renderer: PdfRenderer? = null
    private lateinit var uri: Uri
    private lateinit var name: String
    private lateinit var hsv: HorizontalScrollView
    private lateinit var list: RecyclerView
    private lateinit var adapter: PageAdapter
    private var baseWidth = 0
    private var zoom = 1f
    private var pageSizes: List<Pair<Int, Int>> = emptyList()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        uri = Uri.parse(intent.getStringExtra(EXTRA_URI) ?: return finish())
        name = intent.getStringExtra(EXTRA_NAME) ?: "document.pdf"
        val density = resources.displayMetrics.density

        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Color.WHITE) }
        val toolbar = Toolbar(this).apply {
            title = name
            setBackgroundColor(Color.WHITE)
            setTitleTextColor(Color.parseColor("#1a1a1a"))
            setNavigationIcon(R.drawable.ic_arrow_back)
            setNavigationContentDescription(R.string.pdf_back)
            setNavigationOnClickListener { finish() }
            elevation = 4 * density
        }
        root.addView(toolbar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, (56 * density).toInt()))

        val pinch = PinchLayout(this, object : PinchLayout.Listener {
            override fun onPinch(factor: Float) {
                val f = (zoom * factor).coerceIn(1f, MAX_ZOOM) / zoom
                hsv.pivotX = hsv.width / 2f; hsv.pivotY = hsv.height / 2f
                hsv.scaleX = f; hsv.scaleY = f
            }
            override fun onPinchEnd(factor: Float) {
                hsv.scaleX = 1f; hsv.scaleY = 1f
                applyZoom((zoom * factor).coerceIn(1f, MAX_ZOOM))
            }
        })
        pinch.setBackgroundColor(Color.parseColor("#e4e4e7"))
        hsv = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; isFillViewport = false }
        list = RecyclerView(this).apply {
            layoutManager = LinearLayoutManager(this@PdfViewerActivity)
            setItemViewCacheSize(1)
        }
        adapter = PageAdapter(density)
        list.adapter = adapter
        hsv.addView(list, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        pinch.addView(hsv, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.addView(pinch, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(root)

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED
        }

        toolbar.menu.apply {
            add(Menu.NONE, 1, 1, R.string.btn_share).setShowAsAction(MenuItem.SHOW_AS_ACTION_NEVER)
            add(Menu.NONE, 2, 2, R.string.pdf_print).setShowAsAction(MenuItem.SHOW_AS_ACTION_NEVER)
            add(Menu.NONE, 3, 3, R.string.pdf_open_with).setShowAsAction(MenuItem.SHOW_AS_ACTION_NEVER)
        }
        toolbar.setOnMenuItemClickListener {
            when (it.itemId) {
                1 -> share()
                2 -> print()
                3 -> openWith()
            }
            true
        }

        Toast.makeText(this, R.string.saved_title, Toast.LENGTH_SHORT).show()

        hsv.post {
            baseWidth = hsv.width
            list.layoutParams = FrameLayout.LayoutParams(baseWidth, ViewGroup.LayoutParams.MATCH_PARENT)
            adapter.itemWidth = baseWidth
            loadPdf()
        }
    }

    private fun loadPdf() {
        io.execute {
            try {
                val fd = contentResolver.openFileDescriptor(uri, "r") ?: throw IllegalStateException("no fd")
                val r = PdfRenderer(fd)
                pfd = fd
                renderer = r
                val sizes = (0 until r.pageCount).map { i -> r.openPage(i).use { it.width to it.height } }
                runOnUiThread {
                    if (isDestroyed) return@runOnUiThread
                    pageSizes = sizes
                    adapter.notifyDataSetChanged()
                }
            } catch (e: Exception) {
                runOnUiThread {
                    Toast.makeText(this, R.string.pdf_cannot_open, Toast.LENGTH_LONG).show()
                    finish()
                }
            }
        }
    }

    private fun applyZoom(newZoom: Float) {
        if (newZoom == zoom || baseWidth == 0) return
        val ratio = newZoom / zoom
        val centerX = hsv.scrollX + hsv.width / 2f
        zoom = newZoom
        val w = (baseWidth * zoom).toInt()
        adapter.itemWidth = w
        list.layoutParams = FrameLayout.LayoutParams(w, ViewGroup.LayoutParams.MATCH_PARENT)
        adapter.notifyDataSetChanged()
        hsv.post { hsv.scrollTo((centerX * ratio - hsv.width / 2f).toInt().coerceAtLeast(0), 0) }
    }

    // ---- Actions ---------------------------------------------------------------------------

    /** file:// URIs (older devices) must be wrapped for other apps. */
    private fun externalUri(): Uri =
        if (uri.scheme == "file") FileProvider.getUriForFile(this, "$packageName.files", File(uri.path!!)) else uri

    private fun share() {
        val send = Intent(Intent.ACTION_SEND).setType("application/pdf")
            .putExtra(Intent.EXTRA_STREAM, externalUri())
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        try {
            startActivity(Intent.createChooser(send, getString(R.string.share_title, name)))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.no_app_found, Toast.LENGTH_SHORT).show()
        }
    }

    private fun openWith() {
        val view = Intent(Intent.ACTION_VIEW).setDataAndType(externalUri(), "application/pdf")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        try {
            startActivity(view)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.no_app_found, Toast.LENGTH_SHORT).show()
        }
    }

    private fun print() {
        val pm = getSystemService(Context.PRINT_SERVICE) as PrintManager
        val adapter = object : PrintDocumentAdapter() {
            override fun onLayout(
                old: PrintAttributes?, new: PrintAttributes?, signal: CancellationSignal?,
                cb: LayoutResultCallback, extras: Bundle?
            ) {
                if (signal?.isCanceled == true) { cb.onLayoutCancelled(); return }
                cb.onLayoutFinished(
                    PrintDocumentInfo.Builder(name)
                        .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                        .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                        .build(),
                    true
                )
            }

            override fun onWrite(
                pages: Array<out PageRange>?, dest: ParcelFileDescriptor, signal: CancellationSignal?,
                cb: WriteResultCallback
            ) {
                io.execute {
                    try {
                        contentResolver.openInputStream(uri)!!.use { input ->
                            FileOutputStream(dest.fileDescriptor).use { out ->
                                val buf = ByteArray(64 * 1024)
                                while (true) {
                                    if (signal?.isCanceled == true) { cb.onWriteCancelled(); return@execute }
                                    val n = input.read(buf)
                                    if (n < 0) break
                                    out.write(buf, 0, n)
                                }
                            }
                        }
                        cb.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
                    } catch (e: Exception) {
                        cb.onWriteFailed(e.message)
                    }
                }
            }
        }
        pm.print(name, adapter, PrintAttributes.Builder().build())
    }

    // ---- Pages -----------------------------------------------------------------------------

    private inner class PageAdapter(density: Float) : RecyclerView.Adapter<PageAdapter.VH>() {
        var itemWidth = 0
        private val padH = (8 * density).toInt()
        private val padV = (4 * density).toInt()

        inner class VH(val frame: FrameLayout, val image: ImageView) : RecyclerView.ViewHolder(frame) {
            var token = 0
            var bitmap: Bitmap? = null
        }

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
            val image = ImageView(parent.context).apply {
                setBackgroundColor(Color.WHITE)
                scaleType = ImageView.ScaleType.FIT_XY
                elevation = 2 * resources.displayMetrics.density
            }
            val frame = FrameLayout(parent.context).apply {
                setPadding(padH, padV, padH, padV)
                layoutParams = RecyclerView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                addView(image, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 1, Gravity.CENTER_HORIZONTAL))
            }
            return VH(frame, image)
        }

        override fun getItemCount() = pageSizes.size

        override fun onBindViewHolder(h: VH, position: Int) {
            val (pw, ph) = pageSizes[position]
            val imgW = (itemWidth - 2 * padH).coerceAtLeast(1)
            val imgH = (imgW.toLong() * ph / pw).toInt().coerceAtLeast(1)
            h.image.layoutParams = (h.image.layoutParams as FrameLayout.LayoutParams).also { it.width = imgW; it.height = imgH }
            h.image.contentDescription = getString(R.string.pdf_page_description, position + 1, pageSizes.size)
            release(h)
            val token = ++h.token
            val bw = imgW.coerceAtMost(MAX_BITMAP_WIDTH)
            val bh = (bw.toLong() * ph / pw).toInt().coerceAtLeast(1)
            io.execute {
                val r = renderer ?: return@execute
                val bmp = try {
                    Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888).also { b ->
                        b.eraseColor(Color.WHITE)
                        r.openPage(position).use { it.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) }
                    }
                } catch (_: Throwable) { null } ?: return@execute
                runOnUiThread {
                    if (isDestroyed || h.token != token || h.adapterPosition != position) bmp.recycle()
                    else { h.bitmap = bmp; h.image.setImageBitmap(bmp) }
                }
            }
        }

        private fun release(h: VH) {
            h.image.setImageDrawable(null)
            h.bitmap?.recycle()
            h.bitmap = null
        }

        override fun onViewRecycled(h: VH) {
            h.token++
            release(h)
        }
    }

    override fun onDestroy() {
        val r = renderer
        val fd = pfd
        io.execute {
            try { r?.close() } catch (_: Exception) {}
            try { fd?.close() } catch (_: Exception) {}
        }
        io.shutdown()
        super.onDestroy()
    }
}
