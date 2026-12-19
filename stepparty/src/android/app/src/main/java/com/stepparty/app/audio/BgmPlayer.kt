package com.stepparty.app.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import com.stepparty.app.R

/**
 * Lightweight looping MIDI background music player backed by Android's built-in
 * MediaPlayer synthesizer (`res/raw/bgm_walk.mid`).
 *
 * All MediaPlayer calls are wrapped in runCatching so audio/codec quirks on any
 * OEM device can never crash the app.
 */
class BgmPlayer(private val appContext: Context) {
    private var player: MediaPlayer? = null
    // Starts false until UserPreferences emits the persisted bgmEnabled flag (prevents muted-user cold-launch audio blip)
    private var enabled: Boolean = false
    private var inForeground: Boolean = false

    fun setEnabled(isEnabled: Boolean) {
        enabled = isEnabled
        syncPlayback()
    }

    fun onForeground() {
        inForeground = true
        syncPlayback()
    }

    fun onBackground() {
        inForeground = false
        pauseInternal()
    }

    fun release() {
        runCatching {
            player?.stop()
        }
        runCatching {
            player?.release()
        }
        player = null
    }

    private fun syncPlayback() {
        if (enabled && inForeground) {
            startInternal()
        } else {
            pauseInternal()
        }
    }

    private fun startInternal() {
        runCatching {
            val existing = player
            if (existing != null) {
                if (!existing.isPlaying) existing.start()
                return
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

    private fun pauseInternal() {
        runCatching {
            val mp = player ?: return
            if (mp.isPlaying) mp.pause()
        }
    }
}
