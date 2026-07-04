import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mikir.app',
  appName: 'Mikir',
  webDir: 'dist',
  server: {
    androidScheme: 'http',
    allowNavigation: [
      'accounts.google.com',
      'oauth2.googleapis.com'
    ]
  },
  android: {
    overrideUserAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  }
};

export default config;
