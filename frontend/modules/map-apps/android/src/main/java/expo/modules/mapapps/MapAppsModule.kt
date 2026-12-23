package expo.modules.mapapps

import android.app.Activity
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val CREATE_DOCUMENT_REQUEST = 4710

class MapAppsModule : Module() {
  private var pendingDocument: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("MapApps")

    Function("canOpen") { url: String, packageName: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      createIntent(url, packageName).resolveActivity(context.packageManager) != null
    }

    AsyncFunction("open") { url: String, packageName: String ->
      appContext.throwingActivity.startActivity(createIntent(url, packageName))
    }

    AsyncFunction("createDocument") { name: String, mimeType: String, promise: Promise ->
      appContext.throwingActivity.startActivityForResult(
        createDocumentIntent(name, mimeType),
        CREATE_DOCUMENT_REQUEST
      )
      pendingDocument = promise
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, result ->
      if (result.requestCode == CREATE_DOCUMENT_REQUEST) {
        val uri = result.data?.data?.takeIf { result.resultCode == Activity.RESULT_OK }
        pendingDocument?.resolve(uri?.toString())
        pendingDocument = null
      }
    }
  }

  private fun createIntent(url: String, packageName: String) =
    Intent(Intent.ACTION_VIEW, Uri.parse(url))
      .addCategory(Intent.CATEGORY_BROWSABLE)
      .setPackage(packageName)

  private fun createDocumentIntent(name: String, mimeType: String) =
    Intent(Intent.ACTION_CREATE_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE)
      .setType(mimeType)
      .putExtra(Intent.EXTRA_TITLE, name)
}
