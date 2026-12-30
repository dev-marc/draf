package com.google.android.wearable.compat;

import android.app.Activity;
import android.os.Bundle;

/** A stand-in for the library that is on every watch. The tests use `latest` to put the wrist down. */
public class WearableActivityController {
    public static AmbientCallback latest;

    public WearableActivityController(String tag, Activity activity, AmbientCallback callback) {
        latest = callback;
    }

    public void onCreate() {}
    public void onResume() {}
    public void onPause() {}
    public void onStop() {}
    public void onDestroy() {}
    public void setAmbientEnabled() {}
    public void setAmbientOffloadEnabled(boolean enabled) {}
    public void setAutoResumeEnabled(boolean enabled) {}
    public boolean isAmbient() {
        return false;
    }

    public static class AmbientCallback {
        public void onEnterAmbient(Bundle details) {}
        public void onUpdateAmbient() {}
        public void onExitAmbient() {}
        public void onInvalidateAmbientOffload() {}
    }
}
