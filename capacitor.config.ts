const config = {
  appId: 'com.anantmediacreative.jarvis',
  appName: 'J.A.R.V.I.S.',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1800,
      launchAutoHide: true,
      backgroundColor: '#030816',
      androidSplashResourceName: 'splash',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#030816',
    },
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#030816',
  },
};

export default config;
