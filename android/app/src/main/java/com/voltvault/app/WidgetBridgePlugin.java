package com.voltvault.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    public static final String PREFS_NAME = "voltvault_widget_prefs";
    public static final String KEY_TODAY_CAFFEINE_MG = "todayCaffeineMg";
    public static final String KEY_DAILY_LIMIT_MG = "dailyLimitMg";
    public static final String KEY_ACTIVE_CAFFEINE_MG = "activeCaffeineMg";
    public static final String KEY_STREAK_DAYS = "streakDays";
    public static final String KEY_ACCENT_HEX = "accentHex";
    public static final String KEY_UPDATED_AT = "updatedAt";

    @PluginMethod
    public void updateWidget(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.resolve();
            return;
        }

        int todayCaffeineMg = Math.max(0, call.getInt(KEY_TODAY_CAFFEINE_MG, 0));
        int dailyLimitMg = Math.max(1, call.getInt(KEY_DAILY_LIMIT_MG, 400));
        int activeCaffeineMg = Math.max(0, call.getInt(KEY_ACTIVE_CAFFEINE_MG, 0));
        int streakDays = Math.max(0, call.getInt(KEY_STREAK_DAYS, 0));
        String accentHex = call.getString(KEY_ACCENT_HEX, "#95D600");
        if (accentHex == null || accentHex.trim().isEmpty()) {
            accentHex = "#95D600";
        }
        long updatedAt = call.getLong(KEY_UPDATED_AT, System.currentTimeMillis());

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putInt(KEY_TODAY_CAFFEINE_MG, todayCaffeineMg)
            .putInt(KEY_DAILY_LIMIT_MG, dailyLimitMg)
            .putInt(KEY_ACTIVE_CAFFEINE_MG, activeCaffeineMg)
            .putInt(KEY_STREAK_DAYS, streakDays)
            .putString(KEY_ACCENT_HEX, accentHex)
            .putLong(KEY_UPDATED_AT, updatedAt)
            .apply();

        // Direct update for instant widget refresh
        VoltVaultWidgetProvider.updateAllWidgets(context);

        // Also broadcast ACTION_APPWIDGET_UPDATE for system widget hosts
        AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, VoltVaultWidgetProvider.class);
        int[] appWidgetIds = appWidgetManager.getAppWidgetIds(provider);
        if (appWidgetIds != null && appWidgetIds.length > 0) {
            Intent updateIntent = new Intent(context, VoltVaultWidgetProvider.class);
            updateIntent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, appWidgetIds);
            context.sendBroadcast(updateIntent);
        }

        call.resolve();
    }
}
