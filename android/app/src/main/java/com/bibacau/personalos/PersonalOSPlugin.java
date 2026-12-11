package com.bibacau.personalos;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.security.keystore.*;
import android.util.Base64;
import androidx.biometric.*;
import androidx.core.content.ContextCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.security.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.*;

@CapacitorPlugin(
  name = "PersonalOS",
  permissions = {
    @com.getcapacitor.annotation.Permission(
      alias = "microphone",
      strings = { Manifest.permission.RECORD_AUDIO }
    ),
    @com.getcapacitor.annotation.Permission(
      alias = "notifications",
      strings = { Manifest.permission.POST_NOTIFICATIONS }
    ),
  }
)
public class PersonalOSPlugin extends Plugin {

  private boolean authenticating = false;

  private boolean safe(PluginCall call) {
    if (
      !androidx.webkit.WebViewFeature.isFeatureSupported(
        androidx.webkit.WebViewFeature.WEB_MESSAGE_LISTENER
      )
    ) {
      call.reject(
        "Update Android System WebView to use secure native features."
      );
      return false;
    }
    return true;
  }

  @PluginMethod
  public void status(PluginCall call) {
    if (!safe(call)) return;
    JSObject v = new JSObject();
    v.put("notifications", AutomationEngine.notifications(getContext()));
    v.put("listener", AutomationEngine.listener(getContext()));
    v.put("messageMonitoring", MessageListener.connected);
    v.put("monitoring", AutomationService.running);
    v.put(
      "paused",
      AutomationEngine.prefs(getContext()).getBoolean("paused", false)
    );
    v.put(
      "exact",
      Build.VERSION.SDK_INT < 31 ||
        getContext()
          .getSystemService(AlarmManager.class)
          .canScheduleExactAlarms()
    );
    v.put(
      "biometric",
      BiometricManager.from(getContext()).canAuthenticate(
        BiometricManager.Authenticators.BIOMETRIC_STRONG
      ) == BiometricManager.BIOMETRIC_SUCCESS
    );
    call.resolve(v);
  }

  @PluginMethod
  public void permission(PluginCall call) {
    if (!safe(call)) return;
    String kind = call.getString("kind", "");
    if (kind.equals("microphone")) {
      if (
        getPermissionState("microphone") != PermissionState.GRANTED
      ) requestPermissionForAlias("microphone", call, "microphonePermission");
      else call.resolve();
      return;
    }
    if (kind.equals("notifications")) {
      if (
        Build.VERSION.SDK_INT >= 33 &&
        getPermissionState("notifications") != PermissionState.GRANTED
      ) {
        requestPermissionForAlias(
          "notifications",
          call,
          "notificationPermission"
        );
        return;
      }
      if (!AutomationEngine.notifications(getContext())) {
        call.reject("Enable Tools notifications in Android app settings.");
        return;
      }
      call.resolve();
      return;
    }
    getActivity().runOnUiThread(() -> {
      try {
        if (kind.equals("listener")) {
          if (
            !AutomationEngine.listener(getContext())
          ) getActivity().startActivity(
            new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
          );
        } else if (kind.equals("battery-settings")) getActivity().startActivity(
          new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
        );
        else throw new Exception("Unsupported permission request.");
        call.resolve();
      } catch (Exception e) {
        call.reject("Open Android app settings to grant this access.");
      }
    });
  }

  @PermissionCallback
  private void microphonePermission(PluginCall call) {
    if (
      getPermissionState("microphone") == PermissionState.GRANTED
    ) call.resolve();
    else call.reject(
      "Microphone permission was denied. Enable it in Android app settings, then press Record again."
    );
  }

  @PluginMethod
  public void configureWebWidget(PluginCall call) {
    if (!safe(call)) return;
    try {
      WebGardenWidget.configure(
        getContext(),
        new JSONArray(call.getString("links", "[]")),
        new JSONObject(call.getString("settings", "{}"))
      );
      call.resolve();
    } catch (Exception error) {
      call.reject("Widget configuration failed: " + error.getMessage());
    }
  }

  @PluginMethod
  public void pinWebWidget(PluginCall call) {
    if (!safe(call)) return;
    android.appwidget.AppWidgetManager manager =
      android.appwidget.AppWidgetManager.getInstance(getContext());
    boolean requested =
      android.os.Build.VERSION.SDK_INT >= 26 &&
      manager.isRequestPinAppWidgetSupported() &&
      manager.requestPinAppWidget(
        new ComponentName(getContext(), WebGardenWidget.class),
        null,
        null
      );
    call.resolve(new JSObject().put("requested", requested));
  }

  @PluginMethod
  public void recordingScreen(PluginCall call) {
    if (!safe(call)) return;
    boolean active = call.getBoolean("active", false);
    getActivity().runOnUiThread(() -> {
      if (active) getActivity()
        .getWindow()
        .addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      else getActivity()
        .getWindow()
        .clearFlags(
          android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        );
      call.resolve();
    });
  }

