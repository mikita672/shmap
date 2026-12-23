import { NativeModule, requireOptionalNativeModule } from "expo";

declare class MapAppsModule extends NativeModule {
  canOpen(url: string, packageName: string): boolean;
  open(url: string, packageName: string): Promise<void>;
  createDocument(name: string, mimeType: string): Promise<string | null>;
}

export default requireOptionalNativeModule<MapAppsModule>("MapApps");
