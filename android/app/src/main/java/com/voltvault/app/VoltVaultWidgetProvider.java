package com.voltvault.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.widget.RemoteViews;

public class VoltVaultWidgetProvider extends AppWidgetProvider {

    private static final int REQUEST_CODE_OPEN_APP = 1001;
    private static final int REQUEST_CODE_SCAN = 1002;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAllWidgets(Context context) {
        if (context == null) return;
        AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, VoltVaultWidgetProvider.class);
        int[] appWidgetIds = appWidgetManager.getAppWidgetIds(provider);
        if (appWidgetIds == null || appWidgetIds.length == 0) return;
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    private static void updateAppWidget(
        Context context,
        AppWidgetManager appWidgetManager,
        int appWidgetId
    ) {
        SharedPreferences prefs = context.getSharedPreferences(
            WidgetBridgePlugin.PREFS_NAME,
            Context.MODE_PRIVATE
        );

        int todayCaffeineMg = Math.max(0, prefs.getInt(WidgetBridgePlugin.KEY_TODAY_CAFFEINE_MG, 0));
        int dailyLimitMg = Math.max(1, prefs.getInt(WidgetBridgePlugin.KEY_DAILY_LIMIT_MG, 400));
        int activeCaffeineMg = Math.max(0, prefs.getInt(WidgetBridgePlugin.KEY_ACTIVE_CAFFEINE_MG, 0));
        int streakDays = Math.max(0, prefs.getInt(WidgetBridgePlugin.KEY_STREAK_DAYS, 0));
        String accentHex = prefs.getString(WidgetBridgePlugin.KEY_ACCENT_HEX, "#95D600");

        int accentColor = parseAccentColor(accentHex);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_voltvault);

        views.setTextViewText(R.id.widget_streak, "\uD83D\uDD25 " + streakDays + "d");
        views.setTextViewText(R.id.widget_today_value, todayCaffeineMg + " / " + dailyLimitMg + " mg");
        views.setTextViewText(R.id.widget_active_value, activeCaffeineMg + " mg active");

        int clampedProgress = Math.min(todayCaffeineMg, dailyLimitMg);
        views.setProgressBar(R.id.widget_progress, dailyLimitMg, clampedProgress, false);

        views.setTextColor(R.id.widget_brand_title, accentColor);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                views.setColorStateList(
                    R.id.widget_progress,
                    "setProgressTintList",
                    ColorStateList.valueOf(accentColor)
                );
            } catch (Exception ignored) {
                // Fallback to XML drawable tint on OEMs that restrict RemoteViews color state lists
            }
        }

        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        // Tap anywhere on the widget body to launch MainActivity
        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPendingIntent = PendingIntent.getActivity(
            context,
            REQUEST_CODE_OPEN_APP,
            openIntent,
            pendingFlags
        );
        views.setOnClickPendingIntent(R.id.widget_root, openPendingIntent);

        // 1-tap Scan button deep-links directly to voltvault://scan
        Intent scanIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("voltvault://scan"));
        scanIntent.setClass(context, MainActivity.class);
        scanIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent scanPendingIntent = PendingIntent.getActivity(
            context,
            REQUEST_CODE_SCAN,
            scanIntent,
            pendingFlags
        );
        views.setOnClickPendingIntent(R.id.widget_scan_btn, scanPendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    private static int parseAccentColor(String hex) {
        try {
            if (hex != null && !hex.trim().isEmpty()) {
                return Color.parseColor(hex.trim());
            }
        } catch (IllegalArgumentException ignored) {
            // Fall through to VoltVault neon default
        }
        return Color.parseColor("#95D600");
    }
}
