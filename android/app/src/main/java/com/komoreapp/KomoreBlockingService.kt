package com.komoreapp

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

class KomoreBlockingService : AccessibilityService() {
  companion object { const val PREFS = "komore_native_blocking"; private const val COOLDOWN_MS = 1800L }
  private var lastLaunchAt = 0L
  private var lastTarget = ""

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null || event.packageName == null) return
    val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
    if (!prefs.getBoolean("enabled", false)) return
    val expiresAt = prefs.getLong("expiresAt", 0L)
    if (expiresAt > 0L && System.currentTimeMillis() >= expiresAt) {
      prefs.edit().putBoolean("enabled", false).putLong("expiresAt", 0L).apply()
      return
    }
    val packageName = event.packageName.toString()
    if (packageName == applicationContext.packageName || packageName.startsWith("com.android.systemui")) return

    val blockedApps = prefs.getStringSet("packages", emptySet()) ?: emptySet()
    val blockedDomains = prefs.getStringSet("domains", emptySet()) ?: emptySet()
    val appMatch = packageName in blockedApps
    val domainMatch = if (event.eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED || event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
      findBlockedDomain(rootInActiveWindow, blockedDomains)
    } else null
    if (!appMatch && domainMatch == null) return
    val target = domainMatch ?: packageName
    val now = System.currentTimeMillis()
    if (target == lastTarget && now - lastLaunchAt < COOLDOWN_MS) return
    lastTarget = target; lastLaunchAt = now
    try {
      performGlobalAction(GLOBAL_ACTION_HOME)
      startActivity(Intent(this, KomoreBlockedActivity::class.java)
        .putExtra(KomoreBlockedActivity.EXTRA_TARGET, target)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NO_ANIMATION))
    } catch (_: Exception) { /* Respect system restrictions; next accessibility event can retry. */ }
  }

  private fun findBlockedDomain(node: AccessibilityNodeInfo?, domains: Set<String>): String? {
    if (node == null || domains.isEmpty()) return null
    val viewId = node.viewIdResourceName?.lowercase().orEmpty()
    val isAddressField = viewId.contains("url_bar") || viewId.contains("omnibox") || viewId.contains("address_bar") || viewId.contains("location_bar")
    if (isAddressField) {
      val value = node.text?.toString()?.lowercase()?.trim()?.removePrefix("https://")?.removePrefix("http://")?.removePrefix("www.")?.substringBefore('/')?.substringBefore(':')
      if (value != null) domains.firstOrNull { value == it || value.endsWith(".$it") }?.let { return it }
    }
    for (index in 0 until node.childCount) findBlockedDomain(node.getChild(index), domains)?.let { return it }
    return null
  }

  override fun onInterrupt() = Unit
}
