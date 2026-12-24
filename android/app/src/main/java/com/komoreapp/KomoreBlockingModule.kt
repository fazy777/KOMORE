package com.komoreapp

import android.app.Activity
import android.content.ClipData
import android.content.ComponentName
import android.content.Intent
import android.graphics.Bitmap
import android.provider.MediaStore
import android.provider.Settings
import androidx.core.content.FileProvider
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File

class KomoreBlockingModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private var cameraPromise: Promise? = null
  private var photoFile: File? = null

  init {
    context.addActivityEventListener(object : BaseActivityEventListener() {
      override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != CAMERA_REQUEST_CODE) return
        val promise = cameraPromise ?: return
        cameraPromise = null
        val file = photoFile
        photoFile = null
        if (resultCode == Activity.RESULT_OK && file != null) {
          try {
            if (!file.exists() || file.length() == 0L) {
              val returnedUri = data?.data
              if (returnedUri != null) {
                context.contentResolver.openInputStream(returnedUri)?.use { input ->
                  file.outputStream().use { output -> input.copyTo(output) }
                }
              } else {
                @Suppress("DEPRECATION")
                val thumbnail = data?.extras?.get("data") as? Bitmap
                thumbnail?.let { bitmap -> file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 92, it) } }
              }
            }
            if (file.exists() && file.length() > 0L) promise.resolve("file://${file.absolutePath}")
            else promise.reject("CAMERA_EMPTY_RESULT", "The camera returned without an image. Please try again.")
          } catch (error: Exception) {
            file.delete()
            promise.reject("CAMERA_SAVE_FAILED", error)
          }
        } else {
          file?.delete()
          promise.resolve(null)
        }
      }
    })
  }

  override fun getName() = "KomoreBlocking"

  @ReactMethod
  fun configure(enabled: Boolean, packages: com.facebook.react.bridge.ReadableArray, domains: com.facebook.react.bridge.ReadableArray, expiresAt: Double, promise: Promise) {
    try {
      val packageRules = mutableSetOf<String>()
      val domainRules = mutableSetOf<String>()
      for (index in 0 until packages.size()) packages.getString(index)?.trim()?.takeIf { it.isNotEmpty() }?.let(packageRules::add)
      for (index in 0 until domains.size()) domains.getString(index)?.trim()?.lowercase()?.removePrefix("www.")?.takeIf { it.isNotEmpty() }?.let(domainRules::add)
      context.getSharedPreferences(KomoreBlockingService.PREFS, 0).edit()
        .putBoolean("enabled", enabled)
        .putLong("expiresAt", expiresAt.toLong())
        .putStringSet("packages", packageRules)
        .putStringSet("domains", domainRules)
        .apply()
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("BLOCKING_CONFIG", error)
    }
  }

  @ReactMethod
  fun capturePhoto(promise: Promise) {
    val activity = context.getCurrentActivity()
    if (activity == null) {
      promise.reject("CAMERA_UNAVAILABLE", "Komore needs to be open to launch the camera.")
      return
    }
    if (cameraPromise != null) {
      promise.reject("CAMERA_BUSY", "A camera capture is already in progress.")
      return
    }
    try {
      val directory = File(context.cacheDir, "proof").apply { mkdirs() }
      val output = File(directory, "komore-proof-${System.currentTimeMillis()}.jpg")
      val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", output)
      val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
        putExtra(MediaStore.EXTRA_OUTPUT, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        clipData = ClipData.newUri(context.contentResolver, "Komore proof photo", uri)
      }
      if (intent.resolveActivity(context.packageManager) == null) {
        promise.reject("NO_CAMERA_APP", "No camera app is available on this device.")
        return
      }
      photoFile = output
      cameraPromise = promise
      activity.startActivityForResult(intent, CAMERA_REQUEST_CODE)
    } catch (error: Exception) {
      cameraPromise = null
      photoFile?.delete()
      photoFile = null
      promise.reject("CAMERA_LAUNCH_FAILED", error)
    }
  }

  @ReactMethod
  fun openAccessibilitySettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("ACCESSIBILITY_SETTINGS", error)
    }
  }

  @ReactMethod
  fun isServiceEnabled(promise: Promise) {
    try {
      val expected = ComponentName(context, KomoreBlockingService::class.java)
      val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
        ?.split(':')
        ?.mapNotNull(ComponentName::unflattenFromString)
        ?.any { component -> component == expected } ?: false
      promise.resolve(enabled)
    } catch (error: Exception) {
      promise.reject("ACCESSIBILITY_STATUS", error)
    }
  }

  companion object {
    private const val CAMERA_REQUEST_CODE = 7401
  }
}
