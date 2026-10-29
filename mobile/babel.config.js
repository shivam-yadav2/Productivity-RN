module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      [
        'babel-preset-expo',
        {
          jsxImportSource: 'nativewind',
          // Run a package's code the first time something from it is used, instead of all
          // of them at launch. Applies to node_modules only — the app's own modules (and
          // side-effect-only imports such as global.css) still load eagerly, and Expo keeps
          // its own list of packages that must never be deferred.
          lazyImports: true,
        },
      ],
      'nativewind/babel',
    ],
    plugins: [
      // One import per lucide icon instead of the whole ~1,900-icon package — see the file.
      './babel/lucidePerIconImports',
      // `react-native-worklets/plugin` powers Reanimated 4 worklets and MUST be listed last.
      'react-native-worklets/plugin',
    ],
  };
};
