package expo.modules.mapapps

import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MapAppsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MapApps")

    Function("canOpen") { url: String, packageName: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      createIntent(url, packageName).resolveActivity(context.packageManager) != null
    }

    AsyncFunction("open") { url: String, packageName: String ->
      appContext.throwingActivity.startActivity(createIntent(url, packageName))
    }
  }

  private fun createIntent(url: String, packageName: String) =
    Intent(Intent.ACTION_VIEW, Uri.parse(url))
      .addCategory(Intent.CATEGORY_BROWSABLE)
      .setPackage(packageName)
}
