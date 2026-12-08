package shop.cansansolutions.admin

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Context
import android.content.BroadcastReceiver
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.SystemClock
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.util.Base64
import android.view.View
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.graphics.Insets
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.Locale
import java.util.concurrent.Executors

private const val START_URL = "https://cansansolutions.shop/admin"
private const val HOST = "cansansolutions.shop"
private const val ORIGIN = "https://cansansolutions.shop"
private const val MAX_FILE_BYTES = 150L * 1024 * 1024
private const val SPLASH_MAX_MS = 4000L
private const val STALE_MS = 60L * 60 * 1000

private val ALLOWED_MIME = mapOf(
    "pdf" to "application/pdf",
    "csv" to "text/csv",
    "xlsx" to "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "png" to "image/png",
    "jpg" to "image/jpeg",
    "jpeg" to "image/jpeg",
    "txt" to "text/plain",
)

/**
 * Injected into every page: blob/data downloads -> native bridge (chunked), window.print(),
 * and pull-to-refresh gating. All messages are JSON strings sent via CansanBridge.postMessage.
 */
private const val SHIM_JS = """
(function () {
  if (window.__cansanShim) return;
  window.__cansanShim = true;
  var CHUNK = 255 * 1024;
  function post(o) {
    try {
      if (window.CansanBridge) { window.CansanBridge.postMessage(JSON.stringify(o)); return true; }
    } catch (e) {}
    return false;
  }
  function fail(m) { post({ type: 'error', message: String(m || 'Download failed') }); }
  function readSlice(blob) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { var s = String(fr.result); res(s.substring(s.indexOf(',') + 1)); };
      fr.onerror = function () { rej(fr.error || new Error('Read failed')); };
      fr.readAsDataURL(blob);
    });
  }
  function sendBlob(b, name) {
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    var total = Math.max(1, Math.ceil(b.size / CHUNK));
    var seq = 0;
    function next() {
      var start = seq * CHUNK, end = Math.min(b.size, start + CHUNK);
      return readSlice(b.slice(start, end)).then(function (data) {
        var last = seq === total - 1;
        if (!post({ type: 'chunk', id: id, seq: seq, data: data, last: last, name: name, mime: b.type || '' })) {
          throw new Error('Bridge unavailable');
        }
        seq++;
        if (!last) return next();
      });
    }
    return next();
  }
  function isFileLink(a) {
    var h = (a && a.href) || '';
    return a && a.download && (h.indexOf('blob:') === 0 || h.indexOf('data:') === 0);
  }
  // The site's CSP (connect-src 'self') blocks fetch() of blob: URLs, which
  // surfaced as "Failed to fetch". Keep our own reference to every Blob the
  // page turns into an object URL and read it directly; no fetch needed.
  var blobs = new Map();
  var origCreate = URL.createObjectURL;
  URL.createObjectURL = function (obj) {
    var u = origCreate.apply(URL, arguments);
    try { if (obj instanceof Blob) blobs.set(u, obj); } catch (e) {}
    return u;
  };
  function dataUrlToBlob(h) {
    var comma = h.indexOf(',');
    var meta = h.substring(5, comma);
    var body = h.substring(comma + 1);
    var mime = meta.split(';')[0] || 'application/octet-stream';
    if (meta.indexOf(';base64') !== -1) {
      var bin = atob(body), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(body)], { type: mime });
  }
  function send(a) {
    var name = a.download || 'download';
    var h = a.href;
    var p;
    try {
      if (blobs.has(h)) p = Promise.resolve(blobs.get(h));
      else if (h.indexOf('data:') === 0) p = Promise.resolve(dataUrlToBlob(h));
      else p = fetch(h).then(function (r) { return r.blob(); }); // last resort
    } catch (e) { p = Promise.reject(e); }
    p.then(function (b) { return sendBlob(b, name); })
      .catch(function (e) { fail(e && e.message); });
  }
  var origRevoke = URL.revokeObjectURL;
  URL.revokeObjectURL = function (u) {
    setTimeout(function () {
      blobs.delete(u);
      try { origRevoke.call(URL, u); } catch (e) {}
    }, 15000);
  };
  var orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (isFileLink(this)) { send(this); return; }
    return orig.apply(this, arguments);
  };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a') : null;
    if (isFileLink(a)) { e.preventDefault(); send(a); }
  }, true);
  window.print = function () { post({ type: 'print' }); };
  document.addEventListener('touchstart', function (e) {
    var enabled = true;
    try {
      if (document.querySelector('[role=dialog], .fixed.inset-0')) {
        enabled = false;
      } else {
        var el = e.target;
        while (el && el.nodeType === 1 && el !== document.documentElement) {
          if (el.scrollTop > 0) {
            var oy = getComputedStyle(el).overflowY;
            if (oy === 'auto' || oy === 'scroll') { enabled = false; break; }
          }
          el = el.parentElement;
        }
      }
    } catch (x) {}
    post({ type: 'swipe', enabled: enabled });
  }, { capture: true, passive: true });
})();
"""

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var swipe: SwipeRefreshLayout
    private lateinit var progress: ProgressBar
    private lateinit var errorView: View
    private lateinit var errorMsg: TextView
    private var hadError = false
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var cameraFile: File? = null
    private var cameraUri: Uri? = null
    @Volatile private var firstPageLoaded = false
    private var swipeAllowedByPage = true
    private val io = Executors.newSingleThreadExecutor()
    private val pdfDownloads = HashMap<Long, String>() // DownloadManager id -> file name (UI thread)
    private val downloadReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            val name = pdfDownloads.remove(id) ?: return
            val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            val ok = dm.query(DownloadManager.Query().setFilterById(id))?.use {
                it.moveToFirst() && it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) == DownloadManager.STATUS_SUCCESSFUL
            } ?: false
            val uri = if (ok) dm.getUriForDownloadedFile(id) else null
            if (uri != null) startActivity(PdfViewerActivity.intent(this@MainActivity, uri, name))
            else Toast.makeText(this@MainActivity, getString(R.string.download_failed, getString(R.string.err_unknown)), Toast.LENGTH_LONG).show()
        }
    }
    private val rejectedIds = HashSet<String>() // touched on [io] only

    private val fileChooser = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        val cam = cameraFile
        val camUri = cameraUri
        cameraFile = null
        cameraUri = null
        val uris: Array<Uri>? =
            if (res.resultCode == RESULT_OK && res.data?.data == null && res.data?.clipData == null &&
                cam != null && camUri != null && cam.length() > 0
            ) arrayOf(camUri)
            else WebChromeClient.FileChooserParams.parseResult(res.resultCode, res.data)
        fileCallback?.onReceiveValue(uris)
        fileCallback = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        val splashDeadline = SystemClock.uptimeMillis() + SPLASH_MAX_MS
        installSplashScreen().setKeepOnScreenCondition {
            !firstPageLoaded && SystemClock.uptimeMillis() < splashDeadline
        }
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContentView(R.layout.activity_main)

        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root)) { v, insets ->
            val bars: Insets = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        webView = findViewById(R.id.webview)
        swipe = findViewById(R.id.swipe)
        progress = findViewById(R.id.progress)
        errorView = findViewById(R.id.error)
        errorMsg = findViewById(R.id.errorMsg)
        findViewById<Button>(R.id.retry).setOnClickListener { retry() }

        swipe.setColorSchemeResources(R.color.red)
        swipe.setOnChildScrollUpCallback { _, _ -> !swipeAllowedByPage || webView.canScrollVertically(-1) }
        swipe.setOnRefreshListener { webView.reload() }

        ContextCompat.registerReceiver(
            this, downloadReceiver, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE), ContextCompat.RECEIVER_NOT_EXPORTED
        )
        cleanupStaleFiles()
        setupWebView()

        if (savedInstanceState == null || webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl(START_URL)
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (errorView.visibility == View.VISIBLE) {
                    errorView.visibility = View.GONE
                    hadError = false
                }
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
    }

    @Suppress("DEPRECATION")
    @SuppressLint("SetJavaScriptEnabled", "RequiresFeature")
    private fun setupWebView() {
        webView.setBackgroundColor(0xFFFFFFFF.toInt())
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            textZoom = 100
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            userAgentString = "$userAgentString CansanAdminApp/2.0"
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(webView.settings, false)
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK)) {
            WebSettingsCompat.setForceDark(webView.settings, WebSettingsCompat.FORCE_DARK_OFF)
        }
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, false)
        }

        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView, "CansanBridge", setOf(ORIGIN)) { _, message, _, _, _ ->
                message.data?.let { handleBridgeMessage(it) }
            }
        } else {
            webView.addJavascriptInterface(LegacyBridge(), "CansanBridge")
        }

        val docStart = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        if (docStart) {
            WebViewCompat.addDocumentStartJavaScript(
                webView, SHIM_JS, setOf("https://$HOST", "https://*.$HOST")
            )
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                handleUrl(request.url)

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                hadError = false
                swipeAllowedByPage = true
                swipe.isEnabled = true
                if (!docStart) injectShim(view, url)
            }

            override fun onPageFinished(view: WebView, url: String?) {
                swipe.isRefreshing = false
                if (!docStart) injectShim(view, url)
                if (!hadError) errorView.visibility = View.GONE
                firstPageLoaded = true
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) {
                    hadError = true
                    swipe.isRefreshing = false
                    firstPageLoaded = true
                    showError()
                }
            }

            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
                if (request.isForMainFrame && errorResponse.statusCode >= 500) {
                    hadError = true
                    swipe.isRefreshing = false
                    firstPageLoaded = true
                    showError(serverError = true)
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                progress.progress = newProgress
                progress.visibility = if (newProgress < 100) View.VISIBLE else View.GONE
            }

            override fun onShowFileChooser(
                webView: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                return try {
                    var intent = params.createIntent()
                    if (params.acceptTypes.any { it.contains("image", ignoreCase = true) }) {
                        val dir = File(cacheDir, "camera").apply { mkdirs() }
                        val file = File(dir, "IMG_${System.currentTimeMillis()}.jpg")
                        val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", file)
                        val camera = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                            .putExtra(MediaStore.EXTRA_OUTPUT, uri)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                        cameraFile = file
                        cameraUri = uri
                        intent = Intent.createChooser(intent, getString(R.string.choose_file))
                            .putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera))
                    }
                    fileChooser.launch(intent)
                    true
                } catch (e: Exception) {
                    fileCallback?.onReceiveValue(null)
                    fileCallback = null
                    cameraFile = null
                    cameraUri = null
                    false
                }
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            if (url.startsWith("http://") || url.startsWith("https://")) {
                downloadWithManager(url, userAgent, contentDisposition, mimeType)
            }
            // blob:/data: downloads are handled by the injected shim.
        }
    }

    private fun injectShim(view: WebView, url: String?) {
        val host = url?.let { Uri.parse(it).host } ?: return
        if (host == HOST || host.endsWith(".$HOST")) view.evaluateJavascript(SHIM_JS, null)
    }

    // ---- Navigation -------------------------------------------------------------------------

    private fun handleUrl(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase() ?: return false
        return when (scheme) {
            "http", "https" -> {
                val host = uri.host.orEmpty()
                if (scheme == "https" && (host == HOST || host.endsWith(".$HOST"))) false
                else { openExternal(Intent(Intent.ACTION_VIEW, uri)); true }
            }
            "blob", "about" -> false
            "mailto", "tel", "sms", "whatsapp", "geo" -> { openExternal(Intent(Intent.ACTION_VIEW, uri)); true }
            "intent" -> {
                try {
                    val intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME).apply {
                        addCategory(Intent.CATEGORY_BROWSABLE)
                        component = null
                        selector = null
                        flags = flags and (Intent.FLAG_GRANT_READ_URI_PERMISSION or
                            Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
                            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
                            Intent.FLAG_GRANT_PREFIX_URI_PERMISSION).inv()
                    }
                    if (!openExternal(intent, toastOnFail = false)) {
                        val fallback = intent.getStringExtra("browser_fallback_url")?.let { Uri.parse(it) }
                        if (fallback != null && fallback.scheme.equals("https", ignoreCase = true)) {
                            openExternal(Intent(Intent.ACTION_VIEW, fallback))
                        }
                    }
                } catch (_: Exception) {
                }
                true
            }
            else -> true // block everything else silently
        }
    }

    private fun openExternal(intent: Intent, toastOnFail: Boolean = true): Boolean = try {
        startActivity(intent)
        true
    } catch (_: ActivityNotFoundException) {
        if (toastOnFail) Toast.makeText(this, R.string.no_app_found, Toast.LENGTH_SHORT).show()
        false
    } catch (_: SecurityException) {
        false
    }

    // ---- Offline / error --------------------------------------------------------------------

    private fun isOnline(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun showError(serverError: Boolean = false) {
        errorMsg.setText(
            when {
                serverError -> R.string.error_server
                isOnline() -> R.string.error_unreachable
                else -> R.string.error_offline
            }
        )
        progress.visibility = View.GONE
        errorView.visibility = View.VISIBLE
    }

    private fun retry() {
        if (!isOnline()) {
            showError()
            Toast.makeText(this, R.string.still_offline, Toast.LENGTH_SHORT).show()
            return
        }
        errorView.visibility = View.GONE
        val url = webView.url
        if (url.isNullOrEmpty() || url.startsWith("chrome-error") || url == "about:blank") {
            webView.loadUrl(START_URL)
        } else {
            webView.reload()
        }
    }

    // ---- Bridge -----------------------------------------------------------------------------

    /** Fallback for WebViews without WEB_MESSAGE_LISTENER: verifies the current page host on the UI thread. */
    inner class LegacyBridge {
        @JavascriptInterface
        fun postMessage(json: String?) {
            if (json == null) return
            runOnUiThread {
                val u = Uri.parse(webView.url ?: return@runOnUiThread)
                if (u.scheme == "https" && u.host == HOST) handleBridgeMessage(json)
            }
        }
    }

    /** Called on the UI thread. */
    private fun handleBridgeMessage(json: String) {
        val msg = try { JSONObject(json) } catch (_: Exception) { return }
        when (msg.optString("type")) {
            "chunk" -> {
                val id = msg.optString("id").filter { it.isLetterOrDigit() || it == '-' || it == '_' }.take(64)
                if (id.isEmpty()) return
                val seq = msg.optInt("seq", -1)
                val data = msg.optString("data")
                val last = msg.optBoolean("last", false)
                val name = msg.optString("name")
                io.execute { handleChunk(id, seq, data, last, name) }
            }
            "error" -> toast(getString(R.string.download_failed, msg.optString("message").take(120).ifBlank { getString(R.string.err_unknown) }), long = true)
            "print" -> {
                val pm = getSystemService(Context.PRINT_SERVICE) as PrintManager
                val job = getString(R.string.print_job)
                pm.print(job, webView.createPrintDocumentAdapter(job), PrintAttributes.Builder().build())
            }
            "swipe" -> {
                swipeAllowedByPage = msg.optBoolean("enabled", true)
                swipe.isEnabled = swipeAllowedByPage
            }
        }
    }

    private fun toast(text: String, long: Boolean = false) = runOnUiThread {
        if (!isFinishing) Toast.makeText(this, text, if (long) Toast.LENGTH_LONG else Toast.LENGTH_SHORT).show()
    }

    // ---- Downloads --------------------------------------------------------------------------

    /** Reduce a page-provided name to a safe file name; null if the extension is not allowed. */
    private fun sanitizeName(raw: String): Pair<String, String>? {
        var n = raw.replace(Regex("[\\p{Cntrl}]"), "")
            .replace(Regex("[\\\\/:*?\"<>|]"), "_")
            .trim()
            .trimStart('.')
            .trim()
        val ext = n.substringAfterLast('.', "").lowercase(Locale.ROOT)
        val mime = ALLOWED_MIME[ext] ?: return null
        var base = n.substring(0, n.length - ext.length - 1).trim().trimEnd('.')
        if (base.isEmpty()) base = "download"
        val maxBase = 100 - ext.length - 1
        if (base.length > maxBase) base = base.substring(0, maxBase)
        return "$base.$ext" to mime
    }

    /** Runs on [io]. */
    private fun handleChunk(id: String, seq: Int, data: String, last: Boolean, rawName: String) {
        val dir = File(cacheDir, "shared").apply { mkdirs() }
        val tmp = File(dir, id)
        try {
            if (seq == 0) {
                rejectedIds.remove(id)
                if (sanitizeName(rawName) == null) {
                    rejectedIds.add(id)
                    tmp.delete()
                    toast(getString(R.string.download_failed, getString(R.string.err_file_type)), long = true)
                    return
                }
                tmp.delete()
            }
            if (id in rejectedIds) { if (last) rejectedIds.remove(id); return }
            if (seq < 0 || (seq > 0 && !tmp.exists())) return
            val bytes = Base64.decode(data, Base64.DEFAULT)
            if (tmp.length() + bytes.size > MAX_FILE_BYTES) {
                tmp.delete()
                rejectedIds.add(id)
                toast(getString(R.string.download_failed, getString(R.string.err_too_large)), long = true)
                return
            }
            FileOutputStream(tmp, true).use { it.write(bytes) }
            if (!last) return

            val (name, mime) = sanitizeName(rawName) ?: run {
                tmp.delete()
                toast(getString(R.string.download_failed, getString(R.string.err_file_type)), long = true)
                return
            }
            val (finalName, uri) = saveToDownloads(tmp, name, mime)
            runOnUiThread {
                if (!isFinishing && !isDestroyed) {
                    if (mime == "application/pdf") startActivity(PdfViewerActivity.intent(this, uri, finalName))
                    else showSavedDialog(finalName, mime, uri)
                }
            }
        } catch (e: Exception) {
            tmp.delete()
            toast(getString(R.string.download_failed, e.message?.take(120) ?: getString(R.string.err_unknown)), long = true)
        }
    }

    private fun downloadWithManager(url: String, ua: String?, disposition: String?, mime: String?) {
        try {
            val name = URLUtil.guessFileName(url, disposition, mime)
                .replace(Regex("[\\p{Cntrl}]"), "").replace(Regex("[\\\\/:*?\"<>|]"), "_")
                .trimStart('.').ifBlank { "download" }.take(100)
            val req = DownloadManager.Request(Uri.parse(url))
                .setTitle(name)
                .setMimeType(mime)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            CookieManager.getInstance().getCookie(url)?.let { req.addRequestHeader("Cookie", it) }
            ua?.let { req.addRequestHeader("User-Agent", it) }
            if (Build.VERSION.SDK_INT >= 29) {
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
            } else {
                req.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, name)
            }
            val id = (getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(req)
            if (mime == "application/pdf" || name.lowercase(Locale.ROOT).endsWith(".pdf")) pdfDownloads[id] = name
            Toast.makeText(this, getString(R.string.downloading_file, name), Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(this, R.string.download_failed_generic, Toast.LENGTH_LONG).show()
        }
    }

    private fun mediaStoreNameExists(name: String): Boolean {
        contentResolver.query(
            MediaStore.Downloads.EXTERNAL_CONTENT_URI,
            arrayOf(MediaStore.Downloads._ID),
            "${MediaStore.Downloads.DISPLAY_NAME}=? AND ${MediaStore.Downloads.RELATIVE_PATH} LIKE ?",
            arrayOf(name, "${Environment.DIRECTORY_DOWNLOADS}/%"),
            null
        )?.use { return it.count > 0 }
        return false
    }

    private fun uniqueName(name: String, exists: (String) -> Boolean): String {
        if (!exists(name)) return name
        val base = name.substringBeforeLast('.')
        val ext = name.substringAfterLast('.')
        for (i in 1..99) {
            val cand = "$base ($i).$ext"
            if (!exists(cand)) return cand
        }
        return "$base (${System.currentTimeMillis()}).$ext"
    }

    /** Runs on [io]. Moves [tmp] into Downloads; returns the final display name and a URI usable for open/share. */
    private fun saveToDownloads(tmp: File, name: String, mime: String): Pair<String, Uri> {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                val display = uniqueName(name) { mediaStoreNameExists(it) }
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, display)
                    put(MediaStore.Downloads.MIME_TYPE, mime)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("MediaStore insert failed")
                try {
                    val out = contentResolver.openOutputStream(uri) ?: throw IllegalStateException("Cannot open output")
                    out.use { o -> tmp.inputStream().use { it.copyTo(o) } }
                    contentResolver.update(uri, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
                } catch (e: Exception) {
                    contentResolver.delete(uri, null, null)
                    throw e
                }
                return display to uri
            }
            val dir = (getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: filesDir).apply { mkdirs() }
            val display = uniqueName(name) { File(dir, it).exists() }
            val file = File(dir, display)
            tmp.copyTo(file, overwrite = false)
            return display to FileProvider.getUriForFile(this, "$packageName.files", file)
        } finally {
            tmp.delete()
        }
    }

    private fun showSavedDialog(name: String, mime: String, uri: Uri) {
        AlertDialog.Builder(this)
            .setTitle(R.string.saved_title)
            .setMessage(name)
            .setPositiveButton(R.string.btn_open) { _, _ ->
                val view = Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                openExternal(view)
            }
            .setNeutralButton(R.string.btn_share) { _, _ ->
                val send = Intent(Intent.ACTION_SEND).setType(mime)
                    .putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                try {
                    startActivity(Intent.createChooser(send, getString(R.string.share_title, name)))
                } catch (_: ActivityNotFoundException) {
                    Toast.makeText(this, R.string.no_app_found, Toast.LENGTH_SHORT).show()
                }
            }
            .setNegativeButton(R.string.btn_close, null)
            .show()
    }

    private fun cleanupStaleFiles() {
        io.execute {
            val cutoff = System.currentTimeMillis() - STALE_MS
            listOf("shared", "camera").forEach { d ->
                File(cacheDir, d).listFiles()?.forEach { if (it.lastModified() < cutoff) it.delete() }
            }
        }
    }

    // ---- Lifecycle --------------------------------------------------------------------------

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        fileCallback?.onReceiveValue(null)
        fileCallback = null
        io.shutdown()
        try { unregisterReceiver(downloadReceiver) } catch (_: Exception) {}
        webView.destroy()
        super.onDestroy()
    }
}
