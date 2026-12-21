import { View } from "react-native";
import { Path, Svg } from "@/lib/svg";

const VIEW_BOX = "64 0 384 512";
const WIDTH = 27;
const HEIGHT = 36;
const OUTLINE_WIDTH = 56;
const SHAPE =
  "M256 32C167.67 32 96 96.51 96 176c0 128 160 304 160 304s160-176 160-304c0-79.49-71.67-144-160-144z";
const HOLE = "M256 256a64 64 0 1 1 64-64 64 64 0 0 1-64 64z";

export function SelectedPlacePin() {
  return (
    <View testID="selected-place-pin">
      <Svg
        width={WIDTH}
        height={HEIGHT}
        viewBox={VIEW_BOX}
        className="absolute text-map-pin-foreground"
      >
        <Path
          d={SHAPE}
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={OUTLINE_WIDTH}
          strokeLinejoin="round"
        />
      </Svg>
      <Svg
        width={WIDTH}
        height={HEIGHT}
        viewBox={VIEW_BOX}
        className="text-map-selected-pin"
      >
        <Path d={`${SHAPE}${HOLE}`} fill="currentColor" fillRule="evenodd" />
      </Svg>
    </View>
  );
}
