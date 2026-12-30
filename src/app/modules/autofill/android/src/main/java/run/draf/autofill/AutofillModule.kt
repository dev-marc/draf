package run.draf.autofill

import android.os.Build
import android.view.autofill.AutofillManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** React Native marks fields for Autofill, but cannot say what happened to the form. Draf has one activity, so Android cannot tell either. */
class AutofillModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DrafAutofill")

    // Not asynchronous: the fields may be gone right after it.
    Function("commit") {
      manage { it.commit() }
    }

    Function("cancel") {
      manage { it.cancel() }
    }
  }

  private fun manage(action: (AutofillManager) -> Unit) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    // Only the manager of the activity knows the fields.
    appContext.currentActivity?.getSystemService(AutofillManager::class.java)?.let(action)
  }
}
