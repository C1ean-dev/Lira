package com.lira.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.system.Os;
import android.util.Log;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AppUpdatePlugin")
public class AppUpdatePlugin extends Plugin {
    private static final String TAG = "AppUpdatePlugin";
    private static final String APK_FILE_NAME = "Lira-update.apk";
    private static final String CACHE_HOST = "p01--lira--tj9yvq5j5cgs.code.run";
    private static final String CACHE_METADATA_URL = "https://" + CACHE_HOST + "/updates/lira/latest";
    private static final String GITHUB_METADATA_URL = "https://api.github.com/repos/C1ean-dev/Lira/releases/latest";
    private static final int MAX_METADATA_BYTES = 1024 * 1024;
    private static final long MAX_APK_BYTES = 512L * 1024 * 1024;
    private final AtomicBoolean downloading = new AtomicBoolean();

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();
        if (context != null) {
            try {
                android.content.pm.PackageInfo pInfo = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
                ret.put("versionName", pInfo.versionName != null ? pInfo.versionName : "");
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    ret.put("versionCode", pInfo.getLongVersionCode());
                } else {
                    ret.put("versionCode", pInfo.versionCode);
                }
            } catch (Exception e) {
                ret.put("versionName", "");
                ret.put("versionCode", 0);
            }
        } else {
            ret.put("versionName", "");
            ret.put("versionCode", 0);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void fetchUpdateMetadata(PluginCall call) {
        String url = call.getString("url");
        Context context = getContext();
        boolean fromCache = CACHE_METADATA_URL.equals(url);
        if (context == null || (!fromCache && !GITHUB_METADATA_URL.equals(url))) {
            call.reject("Origem dos metadados da atualização inválida.");
            return;
        }

        new Thread(() -> {
            try {
                String body = readUpdateMetadata(context, new URL(url), fromCache ? 65000 : 15000);
                JSObject result = new JSObject();
                result.put("body", body);
                call.resolve(result);
            } catch (Exception e) {
                Log.w(TAG, "Falha ao consultar metadados da atualização: " + e.getClass().getSimpleName());
                call.reject("Falha ao consultar a versão da atualização.");
            }
        }).start();
    }

    private static String readUpdateMetadata(Context context, URL url, int timeout) throws IOException {
        HttpURLConnection connection = UpdateTls.openConnection(context, url);
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(timeout);
            connection.setRequestProperty("Cache-Control", "no-cache, no-store");
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", "Lira-Android-App");
            int status = connection.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK) {
                throw new IOException("Falha na consulta da atualização: HTTP " + status);
            }

            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (output.size() + count > MAX_METADATA_BYTES) {
                        throw new IOException("Metadados da atualização excedem o limite de download.");
                    }
                    output.write(buffer, 0, count);
                }
                return output.toString(StandardCharsets.UTF_8.name());
            }
        } finally {
            connection.disconnect();
        }
    }

    @PluginMethod
    public void canRequestPackageInstalls(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();
        boolean canInstall = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && context != null) {
            canInstall = context.getPackageManager().canRequestPackageInstalls();
        }
        ret.put("canInstall", canInstall);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && context != null) {
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
            intent.setData(Uri.parse("package:" + context.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        }
        JSObject ret = new JSObject();
        ret.put("success", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String downloadUrl = call.getString("downloadUrl");
        String targetVersion = call.getString("targetVersion");
        Context context = getContext();
        if (context == null || downloadUrl == null || !downloading.compareAndSet(false, true)) {
            call.reject("Não foi possível iniciar a atualização.");
            return;
        }

        new Thread(() -> {
            File temporaryApk = null;
            try {
                File dir = updateDirectory(context);
                if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cache de atualizações indisponível.");

                temporaryApk = File.createTempFile("Lira-update-", ".apk", context.getCacheDir());
                HttpURLConnection connection = openDownload(context, validateReleaseUrl(downloadUrl));
                try {
                    downloadApk(connection, temporaryApk);
                } finally {
                    connection.disconnect();
                }

                verifyUpdate(context, temporaryApk, targetVersion);
                File apkFile = new File(dir, APK_FILE_NAME);
                Os.rename(temporaryApk.getAbsolutePath(), apkFile.getAbsolutePath());
                JSObject result = new JSObject();
                result.put("success", triggerApkInstallation(context, apkFile, targetVersion));
                call.resolve(result);
            } catch (Exception e) {
                Log.w(TAG, "Falha ao preparar a atualização: " + e.getClass().getSimpleName());
                call.reject("Falha ao baixar ou verificar a atualização.");
            } finally {
                if (temporaryApk != null) temporaryApk.delete();
                downloading.set(false);
            }
        }).start();
    }

    private static URL validateReleaseUrl(String value) throws IOException {
        URL url = new URL(value);
        String path = url.getPath();
        boolean githubApk = "github.com".equalsIgnoreCase(url.getHost()) && path.matches(
            "/C1ean-dev/Lira/releases/download/(v?[0-9]+\\.[0-9]+\\.[0-9]+)/Lira-\\1\\.apk"
        );
        boolean cacheAsset = CACHE_HOST.equalsIgnoreCase(url.getHost()) &&
            path.matches("/updates/lira/assets/[1-9][0-9]*");
        if (!isHttps(url) || url.getQuery() != null || (!githubApk && !cacheAsset)) {
            throw new IOException("Origem da atualização inválida.");
        }
        return url;
    }

    private static URL validateRedirect(URL url) throws IOException {
        if (isHttps(url) && ("release-assets.githubusercontent.com".equalsIgnoreCase(url.getHost()) ||
            "objects.githubusercontent.com".equalsIgnoreCase(url.getHost())) &&
            url.getPath().startsWith("/github-production-release-asset")) {
            return url;
        }
        return validateReleaseUrl(url.toExternalForm());
    }

    private static boolean isHttps(URL url) {
        return "https".equals(url.getProtocol()) && url.getUserInfo() == null && url.getRef() == null &&
            (url.getPort() == -1 || url.getPort() == 443);
    }

    private static HttpURLConnection openDownload(Context context, URL url) throws IOException {
        for (int redirects = 0; redirects <= 5; redirects++) {
            HttpURLConnection connection = UpdateTls.openConnection(context, url);
            boolean accepted = false;
            try {
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(30000);
                connection.setRequestProperty("User-Agent", "Lira-Android-App");
                int status = connection.getResponseCode();
                if (status == HttpURLConnection.HTTP_OK) {
                    accepted = true;
                    return connection;
                }
                String location = connection.getHeaderField("Location");
                if (location == null || (status != 301 && status != 302 && status != 303 && status != 307 && status != 308)) {
                    throw new IOException("Falha no servidor de atualização: HTTP " + status);
                }
                url = validateRedirect(new URL(url, location));
            } finally {
                if (!accepted) connection.disconnect();
            }
        }
        throw new IOException("Redirecionamentos demais na atualização.");
    }

    private void downloadApk(HttpURLConnection connection, File apkFile) throws IOException {
        long fileLength = connection.getHeaderFieldInt("Content-Length", -1);
        if (fileLength > MAX_APK_BYTES) throw new IOException("APK excede o limite de download.");
        long downloaded = 0;
        long lastProgressTime = 0;
        byte[] buffer = new byte[8192];
        try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(apkFile)) {
            int count;
            while ((count = input.read(buffer)) != -1) {
                downloaded += count;
                if (downloaded > MAX_APK_BYTES) throw new IOException("APK excede o limite de download.");
                output.write(buffer, 0, count);
                long now = System.currentTimeMillis();
                if (now - lastProgressTime > 80 || downloaded == fileLength) {
                    lastProgressTime = now;
                    JSObject progress = new JSObject();
                    progress.put("percent", fileLength > 0 ? Math.min(100, downloaded * 100 / fileLength) : 0);
                    progress.put("downloaded", downloaded);
                    progress.put("total", fileLength);
                    notifyListeners("onUpdateProgress", progress);
                }
            }
        }
        if (downloaded == 0 || (fileLength >= 0 && downloaded != fileLength)) {
            throw new IOException("Download do APK incompleto.");
        }
    }

    private static File updateDirectory(Context context) {
        return new File(context.getCacheDir(), "updates");
    }

    @SuppressWarnings("deprecation")
    private static void verifyUpdate(Context context, File apkFile, String targetVersion) throws Exception {
        PackageManager manager = context.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo installed = manager.getPackageInfo(context.getPackageName(), flags);
        PackageInfo candidate = manager.getPackageArchiveInfo(apkFile.getAbsolutePath(), flags);
        if (candidate == null || !installed.packageName.equals(candidate.packageName) ||
            versionCode(candidate) <= versionCode(installed) ||
            (targetVersion != null && !targetVersion.replaceFirst("^v", "").equals(candidate.versionName))) {
            throw new IOException("Pacote ou versão da atualização inválida.");
        }
        Signature[] installedSigners = currentSigners(installed);
        Signature[] candidateSigners = currentSigners(candidate);
        if (installedSigners == null || installedSigners.length != 1 ||
            !Arrays.equals(installedSigners, candidateSigners)) {
            throw new IOException("Certificado da atualização inválido.");
        }
    }

    @SuppressWarnings("deprecation")
    private static Signature[] currentSigners(PackageInfo pkg) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return pkg.signatures;
        return pkg.signingInfo == null ? null : pkg.signingInfo.getApkContentsSigners();
    }

    @SuppressWarnings("deprecation")
    private static long versionCode(PackageInfo pkg) {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? pkg.getLongVersionCode() : pkg.versionCode;
    }


    @PluginMethod
    public void installApk(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Contexto indisponível.");
            return;
        }

        File apkFile = new File(updateDirectory(context), APK_FILE_NAME);
        if (!apkFile.exists() || apkFile.length() == 0) {
            call.reject("Arquivo APK não encontrado em cache.");
            return;
        }

        boolean success = triggerApkInstallation(context, apkFile, null);
        JSObject ret = new JSObject();
        ret.put("success", success);
        call.resolve(ret);
    }

    private boolean triggerApkInstallation(Context context, File apkFile, String targetVersion) {
        try {
            verifyUpdate(context, apkFile, targetVersion);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (!context.getPackageManager().canRequestPackageInstalls()) {
                    Log.w(TAG, "Permissão REQUEST_INSTALL_PACKAGES necessária. Abrindo configurações.");
                    Intent settingsIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                    settingsIntent.setData(Uri.parse("package:" + context.getPackageName()));
                    settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(settingsIntent);
                    return false;
                }
            }

            Uri apkUri = FileProvider.getUriForFile(
                context,
                context.getPackageName() + ".fileprovider",
                apkFile
            );

            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            context.startActivity(installIntent);
            Log.d(TAG, "Intent do instalador de pacotes disparado com sucesso!");
            return true;
        } catch (Exception e) {
            Log.e(TAG, "Erro ao disparar instalador de pacotes", e);
            return false;
        }
    }
}
