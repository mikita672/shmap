import { File } from "expo-file-system";
import { toast } from "sonner-native";
import { buildGpx, getGpxFileName } from "@/lib/gpx";
import type { RouteResponse } from "@/lib/types/api";
import MapApps from "@/modules/map-apps/src/MapAppsModule";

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
  if (!MapApps) throw new Error("This build can't open the save screen");
  return MapApps.createDocument(fileName, GPX_MIME_TYPE);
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
