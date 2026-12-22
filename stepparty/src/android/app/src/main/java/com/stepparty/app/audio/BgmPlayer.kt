package com.stepparty.app.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import com.stepparty.app.R

/**
 * Lightweight looping MIDI background music player backed by Android's built-in
 * MediaPlayer synthesizer (`res/raw/bgm_walk.mid`).
 *
 * Thread-safe and dispatched on the Main looper; cleanly stops & releases MediaPlayer
 * on mute/background and prepares fresh on unmute/foreground so Android 14/15 MIDI
 * pause/resume quirks can never break the music toggle.
 */
class BgmPlayer(private val appContext: Context) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var player: MediaPlayer? = null
    @Volatile
    private var enabled: Boolean = false
    @Volatile
    private var inForeground: Boolean = false

    fun setEnabled(isEnabled: Boolean) {
        enabled = isEnabled
        postSync()
    }

    fun onForeground() {
        inForeground = true
        postSync()
    }

    fun onBackground() {
        inForeground = false
        postSync()
    }

    fun release() {
        enabled = false
        inForeground = false
        postSync()
    }

    private fun postSync() {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            syncPlaybackLocked()
        } else {
            mainHandler.post { syncPlaybackLocked() }
        }
    }

    @Synchronized
    private fun syncPlaybackLocked() {
        if (enabled && inForeground) {
            startInternalLocked()
        } else {
            stopAndReleaseLocked()
        }
    }

    private fun startInternalLocked() {
        runCatching {
            val existing = player
            if (existing != null) {
                if (existing.isPlaying) return
                stopAndReleaseLocked()
            }
            val afd = appContext.resources.openRawResourceFd(R.raw.bgm_walk) ?: return
            var mp: MediaPlayer? = null
            try {
                mp = MediaPlayer()
                mp.setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_GAME)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build(),
                )
                afd.use { descriptor ->
                    mp.setDataSource(descriptor.fileDescriptor, descriptor.startOffset, descriptor.length)
                }
                mp.isLooping = true
                mp.setVolume(0.45f, 0.45f)
                mp.prepare()
                mp.start()
                player = mp
            } catch (t: Throwable) {
                runCatching { afd.close() }
                runCatching { mp?.release() }
                throw t
            }
        }
    }

    private fun stopAndReleaseLocked() {
        val mp = player ?: return
        player = null
        runCatching { mp.setVolume(0f, 0f) }
        runCatching { if (mp.isPlaying) mp.stop() }
        runCatching { mp.reset() }
        runCatching { mp.release() }
    }
}
