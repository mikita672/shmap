import { Directory, File, Paths } from "expo-file-system";
import { Platform, Share } from "react-native";
import { toast } from "sonner-native";
import { buildGpx, getGpxFileName } from "@/lib/gpx";
import type { RouteResponse } from "@/lib/types/api";
import MapApps from "@/modules/map-apps/src/MapAppsModule";

const GPX_MIME_TYPE = "application/gpx+xml";
const SHARED_FOLDER = "gpx";

let isSaveScreenOpen = false;

export async function saveGpx(route: RouteResponse) {
  try {
    const name = getGpxFileName(new Date());
    const text = buildGpx(route);

    if (Platform.OS === "ios") {
      await shareFile(name, text);
    } else if (await saveDocument(name, text)) {
      toast.success("GPX file saved");
    }
  } catch {
    toast.error("Couldn't save the GPX file");
  }
}

export function deleteSharedGpx() {
  try {
    const folder = new Directory(Paths.cache, SHARED_FOLDER);
    if (folder.exists) folder.delete();
  } catch {}
}

async function shareFile(name: string, text: string) {
  deleteSharedGpx();
  const file = new File(Paths.cache, SHARED_FOLDER, name);
  file.create({ intermediates: true, overwrite: true });
  await file.write(text);
  await Share.share({ url: file.uri });
}

async function saveDocument(name: string, text: string) {
  if (isSaveScreenOpen) return false;
  isSaveScreenOpen = true;

  try {
    const uri = await createDocument(name);
    if (!uri) return false;
    await writeDocument(uri, text);
    return true;
  } finally {
    isSaveScreenOpen = false;
  }
}

async function createDocument(name: string) {
  if (!MapApps) throw new Error("This build can't open the save screen");
  return MapApps.createDocument(name, GPX_MIME_TYPE);
}

async function writeDocument(uri: string, text: string) {
  const file = new File(uri);
  try {
    await file.write(text);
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
