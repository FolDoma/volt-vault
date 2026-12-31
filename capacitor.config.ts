import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.voltvault.app',
  appName: 'VoltVault',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    BarcodeScanner: {
      formats: ['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E']
    },
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: '#050609',
      androidSplashResourceName: 'ic_splash_emblem'
    },
    StatusBar: {
      overlaysWebView: true
    }
  }
};

export default config;
