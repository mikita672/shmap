import {
  ViewAnnotation,
  type ViewAnnotationProps,
} from "@maplibre/maplibre-react-native";
import { useColorScheme } from "@/hooks/use-color-scheme";

export function MapPin(props: ViewAnnotationProps) {
  const scheme = useColorScheme();
  return <ViewAnnotation key={scheme} {...props} />;
}
