package expo.modules.mapapps

import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MapAppsModule : Module() {
  private lateinit var documentCreator: AppContextActivityResultLauncher<NewDocument, String?>

  override fun definition() = ModuleDefinition {
    Name("MapApps")

    RegisterActivityContracts {
      documentCreator = registerForActivityResult(CreateDocumentContract())
    }

    Function("canOpen") { url: String, packageName: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      createIntent(url, packageName).resolveActivity(context.packageManager) != null
    }

    AsyncFunction("open") { url: String, packageName: String ->
      appContext.throwingActivity.startActivity(createIntent(url, packageName))
    }

    AsyncFunction("createDocument") Coroutine { name: String, mimeType: String ->
      documentCreator.launch(NewDocument(name, mimeType))
    }
  }

  private fun createIntent(url: String, packageName: String) =
    Intent(Intent.ACTION_VIEW, Uri.parse(url))
      .addCategory(Intent.CATEGORY_BROWSABLE)
      .setPackage(packageName)
}
