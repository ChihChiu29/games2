package com.stepparty.app.steps

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.stepparty.app.data.DailyStepEntry
import com.stepparty.app.data.UserPreferences
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime

enum class StepSourceStatus {
    HEALTH_CONNECT_READY,
    HEALTH_CONNECT_NEEDS_PERMISSION,
    HARDWARE_SENSOR_FALLBACK,
    UNAVAILABLE,
}

class StepManager(
    private val context: Context,
    private val prefs: UserPreferences,
) {
    companion object {
        val TW_ZONE: ZoneId = ZoneId.of("Asia/Taipei")
        val HEALTH_PERMISSIONS: Set<String> = setOf(
            HealthPermission.getReadPermission(StepsRecord::class),
        )
    }

    private var sensorListener: SensorEventListener? = null

    fun todayTwDate(): LocalDate = ZonedDateTime.now(TW_ZONE).toLocalDate()

    fun isHealthConnectAvailable(): Boolean {
        val status = HealthConnectClient.getSdkStatus(context)
        return status == HealthConnectClient.SDK_AVAILABLE
    }

    /** Returns true if this device's Health Connect SDK supports background step reads (Android 14/15+). */
    fun isBackgroundReadSupported(): Boolean {
        if (!isHealthConnectAvailable()) return false
        return runCatching {
            HealthConnectClient.getOrCreate(context).features.getFeatureStatus(
                HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND,
            ) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
        }.getOrDefault(false)
    }

    /** Permissions to request from the user: required Steps read + optional background read when supported. */
    fun requestableHealthPermissions(): Set<String> {
        return if (isBackgroundReadSupported()) {
            HEALTH_PERMISSIONS + HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND
        } else {
            HEALTH_PERMISSIONS
        }
    }

    suspend fun getStatus(): StepSourceStatus {
        if (isHealthConnectAvailable()) {
            val client = HealthConnectClient.getOrCreate(context)
            val granted = runCatching { client.permissionController.getGrantedPermissions() }
                .getOrDefault(emptySet())
            if (granted.containsAll(HEALTH_PERMISSIONS)) {
                return StepSourceStatus.HEALTH_CONNECT_READY
            }
            return StepSourceStatus.HEALTH_CONNECT_NEEDS_PERMISSION
        }
        val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        val hasStepSensor = sm?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null
        return if (hasStepSensor) StepSourceStatus.HARDWARE_SENSOR_FALLBACK else StepSourceStatus.UNAVAILABLE
    }

    /**
     * Reads daily steps for the last [daysBack] Taiwan (Asia/Taipei) calendar days.
     * Uses Health Connect when authorized; falls back to the hardware step counter for today.
     */
    suspend fun readRecentDailySteps(daysBack: Int = 14): List<DailyStepEntry> {
        val today = todayTwDate()
        if (isHealthConnectAvailable()) {
            val client = HealthConnectClient.getOrCreate(context)
            val granted = runCatching { client.permissionController.getGrantedPermissions() }
                .getOrDefault(emptySet())
            if (granted.containsAll(HEALTH_PERMISSIONS)) {
                val results = mutableListOf<DailyStepEntry>()
                val nowInstant = java.time.Instant.now()
                for (offset in (daysBack - 1) downTo 0) {
                    val d = today.minusDays(offset.toLong())
                    val startInstant = d.atStartOfDay(TW_ZONE).toInstant()
                    val dayEnd = d.plusDays(1).atStartOfDay(TW_ZONE).toInstant()
                    val endInstant = if (dayEnd.isAfter(nowInstant)) {
                        if (nowInstant.isAfter(startInstant)) nowInstant else startInstant.plusMillis(1)
                    } else {
                        dayEnd
                    }
                    val total: Int? = runCatching {
                        val agg = client.aggregate(
                            AggregateRequest(
                                metrics = setOf(StepsRecord.COUNT_TOTAL),
                                timeRangeFilter = TimeRangeFilter.between(startInstant, endInstant),
                            )
                        )
                        (agg[StepsRecord.COUNT_TOTAL] ?: 0L).toInt()
                    }.getOrNull()
                    if (total != null && (total > 0 || offset == 0)) {
                        results.add(DailyStepEntry(date = d.toString(), steps = total))
                    }
                }
                return results
            }
        }

        // Hardware sensor fallback (today only, and only if we actually recorded a reading today)
        val todaySteps = prefs.getHardwareSensorTodayOrNull(today.toString())
        return if (todaySteps != null && todaySteps > 0) {
            listOf(DailyStepEntry(date = today.toString(), steps = todaySteps))
        } else {
            emptyList()
        }
    }

    fun startHardwareSensorListener(scope: CoroutineScope, onStepsUpdated: (Int) -> Unit) {
        val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager ?: return
        val sensor = sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) ?: return
        stopHardwareSensorListener()
        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                val totalSinceBoot = event.values.firstOrNull() ?: return
                val todayStr = todayTwDate().toString()
                scope.launch(Dispatchers.IO) {
                    val updated = prefs.recordHardwareSensorReading(totalSinceBoot, todayStr)
                    onStepsUpdated(updated)
                }
            }

            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
        }
        sm.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
        sensorListener = listener
    }

    fun stopHardwareSensorListener() {
        val listener = sensorListener ?: return
        val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        sm?.unregisterListener(listener)
        sensorListener = null
    }
}
