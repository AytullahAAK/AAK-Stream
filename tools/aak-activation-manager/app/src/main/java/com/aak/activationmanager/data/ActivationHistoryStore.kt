package com.aak.activationmanager.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

data class ActivationRecord(
    val id: String,
    val createdAtMs: Long,
    val note: String,
    val requestCode: String,
    val activationCode: String,
    val deviceHashHex: String,
    val fingerprintShort: String,
    val issuedDays: Int
)

/**
 * Local-only activation issuance ledger stored privately in `filesDir`.
 * Excluded from Android cloud/device backups (`allowBackup="false"`).
 */
class ActivationHistoryStore(appContext: Context) {

    private val historyFile = File(appContext.filesDir, "activation_history.json")

    fun loadAll(): List<ActivationRecord> {
        if (!historyFile.exists()) return emptyList()
        return try {
            val raw = historyFile.readText(Charsets.UTF_8)
            if (raw.isBlank()) return emptyList()
            val array = JSONArray(raw)
            buildList(array.length()) {
                for (i in 0 until array.length()) {
                    val obj = array.getJSONObject(i)
                    add(
                        ActivationRecord(
                            id = obj.optString("id", UUID.randomUUID().toString()),
                            createdAtMs = obj.optLong("createdAtMs", 0L),
                            note = obj.optString("note", ""),
                            requestCode = obj.optString("requestCode", ""),
                            activationCode = obj.optString("activationCode", ""),
                            deviceHashHex = obj.optString("deviceHashHex", ""),
                            fingerprintShort = obj.optString("fingerprintShort", ""),
                            issuedDays = obj.optInt("issuedDays", 0)
                        )
                    )
                }
            }.sortedByDescending { it.createdAtMs }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun append(
        note: String,
        requestCode: String,
        activationCode: String,
        deviceHashHex: String,
        fingerprintShort: String,
        issuedDays: Int
    ): List<ActivationRecord> {
        val current = loadAll().toMutableList()
        val entry = ActivationRecord(
            id = UUID.randomUUID().toString(),
            createdAtMs = System.currentTimeMillis(),
            note = note.trim(),
            requestCode = requestCode,
            activationCode = activationCode,
            deviceHashHex = deviceHashHex,
            fingerprintShort = fingerprintShort,
            issuedDays = issuedDays
        )
        current.add(0, entry)
        val capped = current.take(MAX_HISTORY_RECORDS)
        saveAll(capped)
        return capped
    }

    fun clearAll(): List<ActivationRecord> {
        if (historyFile.exists()) {
            historyFile.delete()
        }
        return emptyList()
    }

    private fun saveAll(records: List<ActivationRecord>) {
        val array = JSONArray()
        for (item in records) {
            array.put(
                JSONObject().apply {
                    put("id", item.id)
                    put("createdAtMs", item.createdAtMs)
                    put("note", item.note)
                    put("requestCode", item.requestCode)
                    put("activationCode", item.activationCode)
                    put("deviceHashHex", item.deviceHashHex)
                    put("fingerprintShort", item.fingerprintShort)
                    put("issuedDays", item.issuedDays)
                }
            )
        }
        val tmp = File(historyFile.parentFile, "${historyFile.name}.tmp")
        tmp.writeText(array.toString(), Charsets.UTF_8)
        if (historyFile.exists()) historyFile.delete()
        if (!tmp.renameTo(historyFile)) {
            tmp.copyTo(historyFile, overwrite = true)
            tmp.delete()
        }
    }

    companion object {
        private const val MAX_HISTORY_RECORDS = 250
    }
}
