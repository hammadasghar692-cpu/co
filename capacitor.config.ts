import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pk.edu.superior.kabirwala.collegepro',
  appName: 'COLLEGE PRO MOBILE',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#053b29',
    allowMixedContent: false,
    captureInput: true,
  },
};

export default config;
