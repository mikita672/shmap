const LIBRARY_WARNINGS = [
  "ImageBackground is deprecated",
  "[Reanimated] Dependencies should only be used on the web",
];

if (__DEV__) {
  const warn = console.warn;

  console.warn = (...args) => {
    const [message] = args;
    if (
      typeof message === "string" &&
      LIBRARY_WARNINGS.some((warning) => message.startsWith(warning))
    ) {
      return;
    }
    warn(...args);
  };
}

require("expo-router/entry");
