import { File } from "expo-file-system";
import { ResultCode, startActivityAsync } from "expo-intent-launcher";
import { toast } from "sonner-native";
import { buildGpx, getGpxFileName } from "@/lib/gpx";
import type { RouteResponse } from "@/lib/types/api";

const CREATE_DOCUMENT_ACTION = "android.intent.action.CREATE_DOCUMENT";
const OPENABLE_CATEGORY = "android.intent.category.OPENABLE";
const FILE_NAME_EXTRA = "android.intent.extra.TITLE";
const GPX_MIME_TYPE = "application/gpx+xml";

let isSaving = false;

export async function saveGpx(route: RouteResponse) {
  if (isSaving) return;
  isSaving = true;

  try {
    const uri = await createDocument(getGpxFileName(new Date()));
    if (!uri) return;

    writeDocument(uri, buildGpx(route));
    toast.success("GPX file saved");
  } catch {
    toast.error("Couldn't save the GPX file");
  } finally {
    isSaving = false;
  }
}

async function createDocument(fileName: string) {
  const { resultCode, data } = await startActivityAsync(
    CREATE_DOCUMENT_ACTION,
    {
      category: OPENABLE_CATEGORY,
      type: GPX_MIME_TYPE,
      extra: { [FILE_NAME_EXTRA]: fileName },
    },
  );
  return resultCode === ResultCode.Success ? data : null;
}

function writeDocument(uri: string, text: string) {
  const file = new File(uri);
  try {
    file.write(text);
  } catch (error) {
    deleteQuietly(file);
    throw error;
  }
}

function deleteQuietly(file: File) {
  try {
    file.delete();
  } catch {}
}
