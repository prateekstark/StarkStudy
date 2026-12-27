package expo.modules.nononsense

import android.app.NotificationManager
import android.app.NotificationManager.Policy
import android.content.Context
import android.os.Build

/**
 * Turns Do Not Disturb on with nothing allowed through, and puts the user's own setup back.
 *
 * What to restore is kept in preferences, not memory, so a crash while quiet is repaired the
 * next time the app opens.
 */
internal class Quiet(context: Context) {
  private val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private val saved = context.getSharedPreferences("no-nonsense", Context.MODE_PRIVATE)

  val allowed: Boolean
    get() = manager.isNotificationPolicyAccessGranted

  fun start() {
    if (!allowed) return
    // Already active means an earlier run never stopped: keep the settings it saved.
    if (!saved.getBoolean(ACTIVE, false)) {
      val policy = manager.notificationPolicy
      saved.edit()
        .putInt(FILTER, manager.currentInterruptionFilter)
        .putInt(CATEGORIES, policy.priorityCategories)
        .putInt(CALLS, policy.priorityCallSenders)
        .putInt(MESSAGES, policy.priorityMessageSenders)
        .putInt(EFFECTS, policy.suppressedVisualEffects)
        .putBoolean(ACTIVE, true)
        .commit()
    }
    // Priority mode with nothing allowed, not "total silence": only priority mode is sure to
    // apply the visual effects below, which hide banners, call screens and the list itself.
    manager.notificationPolicy = Policy(allowedCategories(), Policy.PRIORITY_SENDERS_STARRED, Policy.PRIORITY_SENDERS_STARRED, hiddenEffects())
    manager.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
  }

  fun stop() {
    if (!saved.getBoolean(ACTIVE, false)) return
    if (allowed) {
      if (Build.VERSION.SDK_INT >= 35) {
        // Android 15 gives each app its own rule, so the user's settings were never changed.
        // "All" only switches our rule off; any other value would leave it on.
        manager.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
      } else {
        manager.notificationPolicy = Policy(
          saved.getInt(CATEGORIES, 0),
          saved.getInt(CALLS, 0),
          saved.getInt(MESSAGES, 0),
          saved.getInt(EFFECTS, 0),
        )
        val filter = saved.getInt(FILTER, NotificationManager.INTERRUPTION_FILTER_ALL)
        manager.setInterruptionFilter(
          if (filter == NotificationManager.INTERRUPTION_FILTER_UNKNOWN) NotificationManager.INTERRUPTION_FILTER_ALL else filter,
        )
      }
    }
    saved.edit().clear().commit()
  }

  /** Only the user's own music or video; no calls, messages, reminders, alarms or system sounds. */
  private fun allowedCategories(): Int =
    if (Build.VERSION.SDK_INT >= 28) Policy.PRIORITY_CATEGORY_MEDIA else 0

  @Suppress("DEPRECATION")
  private fun hiddenEffects(): Int {
    val old = Policy.SUPPRESSED_EFFECT_SCREEN_OFF or Policy.SUPPRESSED_EFFECT_SCREEN_ON
    if (Build.VERSION.SDK_INT < 28) return old
    return old or
      Policy.SUPPRESSED_EFFECT_FULL_SCREEN_INTENT or
      Policy.SUPPRESSED_EFFECT_LIGHTS or
      Policy.SUPPRESSED_EFFECT_PEEK or
      Policy.SUPPRESSED_EFFECT_STATUS_BAR or
      Policy.SUPPRESSED_EFFECT_BADGE or
      Policy.SUPPRESSED_EFFECT_AMBIENT or
      Policy.SUPPRESSED_EFFECT_NOTIFICATION_LIST
  }

  private companion object {
    const val ACTIVE = "active"
    const val FILTER = "filter"
    const val CATEGORIES = "categories"
    const val CALLS = "calls"
    const val MESSAGES = "messages"
    const val EFFECTS = "effects"
  }
}
