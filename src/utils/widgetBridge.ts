import { Capacitor, registerPlugin } from '@capacitor/core';

export interface WidgetSnapshotPayload {
  todayCaffeineMg: number;
  dailyLimitMg: number;
  activeCaffeineMg: number;
  streakDays: number;
  accentHex: string;
}

interface WidgetBridgePluginInterface {
  updateWidget(
    options: WidgetSnapshotPayload & { updatedAt: number }
  ): Promise<void>;
}

const WidgetBridge = registerPlugin<WidgetBridgePluginInterface>('WidgetBridge');

export async function syncWidgetSnapshot(data: WidgetSnapshotPayload): Promise<void> {
  if (Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('WidgetBridge')) return;
  try {
    await WidgetBridge.updateWidget({
      todayCaffeineMg: Math.max(0, Math.round(data.todayCaffeineMg)),
      dailyLimitMg: Math.max(1, Math.round(data.dailyLimitMg)),
      activeCaffeineMg: Math.max(0, Math.round(data.activeCaffeineMg)),
      streakDays: Math.max(0, Math.round(data.streakDays)),
      accentHex: data.accentHex || '#95D600',
      updatedAt: Date.now()
    });
  } catch {
    // Non-fatal: widget bridge may not be available on non-Android native platforms
  }
}
