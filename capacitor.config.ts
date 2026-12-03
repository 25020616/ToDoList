import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'online.giahuydevtrai.todolist',
  appName: 'ToDoList',
  webDir: 'dist',
  ios: {
    backgroundColor: '#0a0e18',
    contentInset: 'never',
    allowsLinkPreview: false,
    preferredContentMode: 'mobile',
  },
  plugins: {
    LocalNotifications: {
      iconColor: '#7498f4',
      sound: 'alarm_chime.wav',
      presentationOptions: ['badge', 'sound', 'banner', 'list'],
    },
  },
};

export default config;
