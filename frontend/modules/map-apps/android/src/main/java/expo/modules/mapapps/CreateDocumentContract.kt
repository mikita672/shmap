package expo.modules.mapapps

import android.app.Activity
import android.content.Context
import android.content.Intent
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import java.io.Serializable

internal data class NewDocument(val name: String, val mimeType: String) : Serializable

internal class CreateDocumentContract : AppContextActivityResultContract<NewDocument, String?> {
  override fun createIntent(context: Context, input: NewDocument) =
    Intent(Intent.ACTION_CREATE_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE)
      .setType(input.mimeType)
      .putExtra(Intent.EXTRA_TITLE, input.name)

  override fun parseResult(input: NewDocument, resultCode: Int, intent: Intent?) =
    if (resultCode == Activity.RESULT_OK) intent?.data?.toString() else null
}
