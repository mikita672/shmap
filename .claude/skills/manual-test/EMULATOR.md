# App pass on the emulator

App id `com.mdzvtt.shmap`, deep-link scheme `shmap://`. With more than one device, add `-s <serial>` to every `adb` call. The image is a production build, so `adb root` is unavailable.

## Driving the UI

- Find elements with `adb shell uiautomator dump /sdcard/ui.xml` + `adb pull`, then tap the center of the node's `bounds`. Keep regexes non-greedy: a greedy `.*` matches across attributes and taps the wrong node.
- Screenshot: `adb exec-out screencap -p > <scratchpad>/manual-test/<name>.png`, then Read the file. The image you see may be scaled down, so convert its coordinates to device pixels (`adb shell wm size`) before tapping.
- Type ASCII with `adb shell input text` (`%s` for a space). Long-press: `adb shell input swipe x y x y 900`. Back: `adb shell input keyevent 4`.
- Deep link: `adb shell am start -a android.intent.action.VIEW -d "shmap://<path>" com.mdzvtt.shmap`.
- JS warnings: `adb logcat -d -s ReactNativeJS:V`.
- Take dumps on demand. Polling `uiautomator dump` in a loop paused TanStack Query retries.

## Toasts and banners

- Sonner toasts don't appear in uiautomator dumps and last about 4 s. Catch them with screenshots, comparing md5s to spot the change. While a toast is up it covers the tab bar and bottom buttons and swallows taps.
- Dismiss the yellow LogBox "Open debugger to view warnings" banner first (its X is near the bottom right). It sits where toasts appear.

## Test data

- Seed with a bash script in the scratchpad: curl registers and connects throwaway users (`POST /api/v1/auth/register` returns a token), and psql inserts what no endpoint creates. Write the matching cleanup script next to it.
- To show another user acting live, call the API with a throwaway user's token. A psql change pushes no SSE event, so relaunch the app (`adb shell am force-stop com.mdzvtt.shmap`, then start it) to see one.
- Signed-out screens when the device user's password is unknown: save their `_user.password` hash, set a temporary one (`mkpasswd -m bcrypt -R 10 <pw>`), log in, then restore the saved hash and compare.
- Password-reset screens: the user restarts the backend with `RESEND_API_KEY=re_invalid` (the email fails quietly, the token row is still created), then set `password_reset_token.otp` to a known bcrypt hash. `expiry_date` is in Europe/Warsaw local time.

## Error and slow paths

- Backend errors: `kill -STOP <pid>` (`pgrep -f com.mdzvtt.shmap.ShmapApplication`), do the action, screenshot once per second, then `kill -CONT <pid>`. A request times out after 15 s × 3 tries ≈ 44 s. Airplane mode is useless here: it also cuts Metro and the map tiles.
- Slow network: route the emulator through a host proxy with `adb shell settings put global http_proxy 10.0.2.2:<port>` and force-stop the app. The proxy must forward Metro (8081, including its WebSocket) too. Undo with `settings put global http_proxy :0`; deleting the setting leaves the proxy on.
- Kill processes by pid. `pkill -f <pattern>` also matches the shell running it.
