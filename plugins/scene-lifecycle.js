// iOS 27 stops any app built with the iOS 27 SDK (Xcode 27) at launch unless it uses Apple's
// scene-based start-up. Expo 57 ships the scene delegate (ExpoAppSceneDelegate) but its project
// template does not switch it on yet, so this does:
//   1. Info.plist names a SceneDelegate for the app's window.
//   2. AppDelegate stops making its own window (the scene delegate makes it and starts React Native)
//      and conforms to ExpoReactNativeFactoryProvider so the scene delegate can find React Native.
//   3. A one-line SceneDelegate subclass is added at the end of AppDelegate.swift.
// Works with older Xcode too: scenes have been supported since iOS 13.
const { withInfoPlist, withAppDelegate } = require("expo/config-plugins");

const MARK = "// scene-lifecycle plugin";

function patchAppDelegate(src) {
  if (src.includes(MARK)) return src;

  const classLine = "class AppDelegate: ExpoAppDelegate {";
  const windowBlock =
    /#if os\(iOS\) \|\| os\(tvOS\)\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\s*factory\.startReactNative\([\s\S]*?\)\s*#endif\n\n?/;

  if (!src.includes(classLine) || !windowBlock.test(src)) {
    throw new Error(
      "scene-lifecycle plugin: AppDelegate.swift no longer looks like the Expo 57 template. " +
        "Check plugins/scene-lifecycle.js against the new template."
    );
  }

  return (
    src
      .replace(classLine, "class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {")
      .replace(windowBlock, "") +
    `\n${MARK}: the window is created per scene (required on iOS 27).\n` +
    "class SceneDelegate: ExpoAppSceneDelegate {}\n"
  );
}

module.exports = function withSceneLifecycle(config) {
  config = withInfoPlist(config, (c) => {
    c.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: "Default Configuration",
            UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).SceneDelegate",
          },
        ],
      },
    };
    return c;
  });

  return withAppDelegate(config, (c) => {
    if (c.modResults.language !== "swift") {
      throw new Error("scene-lifecycle plugin expects a Swift AppDelegate.");
    }
    c.modResults.contents = patchAppDelegate(c.modResults.contents);
    return c;
  });
};
