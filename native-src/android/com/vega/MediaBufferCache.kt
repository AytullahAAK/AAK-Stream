package com.vega

import fi.iki.elonen.NanoHTTPD
import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.RandomAccessFile
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.max
import kotlin.math.min

/**
 * Sequential disk-backed HTTP media cache & range proxy shared by both
 * Main VideoPlayer (loopback) and Cast Player (Chromecast / DLNA / Vega Cast).
 *
 * Keeps RAM flat (~128 KB worker buffer) while buffering up to the entire movie
 * on disk (limitBytes == 0) or honoring the user's configured disk limit (> 0).
 */
class MediaBufferCache(
    cacheRoot: File,
    val sessionId: String,
    private val sourceUrl: String,
    private val headers: Map<String, String>,
    private val defaultMimeType: String,
    private val httpClient: OkHttpClient,
    @Volatile var limitBytes: Long = 0L // 0L = Unlimited (full movie), > 0 = forward cap in bytes
) {
    companion object {
        private const val TAG = "MediaBufferCache"
        private const val CHUNK_SIZE = 128 * 1024
        private const val MIN_FREE_DISK_BYTES = 512L * 1024L * 1024L
        private const val REPOSITION_THRESHOLD_BYTES = 2L * 1024L * 1024L
        private const val TAIL_PROBE_WINDOW_BYTES = 4L * 1024L * 1024L
        private const val DEFAULT_USER_AGENT =
            "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"

        fun cleanupOrphaned(cacheRoot: File, activeSessionIds: Set<String>) {
            try {
                if (!cacheRoot.exists() || !cacheRoot.isDirectory) return
                cacheRoot.listFiles()?.forEach { child ->
                    val name = child.name
                    val keep = activeSessionIds.any { id -> name == id || name.startsWith("${id}_") }
                    if (!keep) {
                        child.deleteRecursively()
                    }
                }
            } catch (_: Exception) {}
        }
    }

    data class BufferProgress(
        val bufferedEndBytes: Long,
        val totalBytes: Long,
        val activeAheadBytes: Long,
        val totalCachedBytes: Long
    )

    private val sessionDir = File(cacheRoot, sessionId).apply { mkdirs() }
    private val dataFile = File(sessionDir, "media.bin")
    private val lock = Object()
    private val raf = RandomAccessFile(dataFile, "rw")
    // Merged inclusive intervals [start, end]
    private val intervals = ArrayList<Pair<Long, Long>>()
    private val activeCalls: MutableSet<Call> = ConcurrentHashMap.newKeySet()
    private val closed = AtomicBoolean(false)
    private val workerFailure = AtomicReference<String?>(null)
    private val probeDone = AtomicBoolean(false)

    @Volatile private var contentLength: Long = -1L
    @Volatile private var acceptRanges: Boolean = true
    @Volatile private var resolvedMimeType: String = defaultMimeType.ifBlank { "video/mp4" }
    @Volatile private var activeReadOffset: Long = 0L
    @Volatile private var requestedSeekCursor: Long = -1L
    @Volatile private var prefetchCursor: Long = 0L
    @Volatile private var totalCachedBytesCached: Long = 0L
    @Volatile private var lowDiskPaused: Boolean = false
    private val redirectUrl = AtomicReference<String>(sourceUrl)

    private var workerThread: Thread? = null

    fun start() {
        if (closed.get()) return
        synchronized(lock) {
            if (workerThread != null) return
            workerThread = Thread({ runPrefetchLoop() }, "vega-buf-$sessionId").apply {
                isDaemon = true
                start()
            }
        }
    }

    fun getProgress(): BufferProgress {
        synchronized(lock) {
            val total = contentLength
            val readAt = activeReadOffset
            var startContiguousEnd = 0L
            for ((s, e) in intervals) {
                if (s <= startContiguousEnd) {
                    startContiguousEnd = max(startContiguousEnd, e + 1)
                }
            }
            var aheadBytes = 0L
            for ((s, e) in intervals) {
                if (readAt in s..e) {
                    aheadBytes = e + 1 - readAt
                    break
                }
            }
            return BufferProgress(
                bufferedEndBytes = startContiguousEnd,
                totalBytes = max(total, startContiguousEnd),
                activeAheadBytes = aheadBytes,
                totalCachedBytes = totalCachedBytesCached
            )
        }
    }

    fun updateLimitBytes(newLimitBytes: Long) {
        synchronized(lock) {
            limitBytes = newLimitBytes
            lock.notifyAll()
        }
    }

    fun close() {
        if (!closed.compareAndSet(false, true)) return
        activeCalls.forEach { call -> try { call.cancel() } catch (_: Exception) {} }
        activeCalls.clear()
        synchronized(lock) {
            lock.notifyAll()
            try { raf.close() } catch (_: Exception) {}
        }
        Thread {
            try { sessionDir.deleteRecursively() } catch (_: Exception) {}
        }.start()
    }

    private fun buildRequest(rangeStart: Long, rangeEnd: Long = -1L, headOnly: Boolean = false): Request {
        val url = redirectUrl.get()
        val builder = Request.Builder().url(url)
        headers.forEach { (k, v) -> builder.header(k, v) }
        if (!headers.keys.any { it.equals("user-agent", ignoreCase = true) }) {
            builder.header("User-Agent", DEFAULT_USER_AGENT)
        }
        if (headOnly) {
            builder.head()
        } else if (rangeStart >= 0L) {
            val headerVal = if (rangeEnd >= rangeStart) "bytes=$rangeStart-$rangeEnd" else "bytes=$rangeStart-"
            builder.header("Range", headerVal)
        }
        return builder.build()
    }

    private fun ensureMetadataProbed(): Boolean {
        if (probeDone.get()) return true
        val url = sourceUrl
        val builder = Request.Builder().url(url)
        headers.forEach { (k, v) -> builder.header(k, v) }
        if (!headers.keys.any { it.equals("user-agent", ignoreCase = true) }) {
            builder.header("User-Agent", DEFAULT_USER_AGENT)
        }
        // Probe with Range: bytes=0-0 so servers reveal full Content-Range without wasting body.
        builder.header("Range", "bytes=0-0")
        val call = httpClient.newCall(builder.build())
        activeCalls.add(call)
        try {
            call.execute().use { resp ->
                if (!resp.isSuccessful && resp.code != 206) {
                    workerFailure.compareAndSet(null, "Upstream HTTP ${resp.code}")
                    return false
                }
                val finalUrl = resp.request.url.toString()
                if (finalUrl.isNotBlank()) redirectUrl.set(finalUrl)
                resp.header("Content-Type")?.takeIf { it.isNotBlank() }?.let { resolvedMimeType = it }
                if (resp.code == 206) {
                    acceptRanges = true
                    val cr = resp.header("Content-Range")
                    val total = cr?.substringAfter('/')?.toLongOrNull()
                    if (total != null && total > 0L) {
                        contentLength = total
                    }
                    // Consume the single probed byte (if any) straight into cache at offset 0
                    val bytes = resp.body?.bytes()
                    if (bytes != null && bytes.isNotEmpty()) {
                        writeInterval(0L, bytes, bytes.size)
                    }
                } else {
                    val ar = resp.header("Accept-Ranges")
                    acceptRanges = ar == null || !ar.equals("none", ignoreCase = true)
                    val len = resp.body?.contentLength() ?: -1L
                    if (len > 0L) contentLength = len
                }
                probeDone.set(true)
                return true
            }
        } catch (e: Exception) {
            if (!closed.get()) {
                workerFailure.compareAndSet(null, e.message ?: "Network probe failed")
            }
            return false
        } finally {
            activeCalls.remove(call)
            synchronized(lock) { lock.notifyAll() }
        }
    }

    private fun writeInterval(offset: Long, data: ByteArray, length: Int) {
        if (length <= 0 || closed.get()) return
        synchronized(lock) {
            if (closed.get()) return
            try {
                raf.seek(offset)
                raf.write(data, 0, length)
                addIntervalLocked(offset, offset + length - 1L)
                lock.notifyAll()
            } catch (e: IOException) {
                VegaLog.w(TAG, "Cache write failed at $offset: ${e.message}")
            }
        }
    }

    private fun addIntervalLocked(newStart: Long, newEnd: Long) {
        if (newEnd < newStart) return
        var mergedStart = newStart
        var mergedEnd = newEnd
        val nextList = ArrayList<Pair<Long, Long>>(intervals.size + 1)
        var inserted = false
        for ((s, e) in intervals) {
            if (e + 1L < mergedStart) {
                nextList.add(s to e)
            } else if (mergedEnd + 1L < s) {
                if (!inserted) {
                    nextList.add(mergedStart to mergedEnd)
                    inserted = true
                }
                nextList.add(s to e)
            } else {
                mergedStart = min(mergedStart, s)
                mergedEnd = max(mergedEnd, e)
            }
        }
        if (!inserted) nextList.add(mergedStart to mergedEnd)
        intervals.clear()
        intervals.addAll(nextList)
        var sum = 0L
        for ((s, e) in intervals) sum += (e - s + 1L)
        totalCachedBytesCached = sum
    }

    private fun nextUncachedPositionLocked(from: Long): Long {
        var pos = max(0L, from)
        for ((s, e) in intervals) {
            if (pos < s) return pos
            if (pos <= e) pos = e + 1L
        }
        return pos
    }

    private fun runPrefetchLoop() {
        val buf = ByteArray(CHUNK_SIZE)
        var retries = 0
        while (!closed.get()) {
            if (!probeDone.get()) {
                if (!ensureMetadataProbed()) {
                    if (closed.get() || retries >= 3) break
                    retries++
                    try { Thread.sleep(400L * retries) } catch (_: InterruptedException) { break }
                    continue
                }
            }

            var fetchFrom = -1L
            synchronized(lock) {
                val pendingSeek = requestedSeekCursor
                if (pendingSeek >= 0L) {
                    prefetchCursor = pendingSeek
                    requestedSeekCursor = -1L
                }
                var candidate = nextUncachedPositionLocked(prefetchCursor)
                prefetchCursor = candidate

                val knownTotal = contentLength
                var shouldWaitMs = 0L
                if (knownTotal > 0L && candidate >= knownTotal) {
                    // Entire range cached from current cursor to EOF; check if earlier bytes are missing.
                    val earliestGap = nextUncachedPositionLocked(0L)
                    if (earliestGap >= knownTotal) {
                        // 100% of movie is cached on disk! Sleep until close or limit update.
                        shouldWaitMs = 1000L
                    } else if (limitBytes == 0L) {
                        candidate = earliestGap
                        prefetchCursor = earliestGap
                    } else {
                        shouldWaitMs = 500L
                    }
                }

                // Respect user's custom limit (if > 0) or disk safety margin (512 MB free)
                if (shouldWaitMs == 0L && limitBytes > 0L) {
                    val allowedEnd = activeReadOffset + limitBytes
                    if (candidate >= allowedEnd) {
                        shouldWaitMs = 400L
                    }
                }
                if (shouldWaitMs == 0L) {
                    val usable = sessionDir.usableSpace
                    if (usable in 1L until MIN_FREE_DISK_BYTES) {
                        if (!lowDiskPaused) {
                            lowDiskPaused = true
                            VegaLog.w(TAG, "Low disk space (${usable / (1024 * 1024)} MB free); pausing pre-buffer ahead")
                        }
                        shouldWaitMs = 2000L
                    } else {
                        lowDiskPaused = false
                        fetchFrom = candidate
                    }
                }
                if (shouldWaitMs > 0L) {
                    try { lock.wait(shouldWaitMs) } catch (_: InterruptedException) { return }
                }
            }
            if (fetchFrom < 0L) continue

            val req = buildRequest(if (acceptRanges) fetchFrom else -1L)
            val call = httpClient.newCall(req)
            activeCalls.add(call)
            var currentPos = if (acceptRanges) fetchFrom else 0L
            try {
                call.execute().use { resp ->
                    if (!resp.isSuccessful && resp.code != 206) {
                        if (closed.get()) return
                        workerFailure.set("Upstream HTTP ${resp.code}")
                        retries++
                        if (retries > 4) return
                        try { Thread.sleep(500L * retries) } catch (_: InterruptedException) { return }
                        return@use
                    }
                    retries = 0
                    val body = resp.body ?: return@use
                    if (contentLength <= 0L) {
                        val cl = body.contentLength()
                        if (cl > 0L && resp.code == 200) contentLength = cl
                    }
                    val stream = body.byteStream()
                    while (!closed.get()) {
                        synchronized(lock) {
                            if (requestedSeekCursor >= 0L) {
                                // Immediate jump requested by user scrub!
                                return@use
                            }
                            val limit = limitBytes
                            while (!closed.get() && requestedSeekCursor < 0L &&
                                ((limit > 0L && currentPos >= activeReadOffset + limit) ||
                                        (sessionDir.usableSpace in 1L until MIN_FREE_DISK_BYTES))
                            ) {
                                lock.wait(400L)
                            }
                            if (closed.get() || requestedSeekCursor >= 0L) return@use
                        }
                        val n = stream.read(buf)
                        if (n < 0) {
                            synchronized(lock) {
                                if (contentLength <= 0L && currentPos > 0L) contentLength = currentPos
                                lock.notifyAll()
                            }
                            break
                        }
                        if (n > 0) {
                            writeInterval(currentPos, buf, n)
                            currentPos += n
                            prefetchCursor = currentPos
                        }
                    }
                }
            } catch (e: Exception) {
                if (closed.get()) return
                val msg = e.message ?: ""
                if (msg.contains("Canceled", ignoreCase = true) || msg.contains("Socket closed", ignoreCase = true)) {
                    // Normal seek abort
                    continue
                }
                retries++
                if (retries > 6) {
                    workerFailure.compareAndSet(null, msg.ifBlank { "Stream pre-buffer failed" })
                    synchronized(lock) { lock.notifyAll() }
                    return
                }
                try { Thread.sleep(500L * retries) } catch (_: InterruptedException) { return }
            } finally {
                activeCalls.remove(call)
            }
        }
    }

    fun serve(rangeHeader: String?, method: NanoHTTPD.Method, corsHeaders: Map<String, String>): NanoHTTPD.Response {
        start()
        if (!probeDone.get()) {
            synchronized(lock) {
                val deadline = System.currentTimeMillis() + 8_000L
                while (!closed.get() && !probeDone.get() && workerFailure.get() == null && System.currentTimeMillis() < deadline) {
                    lock.wait(100L)
                }
            }
        }
        val total = contentLength
        if (method == NanoHTTPD.Method.HEAD) {
            val resp = if (total >= 0L) {
                NanoHTTPD.newFixedLengthResponse(NanoHTTPD.Response.Status.OK, resolvedMimeType, ByteArrayInputStream(ByteArray(0)), total)
            } else {
                NanoHTTPD.newFixedLengthResponse(NanoHTTPD.Response.Status.OK, resolvedMimeType, ByteArrayInputStream(ByteArray(0)), 0L)
            }
            resp.addHeader("Accept-Ranges", if (acceptRanges) "bytes" else "none")
            corsHeaders.forEach { (k, v) -> resp.addHeader(k, v) }
            return resp
        }

        if (total <= 0L && !acceptRanges) {
            // Live / chunked upstream fallback without random-access range length
            val req = buildRequest(-1L)
            val resp = httpClient.newCall(req).execute()
            val body = resp.body
            val stream = body?.byteStream() ?: ByteArrayInputStream(ByteArray(0))
            val len = body?.contentLength() ?: -1L
            val out = if (len >= 0L) {
                NanoHTTPD.newFixedLengthResponse(NanoHTTPD.Response.Status.OK, resolvedMimeType, stream, len)
            } else {
                NanoHTTPD.newChunkedResponse(NanoHTTPD.Response.Status.OK, resolvedMimeType, stream)
            }
            corsHeaders.forEach { (k, v) -> out.addHeader(k, v) }
            return out
        }

        var start = 0L
        var end = if (total > 0L) total - 1L else Long.MAX_VALUE - 1L
        var isRangeRequest = false
        if (!rangeHeader.isNullOrBlank()) {
            val cleaned = rangeHeader.substringAfter("bytes=", "").trim()
            val dash = cleaned.indexOf('-')
            if (dash >= 0) {
                val p0 = cleaned.substring(0, dash).trim().toLongOrNull()
                val p1 = cleaned.substring(dash + 1).trim().toLongOrNull()
                if (p0 != null) {
                    start = p0
                    if (p1 != null && p1 >= p0) end = if (total > 0L) min(p1, total - 1L) else p1
                    isRangeRequest = true
                } else if (p1 != null && total > 0L) {
                    start = max(0L, total - p1)
                    end = total - 1L
                    isRangeRequest = true
                }
            }
        }

        if (total > 0L && start >= total) {
            return NanoHTTPD.newFixedLengthResponse(NanoHTTPD.Response.Status.RANGE_NOT_SATISFIABLE, NanoHTTPD.MIME_PLAINTEXT, "").apply {
                addHeader("Content-Range", "bytes */$total")
                corsHeaders.forEach { (k, v) -> addHeader(k, v) }
            }
        }

        val reqLen = if (end < Long.MAX_VALUE - 1L) (end - start + 1L) else -1L
        val isTailMetadataProbe = total > 16L * 1024L * 1024L &&
                ((start >= total - TAIL_PROBE_WINDOW_BYTES) || (reqLen in 1L..(256L * 1024L)))

        val isAlreadyNearPrefetchOrCached = synchronized(lock) {
            intervals.any { (s, e) -> start in s..e } ||
                    (start >= prefetchCursor && start <= prefetchCursor + REPOSITION_THRESHOLD_BYTES)
        }

        // Fast direct range pass for MP4 tail moov probes so sequential 0->100% cache stays uninterrupted.
        if (!isAlreadyNearPrefetchOrCached && isTailMetadataProbe && acceptRanges) {
            val probeReq = buildRequest(start, if (reqLen > 0L) end else -1L)
            val probeResp = httpClient.newCall(probeReq).execute()
            val body = probeResp.body
            val rawBytes = try {
                if (reqLen in 1L..TAIL_PROBE_WINDOW_BYTES) body?.bytes() else null
            } finally {
                probeResp.close()
            }
            if (rawBytes != null) {
                writeInterval(start, rawBytes, rawBytes.size)
                val resp = NanoHTTPD.newFixedLengthResponse(
                    if (isRangeRequest) NanoHTTPD.Response.Status.PARTIAL_CONTENT else NanoHTTPD.Response.Status.OK,
                    resolvedMimeType,
                    ByteArrayInputStream(rawBytes),
                    rawBytes.size.toLong()
                )
                resp.addHeader("Accept-Ranges", "bytes")
                if (isRangeRequest && total > 0L) {
                    resp.addHeader("Content-Range", "bytes $start-${start + rawBytes.size - 1L}/$total")
                }
                corsHeaders.forEach { (k, v) -> resp.addHeader(k, v) }
                return resp
            }
        }

        // Genuine playback or seek position: anchor activeReadOffset & move prefetcher if needed.
        synchronized(lock) {
            activeReadOffset = start
            val inCache = intervals.any { (s, e) -> start in s..e }
            if (!inCache && (start < prefetchCursor || start > prefetchCursor + REPOSITION_THRESHOLD_BYTES)) {
                requestedSeekCursor = start
                activeCalls.forEach { c -> try { c.cancel() } catch (_: Exception) {} }
            }
            lock.notifyAll()
        }

        val maxEnd = if (total > 0L) min(end, total - 1L) else end
        val responseLen = if (total > 0L) maxEnd - start + 1L else -1L
        val stream = DiskBackedStream(start, maxEnd)
        val status = if (isRangeRequest) NanoHTTPD.Response.Status.PARTIAL_CONTENT else NanoHTTPD.Response.Status.OK
        val resp = if (responseLen >= 0L) {
            NanoHTTPD.newFixedLengthResponse(status, resolvedMimeType, stream, responseLen)
        } else {
            NanoHTTPD.newChunkedResponse(status, resolvedMimeType, stream)
        }
        resp.addHeader("Accept-Ranges", "bytes")
        if (isRangeRequest && total > 0L) {
            resp.addHeader("Content-Range", "bytes $start-$maxEnd/$total")
        }
        corsHeaders.forEach { (k, v) -> resp.addHeader(k, v) }
        return resp
    }

    private inner class DiskBackedStream(
        private val startOffset: Long,
        private val maxEndOffset: Long
    ) : InputStream() {
        private var pos = startOffset
        private var streamClosed = false

        override fun read(): Int {
            val one = ByteArray(1)
            val n = read(one, 0, 1)
            return if (n <= 0) -1 else (one[0].toInt() and 0xFF)
        }

        override fun read(b: ByteArray, off: Int, len: Int): Int {
            if (len == 0) return 0
            if (streamClosed || pos > maxEndOffset) return -1
            val waitDeadline = System.currentTimeMillis() + 30_000L

            synchronized(lock) {
                activeReadOffset = pos
                while (!closed.get() && !streamClosed) {
                    val knownTotal = contentLength
                    if (knownTotal > 0L && pos >= knownTotal) return -1
                    if (pos > maxEndOffset) return -1

                    // Check how many contiguous bytes starting at [pos] exist on disk.
                    var availEnd = -1L
                    for ((s, e) in intervals) {
                        if (pos in s..e) {
                            availEnd = e
                            break
                        }
                    }
                    if (availEnd >= pos) {
                        val toRead = minOf(
                            len.toLong(),
                            availEnd - pos + 1L,
                            maxEndOffset - pos + 1L
                        ).toInt()
                        if (toRead <= 0) return -1
                        return try {
                            raf.seek(pos)
                            val got = raf.read(b, off, toRead)
                            if (got > 0) {
                                pos += got
                                activeReadOffset = pos
                                lock.notifyAll()
                            }
                            got
                        } catch (e: IOException) {
                            -1
                        }
                    }

                    workerFailure.get()?.let { err ->
                        throw IOException(err)
                    }
                    if (System.currentTimeMillis() >= waitDeadline) {
                        throw IOException("Timed out buffering media at offset $pos")
                    }
                    // Ensure prefetcher is pointed at [pos] if somehow ahead or behind
                    if (requestedSeekCursor < 0L && (pos < prefetchCursor || pos > prefetchCursor + REPOSITION_THRESHOLD_BYTES)) {
                        requestedSeekCursor = pos
                    }
                    lock.notifyAll()
                    try {
                        lock.wait(200L)
                    } catch (_: InterruptedException) {
                        Thread.currentThread().interrupt()
                        return -1
                    }
                }
            }
            return -1
        }

        override fun close() {
            synchronized(lock) {
                streamClosed = true
                lock.notifyAll()
            }
        }
    }
}

