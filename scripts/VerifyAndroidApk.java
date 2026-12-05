import com.android.apksig.ApkVerifier;
import com.android.apksig.apk.ApkFormatException;
import java.io.File;
import java.io.IOException;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

public final class VerifyAndroidApk {
    public static void main(String[] args) {
        if (args.length != 2 || !args[1].matches("[0-9a-fA-F]{64}")) {
            System.err.println("Usage: VerifyAndroidApk.java <apk> <64-digit certificate SHA-256>");
            System.exit(1);
        }
        try {
            verify(new File(args[0]), args[1]);
        } catch (IOException | GeneralSecurityException | IllegalArgumentException failure) {
            System.err.println(failure.getMessage());
            System.exit(1);
        }
    }

    private static void verify(File apk, String expected) throws IOException, GeneralSecurityException {
        ApkVerifier.Result result;
        try {
            result = new ApkVerifier.Builder(apk).build().verify();
        } catch (ApkFormatException | NoSuchAlgorithmException failure) {
            throw new IllegalArgumentException("APK signature verification failed: " + failure.getMessage(), failure);
        }
        if (!result.isVerified()) {
            throw new IllegalArgumentException("APK signature verification failed: " + result.getAllErrors());
        }

        var certificates = result.getSignerCertificates();
        var lineage = result.getSigningCertificateLineage();
        if (certificates.size() != 1 || result.getV3SchemeSigners().size() > 1
                || result.isVerifiedUsingV31Scheme() || result.isVerifiedUsingV32Scheme()
                || (lineage != null && lineage.size() > 1)) {
            throw new IllegalArgumentException("Expected exactly one APK signing certificate across all supported Android versions.");
        }

        byte[] certificate = certificates.get(0).getEncoded();
        String actual = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(certificate));
        if (!actual.equalsIgnoreCase(expected)) {
            throw new IllegalArgumentException("APK signing certificate mismatch. Expected " + expected + ", got " + actual + ".");
        }
        System.out.println("Verified APK signing certificate SHA-256: " + actual);
    }
}