  @PermissionCallback
  private void notificationPermission(PluginCall call) {
    if (
      getPermissionState("notifications") == PermissionState.GRANTED
    ) call.resolve();
    else call.reject(
      "Notifications were not allowed. The rule remains disabled."
    );
  }

  @PluginMethod
  public void configure(PluginCall call) {
    if (!safe(call)) return;
    try {
      JSONArray next = new JSONArray(call.getString("rules", "[]"));
      if (next.length() > 200) throw new Exception("Limit rules to 200.");
      boolean paused = call.getBoolean("paused", false);
      for (int i = 0; i < next.length(); i++) {
        JSONObject r = next.getJSONObject(i);
        if (
          !r.optString("id").matches("[A-Za-z0-9_-]{1,100}")
        ) throw new Exception("Invalid rule ID.");
        String trigger = r.optString("trigger"),
          action = r.optString("action");
        if (
          r.optInt("cooldown") < 10 ||
          r.optInt("threshold") < 1 ||
          r.optInt("threshold") > 100 ||
          r.optString("text").length() > 2000
        ) throw new Exception("Invalid rule values.");
      }
      JSONArray old = AutomationEngine.rules(getContext());
      // Validate first; saved rules survive revoked permissions. Action/status checks report missing access.
      for (int i = 0; i < next.length(); i++) {
        JSONObject r = next.getJSONObject(i),
          previous = null;
        for (int j = 0; j < old.length(); j++) if (
          r.optString("id").equals(old.getJSONObject(j).optString("id"))
        ) previous = old.getJSONObject(j);
        if (
          r.optBoolean("enabled") &&
          "battery".equals(r.optString("trigger")) &&
          (previous == null ||
            !previous.optBoolean("enabled") ||
            previous.optInt("threshold") != r.optInt("threshold") ||
            AutomationEngine.prefs(getContext()).getBoolean("paused", false))
        ) AutomationEngine.prefs(getContext())
          .edit()
          .remove("below-" + r.optString("id"))
          .apply();
      }
      for (int i = 0; i < old.length(); i++) {
        JSONObject r = old.optJSONObject(i);
        if (r != null) getContext()
          .getSystemService(AlarmManager.class)
          .cancel(AutomationEngine.pending(getContext(), r.optString("id")));
      }
      AutomationEngine.prefs(getContext())
        .edit()
        .putString("rules", next.toString())
        .putBoolean("paused", paused)
        .apply();
      AutomationEngine.refresh(getContext());
      call.resolve();
    } catch (Exception e) {
      call.reject(e.getMessage());
    }
  }

  @PluginMethod
  public void run(PluginCall call) {
    if (!safe(call)) return;
    try {
      JSONObject r = new JSONObject(call.getString("rule", "{}"));
      boolean test = call.getBoolean("test", true);
      if (
        !test && !r.optString("trigger").equals("manual")
      ) throw new Exception("Only manual rules can run on demand.");
      JSONObject sample = AutomationEngine.battery(getContext()).put(
        "key",
        "manual:" + System.currentTimeMillis()
      );
      if (test && "battery".equals(r.optString("trigger"))) sample.put(
        "battery",
        r.optInt("threshold", 5) - 1
      );
      if (test && "connected".equals(r.optString("trigger"))) sample.put(
        "charging",
        true
      );
      if (test && "disconnected".equals(r.optString("trigger"))) sample.put(
        "charging",
        false
      );
      String result = AutomationEngine.run(getContext(), r, sample, null, test);
      call.resolve(new JSObject().put("result", result));
    } catch (Exception e) {
      call.reject(e.getMessage());
    }
  }

  @PluginMethod
  public void logs(PluginCall call) {
    if (!safe(call)) return;
    call.resolve(
      new JSObject().put(
        "logs",
        AutomationEngine.prefs(getContext()).getString("logs", "[]")
      )
    );
  }

  @PluginMethod
  public void stopAlarm(PluginCall call) {
    if (!safe(call)) return;
    getContext().stopService(new Intent(getContext(), AutomationService.class));
    AutomationEngine.refresh(getContext());
    call.resolve();
  }

