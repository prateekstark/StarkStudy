package expo.modules.nononsense

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.provider.Settings
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Full screen and Do Not Disturb, held only while the app is in front. */
class NoNonsenseModule : Module() {
  private var enabled = false
  private var inFront = true

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val quiet by lazy { Quiet(context.applicationContext) }

  override fun definition() = ModuleDefinition {
    Name("NoNonsense")

    Function("isAllowed") { quiet.allowed }

    AsyncFunction("setEnabled") { value: Boolean ->
      enabled = value
      refresh()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("openAccessSettings") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
      context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    OnActivityEntersForeground {
      inFront = true
      if (enabled) refresh()
    }

    // Runs on pause, so calls ring again as soon as another app is in front.
    OnActivityEntersBackground {
      inFront = false
      quiet.stop()
    }
  }

  private fun refresh() {
    if (enabled && inFront) quiet.start() else quiet.stop()
    appContext.currentActivity?.let { it.runOnUiThread { setFullScreen(it, enabled) } }
  }

  private fun setFullScreen(activity: Activity, on: Boolean) {
    val bars = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
    if (on) {
      bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      bars.hide(WindowInsetsCompat.Type.systemBars())
    } else {
      bars.show(WindowInsetsCompat.Type.systemBars())
    }
  }
}