/**
 * Sequential disk segment prefetcher for HLS VOD (#EXT-X-ENDLIST) playlists.
 * Serves cached .ts / .m4s segments directly from disk for both Main VideoPlayer
 * and Cast Player while respecting device storage floor or user Settings cap.
 */
class HlsVodPrefetcher(
    cacheRoot: File,
    val sessionId: String,
    private val headers: Map<String, String>,
    private val httpClient: OkHttpClient,
    @Volatile var limitBytes: Long = 0L
) {
    companion object {
        private const val TAG = "HlsVodPrefetcher"
        private const val MIN_FREE_DISK_BYTES = 512L * 1024L * 1024L
        private const val DEFAULT_USER_AGENT =
            "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
    }

    data class SegmentEntry(
        val url: String,
        val durationSec: Double,
        val fileName: String,
        @Volatile var cachedBytes: Long = 0L
    )

    data class HlsBufferProgress(
        val bufferedSeconds: Double,
        val totalSeconds: Double,
        val bufferedBytes: Long
    )

    private val sessionDir = File(cacheRoot, "${sessionId}_hls").apply { mkdirs() }
    private val lock = Object()
    private val closed = AtomicBoolean(false)
    private val activeCalls: MutableSet<Call> = ConcurrentHashMap.newKeySet()
    @Volatile private var segments: List<SegmentEntry> = emptyList()
    @Volatile private var lastServedIndex: Int = 0
    @Volatile private var workerStarted = false
    private var totalDurationSec: Double = 0.0

    fun setPlaylist(items: List<Pair<String, Double>>) {
        if (closed.get() || items.isEmpty() || limitBytes < 0L) return
        synchronized(lock) {
            if (segments.isNotEmpty() && segments.size == items.size && segments[0].url == items[0].first) {
                return
            }
            val list = ArrayList<SegmentEntry>(items.size)
            var sumDur = 0.0
            for ((index, pair) in items.withIndex()) {
                val fileName = "seg_${index}.bin"
                val existing = File(sessionDir, fileName)
                val size = if (existing.isFile) existing.length() else 0L
                list.add(SegmentEntry(pair.first, pair.second, fileName, size))
                sumDur += pair.second
            }
            segments = list
            totalDurationSec = sumDur
            if (!workerStarted) {
                workerStarted = true
                Thread({ runPrefetch() }, "vega-hls-buf-$sessionId").apply {
                    isDaemon = true
                    start()
                }
            } else {
                lock.notifyAll()
            }
        }
    }

    fun getProgress(): HlsBufferProgress {
        synchronized(lock) {
            var bufferedSec = 0.0
            var totalCached = 0L
            for (seg in segments) {
                val bytes = seg.cachedBytes
                if (bytes > 0L) totalCached += bytes
            }
            // Sum contiguous cached segment duration from start (0 -> playhead -> ahead)
            for (seg in segments) {
                if (seg.cachedBytes > 0L) bufferedSec += seg.durationSec
                else break
            }
            return HlsBufferProgress(bufferedSec, totalDurationSec, totalCached)
        }
    }

    fun recordServedAndOpenCached(
        targetUrl: String,
        rangeHeader: String?,
        method: NanoHTTPD.Method,
        corsHeaders: Map<String, String>
    ): NanoHTTPD.Response? {
        val currentSegments = segments
        if (currentSegments.isEmpty()) return null
        val idx = currentSegments.indexOfFirst { it.url == targetUrl }
        if (idx < 0) return null
        synchronized(lock) {
            lastServedIndex = idx
            lock.notifyAll()
        }
        val entry = currentSegments[idx]
        val file = File(sessionDir, entry.fileName)
        if (!file.isFile || file.length() <= 0L) return null

        val fileLen = file.length()
        if (method == NanoHTTPD.Method.HEAD) {
            val resp = NanoHTTPD.newFixedLengthResponse(
                NanoHTTPD.Response.Status.OK,
                "video/mp2t",
                ByteArrayInputStream(ByteArray(0)),
                fileLen
            )
            resp.addHeader("Accept-Ranges", "bytes")
            corsHeaders.forEach { (k, v) -> resp.addHeader(k, v) }
            return resp
        }
        var start = 0L
        var end = fileLen - 1L
        var isRange = false
        if (!rangeHeader.isNullOrBlank()) {
            val cleaned = rangeHeader.substringAfter("bytes=", "").trim()
            val dash = cleaned.indexOf('-')
            if (dash >= 0) {
                val p0 = cleaned.substring(0, dash).trim().toLongOrNull()
                val p1 = cleaned.substring(dash + 1).trim().toLongOrNull()
                if (p0 != null) {
                    start = p0
                    if (p1 != null && p1 >= p0) end = min(p1, fileLen - 1L)
                    isRange = true
                }
            }
        }
        if (start > end || start >= fileLen) {
            return NanoHTTPD.newFixedLengthResponse(NanoHTTPD.Response.Status.RANGE_NOT_SATISFIABLE, NanoHTTPD.MIME_PLAINTEXT, "").apply {
                addHeader("Content-Range", "bytes */$fileLen")
                corsHeaders.forEach { (k, v) -> addHeader(k, v) }
            }
        }
        val fis = file.inputStream()
        if (start > 0L) fis.skip(start)
        val contentLength = end - start + 1L
        val status = if (isRange) NanoHTTPD.Response.Status.PARTIAL_CONTENT else NanoHTTPD.Response.Status.OK
        val resp = NanoHTTPD.newFixedLengthResponse(status, "video/mp2t", fis, contentLength)
        resp.addHeader("Accept-Ranges", "bytes")
        if (isRange) resp.addHeader("Content-Range", "bytes $start-$end/$fileLen")
        corsHeaders.forEach { (k, v) -> resp.addHeader(k, v) }
        return resp
    }

    fun close() {
        if (!closed.compareAndSet(false, true)) return
        activeCalls.forEach { try { it.cancel() } catch (_: Exception) {} }
        activeCalls.clear()
        synchronized(lock) { lock.notifyAll() }
        Thread {
            try { sessionDir.deleteRecursively() } catch (_: Exception) {}
        }.start()
    }

    private fun runPrefetch() {
        while (!closed.get()) {
            var nextIdx = -1
            synchronized(lock) {
                val list = segments
                val limit = limitBytes
                var shouldWaitMs = 0L
                if (list.isEmpty() || limit < 0L) {
                    shouldWaitMs = 500L
                } else if (sessionDir.usableSpace in 1L until MIN_FREE_DISK_BYTES) {
                    shouldWaitMs = 2000L
                } else {
                    val startScan = lastServedIndex.coerceIn(0, list.size - 1)
                    var candidate = -1
                    var aheadCached = 0L
                    for (i in startScan until list.size) {
                        if (list[i].cachedBytes > 0L) {
                            aheadCached += list[i].cachedBytes
                        } else if (candidate < 0) {
                            candidate = i
                            if (limit == 0L || aheadCached < limit) break
                        }
                    }
                    if (candidate < 0 && limit == 0L) {
                        candidate = list.indexOfFirst { it.cachedBytes == 0L }
                    }
                    if (candidate < 0 || (limit > 0L && aheadCached >= limit)) {
                        shouldWaitMs = 600L
                    } else {
                        nextIdx = candidate
                    }
                }
                if (shouldWaitMs > 0L) {
                    try { lock.wait(shouldWaitMs) } catch (_: InterruptedException) { return }
                }
            }
            if (nextIdx < 0) continue

            val seg = segments.getOrNull(nextIdx) ?: continue
            val finalFile = File(sessionDir, seg.fileName)
            val tmpFile = File(sessionDir, "${seg.fileName}.tmp")
            val reqBuilder = Request.Builder().url(seg.url)
            headers.forEach { (k, v) -> reqBuilder.header(k, v) }
            if (!headers.keys.any { it.equals("user-agent", ignoreCase = true) }) {
                reqBuilder.header("User-Agent", DEFAULT_USER_AGENT)
            }
            val call = httpClient.newCall(reqBuilder.build())
            activeCalls.add(call)
            try {
                call.execute().use { resp ->
                    if (!resp.isSuccessful) {
                        seg.cachedBytes = -1L
                        return@use
                    }
                    val stream = resp.body?.byteStream() ?: run {
                        seg.cachedBytes = -1L
                        return@use
                    }
                    val normalized = HlsSegmentPrefix.open(stream)
                    tmpFile.outputStream().use { out ->
                        normalized.stream.copyTo(out, 64 * 1024)
                    }
                    if (!closed.get() && tmpFile.length() > 0L && tmpFile.renameTo(finalFile)) {
                        synchronized(lock) {
                            seg.cachedBytes = finalFile.length()
                            lock.notifyAll()
                        }
                    } else {
                        tmpFile.delete()
                        seg.cachedBytes = -1L
                    }
                }
            } catch (_: Exception) {
                tmpFile.delete()
                if (!closed.get()) {
                    try { Thread.sleep(400L) } catch (_: InterruptedException) { return }
                }
            } finally {
                activeCalls.remove(call)
            }
        }
    }
}

