package com.komoreapp

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

class KomoreBlockedActivity : Activity() {
  companion object { const val EXTRA_TARGET = "blocked_target" }
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.statusBarColor = Color.rgb(245, 247, 251)
    window.navigationBarColor = Color.rgb(245, 247, 251)
    window.decorView.systemUiVisibility = android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
    val target = intent.getStringExtra(EXTRA_TARGET) ?: "this distraction"
    val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setPadding(32, 32, 32, 32); setBackgroundColor(Color.rgb(245, 247, 251)) }
    layout.addView(TextView(this).apply { text = "FOCUS SESSION ACTIVE"; textSize = 13f; setTextColor(Color.rgb(88, 129, 87)); gravity = Gravity.CENTER })
    layout.addView(TextView(this).apply { text = "${target} is blocked"; textSize = 26f; setTextColor(Color.rgb(23, 32, 51)); gravity = Gravity.CENTER; setPadding(0, 18, 0, 12) })
    layout.addView(TextView(this).apply { text = "Return to your task. Your focus session is still running."; textSize = 16f; setTextColor(Color.rgb(100, 116, 139)); gravity = Gravity.CENTER })
    layout.addView(Button(this).apply { text = "Back to Komore"; setOnClickListener { startActivity(packageManager.getLaunchIntentForPackage(packageName)?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); finish() } }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = 24 })
    setContentView(layout)
  }
  @Deprecated("Accessibility block screen should not be dismissed by back navigation")
  override fun onBackPressed() = Unit
}
