import java.io.File;
import java.io.IOException;
import java.security.GeneralSecurityException;
import java.security.Key;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.cert.Certificate;
import java.util.Arrays;
import java.util.HexFormat;

public final class VerifyAndroidKeystore {
    public static void main(String[] args) {
        if (args.length != 2 || !args[1].matches("[0-9a-fA-F]{64}")) {
            System.err.println("Usage: VerifyAndroidKeystore.java <keystore> <64-digit certificate SHA-256>");
            System.exit(1);
        }

        String storePassword = System.getenv("LIRA_STORE_PASSWORD");
        String keyAlias = System.getenv("LIRA_KEY_ALIAS");
        String keyPassword = System.getenv("LIRA_KEY_PASSWORD");
        if (isEmpty(storePassword) || isEmpty(keyAlias) || isEmpty(keyPassword)) {
            System.err.println("Keystore verification requires LIRA_STORE_PASSWORD, LIRA_KEY_ALIAS and LIRA_KEY_PASSWORD.");
            System.exit(1);
        }

        try {
            verify(new File(args[0]), storePassword, keyAlias, keyPassword, args[1]);
        } catch (IOException | GeneralSecurityException | IllegalArgumentException failure) {
            System.err.println(failure.getMessage());
            System.exit(1);
        }
    }

    private static boolean isEmpty(String value) {
        return value == null || value.isEmpty();
    }

    private static void verify(
            File keystoreFile,
            String storePassword,
            String keyAlias,
            String keyPassword,
            String expectedSha256)
            throws IOException, GeneralSecurityException {
        if (!keystoreFile.isFile() || !keystoreFile.canRead() || keystoreFile.length() == 0) {
            throw new IllegalArgumentException("Keystore file is missing, unreadable, or empty.");
        }

        char[] storePassChars = storePassword.toCharArray();
        char[] keyPassChars = keyPassword.toCharArray();
        try {
            KeyStore keyStore;
            try {
                keyStore = KeyStore.getInstance(keystoreFile, storePassChars);
            } catch (IOException | GeneralSecurityException failure) {
                throw new IllegalArgumentException(
                        "Keystore integrity verification failed: " + failure.getMessage(), failure);
            }

            if (!keyStore.containsAlias(keyAlias) || !keyStore.isKeyEntry(keyAlias)) {
                throw new IllegalArgumentException(
                        "Keystore does not contain a private key entry for the expected LIRA_KEY_ALIAS.");
            }

            Key key;
            try {
                key = keyStore.getKey(keyAlias, keyPassChars);
            } catch (GeneralSecurityException failure) {
                throw new IllegalArgumentException(
                        "Keystore private key verification failed: " + failure.getMessage(), failure);
            }
            if (!(key instanceof PrivateKey)) {
                throw new IllegalArgumentException("Keystore entry for LIRA_KEY_ALIAS is not a private key.");
            }

            Certificate[] chain = keyStore.getCertificateChain(keyAlias);
            if (chain == null || chain.length == 0 || chain[0] == null) {
                throw new IllegalArgumentException("Keystore entry for LIRA_KEY_ALIAS has no certificate chain.");
            }

            byte[] certificate = chain[0].getEncoded();
            String actual = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(certificate));
            if (!actual.equalsIgnoreCase(expectedSha256)) {
                throw new IllegalArgumentException(
                        "Keystore signing certificate mismatch. Expected " + expectedSha256 + ", got " + actual + ".");
            }
            System.out.println("Verified Android keystore signing certificate SHA-256: " + actual);
        } finally {
            Arrays.fill(storePassChars, '\0');
            Arrays.fill(keyPassChars, '\0');
        }
    }
}
