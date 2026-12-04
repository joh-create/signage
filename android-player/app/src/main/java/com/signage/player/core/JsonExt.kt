package com.signage.player.core

import org.json.JSONArray
import org.json.JSONObject

/** Null-safe JSON helpers (org.json returns 0 / "null" for JSON null otherwise). */
fun JSONObject.longOrNull(key: String): Long? = if (isNull(key)) null else optLong(key)

fun JSONObject.intOrNull(key: String): Int? = if (isNull(key)) null else optInt(key)

fun JSONObject.stringOrNull(key: String): String? =
    if (isNull(key)) null else optString(key).takeIf { it.isNotEmpty() }

inline fun <T> JSONArray?.mapObjects(transform: (JSONObject) -> T): List<T> {
    if (this == null) return emptyList()
    val out = ArrayList<T>(length())
    for (i in 0 until length()) {
        val o = optJSONObject(i) ?: continue
        out.add(transform(o))
    }
    return out
}