  @PluginMethod
  public void openWeb(PluginCall call) {
    if (!safe(call)) return;
    try {
      Uri uri = Uri.parse(call.getString("url", ""));
      if (
        !("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) ||
        uri.getHost() == null ||
        uri.getUserInfo() != null
      ) throw new Exception();
      getActivity().runOnUiThread(() -> {
        try {
          Intent open = new Intent(Intent.ACTION_VIEW, uri).addCategory(
            Intent.CATEGORY_BROWSABLE
          );
          try {
            getActivity().startActivity(
              new Intent(open).setPackage("com.android.chrome")
            );
          } catch (ActivityNotFoundException absent) {
            getActivity().startActivity(open);
          }
          call.resolve();
        } catch (Exception e) {
          call.reject("No browser available to open this website.");
        }
      });
    } catch (Exception e) {
      call.reject("Invalid HTTP/HTTPS website.");
    }
  }

  @PluginMethod
  public void notesPrivacy(PluginCall call) {
    if (!safe(call)) return;
    getActivity().runOnUiThread(() -> {
      if (call.getBoolean("active", false)) getActivity()
        .getWindow()
        .addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
      else getActivity()
        .getWindow()
        .clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
      call.resolve();
    });
  }

  @PluginMethod
  public void unlockNotes(PluginCall call) {
    if (!safe(call)) return;
    if (
      BiometricManager.from(getContext()).canAuthenticate(
        BiometricManager.Authenticators.BIOMETRIC_STRONG
      ) != BiometricManager.BIOMETRIC_SUCCESS
    ) {
      call.reject(
        "Enroll a strong fingerprint or face in Android settings to unlock Notes. Existing notes are preserved."
      );
      return;
    }
    getActivity().runOnUiThread(() -> {
      if (authenticating) {
        call.reject("A biometric prompt is already open.");
        return;
      }
      authenticating = true;
      try {
        android.content.SharedPreferences p = getContext().getSharedPreferences(
          "personal-os-notes",
          Context.MODE_PRIVATE
        );
        String recovery = call.getString("recoveryKey");
        boolean recovering = recovery != null;
        if (
          recovering && Base64.decode(recovery, Base64.NO_WRAP).length != 32
        ) throw new Exception("Invalid recovery key.");
        boolean existing = p.contains("wrapped") && !recovering;
        String oldAlias = p.getString("alias", "personal-os-notes-v1"),
          alias = recovering
            ? "personal-os-notes-" + System.currentTimeMillis()
            : oldAlias;
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(alias)) {
          if (existing) throw new Exception(
            "The biometric encryption key is unavailable. Recover encrypted notes using your saved recovery key; existing notes have not been changed."
          );
          KeyGenerator gen = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            "AndroidKeyStore"
          );
          KeyGenParameterSpec.Builder spec = new KeyGenParameterSpec.Builder(
            alias,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
          )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setUserAuthenticationRequired(true)
            .setInvalidatedByBiometricEnrollment(true);
          if (Build.VERSION.SDK_INT >= 30) spec.setUserAuthenticationParameters(
            0,
            KeyProperties.AUTH_BIOMETRIC_STRONG
          );
          else spec.setUserAuthenticationValidityDurationSeconds(-1);
          gen.init(spec.build());
          gen.generateKey();
        }
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        java.security.Key master = ks.getKey(alias, null);
        if (existing) cipher.init(
          Cipher.DECRYPT_MODE,
          master,
          new GCMParameterSpec(
            128,
            Base64.decode(p.getString("iv", ""), Base64.NO_WRAP)
          )
        );
        else cipher.init(Cipher.ENCRYPT_MODE, master);
        BiometricPrompt prompt = new BiometricPrompt(
          getActivity(),
          ContextCompat.getMainExecutor(getContext()),
          new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationError(int code, CharSequence message) {
              authenticating = false;
              call.reject("Notes remain locked: " + message);
            }

            @Override
            public void onAuthenticationSucceeded(
              BiometricPrompt.AuthenticationResult result
            ) {
              authenticating = false;
              try {
                if (
                  !getActivity()
                    .getLifecycle()
                    .getCurrentState()
                    .isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)
                ) throw new Exception("App is in background.");
                Cipher authenticated = result.getCryptoObject().getCipher();
                byte[] data;
                if (existing) data = authenticated.doFinal(
                  Base64.decode(p.getString("wrapped", ""), Base64.NO_WRAP)
                );
                else {
                  data = recovering
                    ? Base64.decode(recovery, Base64.NO_WRAP)
                    : new byte[32];
                  if (!recovering) new SecureRandom().nextBytes(data);
                  byte[] wrapped = authenticated.doFinal(data);
                  if (
                    !p
                      .edit()
                      .putString("alias", alias)
                      .putString(
                        "iv",
                        Base64.encodeToString(
                          authenticated.getIV(),
                          Base64.NO_WRAP
                        )
                      )
                      .putString(
                        "wrapped",
                        Base64.encodeToString(wrapped, Base64.NO_WRAP)
                      )
                      .commit()
                  ) throw new Exception("Could not save encryption key.");
                }
                call.resolve(
                  new JSObject().put(
                    "key",
                    Base64.encodeToString(data, Base64.NO_WRAP)
                  )
                );
                java.util.Arrays.fill(data, (byte) 0);
              } catch (Exception e) {
                call.reject(
                  "Notes key could not be unlocked. Existing notes were preserved."
                );
              }
            }
          }
        );
        prompt.authenticate(
          new BiometricPrompt.PromptInfo.Builder()
            .setTitle("Unlock private Notes")
            .setSubtitle("Other Tools features remain unlocked")
            .setAllowedAuthenticators(
              BiometricManager.Authenticators.BIOMETRIC_STRONG
            )
            .setNegativeButtonText("Cancel")
            .build(),
          new BiometricPrompt.CryptoObject(cipher)
        );
      } catch (Exception e) {
        authenticating = false;
        call.reject(
          "Biometric key unavailable or invalidated. Keep your encrypted backup and recovery key; no notes were erased."
        );
      }
    });
  }
}
