#!/usr/bin/env bash
# Smoke test do APK Android num emulador: instala, abre e confirma que o
# processo continua vivo depois do carregamento inicial (regressão do
# "instala, começa a carregar e fecha"). O logcat completo vai para
# android-smoke-logcat.txt e é publicado como artefato do CI.
set -u

APK="${1:-android/app/build/outputs/apk/release/app-release.apk}"
PKG="com.lira.app.mobile"
ACTIVITY="com.lira.app.MainActivity"
LOG="android-smoke-logcat.txt"

MAPPING="android/app/build/outputs/mapping/release/mapping.txt"
if [ -f "$MAPPING" ]; then
  echo "== Mapping R8 (ContextCompat / plugin)"
  grep -E "ContextCompat|com\.getcapacitor\.plugin\." "$MAPPING" | head -20 || true
fi

echo "== Instalando $APK"
adb install -r "$APK" || exit 1

adb logcat -c || true
echo "== Abrindo $PKG/$ACTIVITY"
adb shell am start -W -n "$PKG/$ACTIVITY"

# Tempo para splash + WebView + bundle carregarem e o app chegar ao lobby.
sleep 30

adb shell screencap -p /sdcard/lira-smoke.png || true
adb pull /sdcard/lira-smoke.png android-smoke.png || true
adb logcat -d > "$LOG" || true

echo "== Processo"
PID="$(adb shell pidof "$PKG" | tr -d '\r' || true)"
echo "pidof $PKG -> '${PID}'"

echo "== Activity em foco"
adb shell dumpsys activity activities | grep -E "topResumedActivity|ResumedActivity" | head -5 || true

echo "== Erros fatais no logcat"
grep -n -E "FATAL EXCEPTION|AndroidRuntime|Process: $PKG|crash|ANR in $PKG" "$LOG" | head -40 || true

if [ -z "$PID" ]; then
  echo "FALHA: o processo do Lira morreu depois de abrir (abre, carrega e fecha)."
  echo "----- últimas linhas do logcat -----"
  tail -120 "$LOG"
  exit 1
fi

if grep -q "FATAL EXCEPTION" "$LOG"; then
  echo "FALHA: FATAL EXCEPTION no logcat."
  grep -A 30 "FATAL EXCEPTION" "$LOG" | head -60
  exit 1
fi

echo "OK: Lira abriu no emulador e continuou vivo (pid $PID)."
