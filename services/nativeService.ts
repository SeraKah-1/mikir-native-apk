import { Capacitor } from '@capacitor/core';

export const isNative = (): boolean => {
  return Capacitor.isNativePlatform();
};

export const requestNativeNotificationPermission = async (): Promise<boolean> => {
  if (isNative()) {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      const perm = await LocalNotifications.requestPermissions();
      return perm.display === 'granted';
    } catch (e) {
      console.warn("Gagal meminta izin notifikasi native:", e);
    }
  }
  return false;
};

export const sendNativeNotification = async (title: string, body: string, tag?: string): Promise<boolean> => {
  if (isNative()) {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await LocalNotifications.schedule({
        notifications: [
          {
            title,
            body,
            id: Math.floor(Math.random() * 1000000),
            schedule: { at: new Date(Date.now() + 500) },
            extra: { tag }
          }
        ]
      });
      return true;
    } catch (e) {
      console.warn("Gagal mengirimkan notifikasi native:", e);
    }
  }
  return false;
};
