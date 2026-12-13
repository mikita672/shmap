// Runs before the test framework and before any app module is loaded.
// lib/config.ts throws at import time without this variable.
process.env.EXPO_PUBLIC_API_URL = "https://api.shmap.test";
