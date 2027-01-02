export const BRAND_COLORS = {
  LAUREL_GREEN: "hsl(74, 22%, 62%)",
  DARKER_OLIVE: "hsl(93, 15%, 22%)",
  DARK_OLIVE_GREEN: "hsl(93.1, 15.03%, 37.84%)",
  DEEP_OLIVE: "hsl(93, 15%, 18%)",
  RUSSET: "hsl(22.74, 65.52%, 28.43%)",
  DARK_RUSSET: "hsl(22.74, 65.52%, 18%)",
  LEMON_MERINGUE: "hsl(43, 81%, 88%)",
  CORNSILK: "hsl(52, 93%, 93%)",
  CAMEL: "hsl(30, 34%, 58%)",
  LIGHT_CAMEL: "hsl(30, 34%, 75%)",
  ALLOY_ORANGE: "hsl(25.82, 72.69%, 44.51%)",
};

const {
  LAUREL_GREEN,
  DARKER_OLIVE,
  DARK_OLIVE_GREEN,
  DEEP_OLIVE,
  RUSSET,
  DARK_RUSSET,
  LEMON_MERINGUE,
  CORNSILK,
  CAMEL,
  LIGHT_CAMEL,
  ALLOY_ORANGE,
} = BRAND_COLORS;

export const TAB_COLORS = {
  light: {
    default: {
      background: LAUREL_GREEN,
      border: "hsl(74, 22%, 45%)",
      icon: DARKER_OLIVE,
      iconActive: RUSSET,
      bubble: LEMON_MERINGUE,
      label: DARKER_OLIVE,
      labelActive: DARK_RUSSET,
    },
    contrast: {
      background: DARK_OLIVE_GREEN,
      border: DARK_OLIVE_GREEN,
      icon: LEMON_MERINGUE,
      iconActive: RUSSET,
      bubble: LEMON_MERINGUE,
      label: LEMON_MERINGUE,
      labelActive: LEMON_MERINGUE,
    },
  },
  dark: {
    default: {
      background: DEEP_OLIVE,
      border: "hsl(93, 15%, 50%)",
      icon: CORNSILK,
      iconActive: RUSSET,
      bubble: CAMEL,
      label: CORNSILK,
      labelActive: CAMEL,
    },
    contrast: {
      background: RUSSET,
      border: RUSSET,
      icon: LIGHT_CAMEL,
      iconActive: RUSSET,
      bubble: CAMEL,
      label: LIGHT_CAMEL,
      labelActive: LIGHT_CAMEL,
    },
  },
};

export const SWITCH_COLORS = {
  light: {
    trackOn: CAMEL,
    trackOff: LAUREL_GREEN,
    thumbOn: RUSSET,
    thumbOff: CORNSILK,
  },
  dark: {
    trackOn: CAMEL,
    trackOff: DARK_OLIVE_GREEN,
    thumbOn: LEMON_MERINGUE,
    thumbOff: CAMEL,
  },
};

export const ROUTE_COLORS = {
  line: ALLOY_ORANGE,
  casing: CORNSILK,
  stop: LEMON_MERINGUE,
};

export const FRIENDS_ROUTE_COLORS = {
  light: {
    line: DARK_OLIVE_GREEN,
    selected: RUSSET,
    casing: CORNSILK,
  },
  dark: {
    line: LAUREL_GREEN,
    selected: CAMEL,
    casing: CORNSILK,
  },
};
