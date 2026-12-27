require("dotenv/config");

module.exports = ({ config }) => {
  const isE2e = process.env.EXPO_PUBLIC_E2E === "1";

  return {
    ...config,
    plugins: [
      ...(config.plugins || []),

      [
        "@react-native-google-signin/google-signin",
        {
          iosUrlScheme: process.env.EXPO_PUBLIC_IOS_URL_SCHEME,
        },
      ],
      ["@maplibre/maplibre-react-native"],
      ...(isE2e
        ? [
            [
              "expo-build-properties",
              { android: { usesCleartextTraffic: true } },
            ],
          ]
        : []),
    ],
  };
};
