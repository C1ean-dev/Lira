package com.lira.app;

import android.content.Context;
import android.content.res.XmlResourceParser;
import android.net.http.X509TrustManagerExtensions;
import android.os.Build;
import android.util.Base64;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;
import org.xmlpull.v1.XmlPullParser;
import org.xmlpull.v1.XmlPullParserException;

final class UpdateTls {
    private UpdateTls() {}

    static HttpsURLConnection openConnection(Context context, URL url) throws IOException {
        HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N_MR1) {
            // Android enforces the network security config through its default TLS stack.
            return connection;
        }

        // Android 6 lacks network security config. Android 6 and 7.0 lack ISRG Root X1.
        String host = url.getHost();
        Set<String> pins = readPins(context, host);
        try {
            X509TrustManager system = trustManager(null);
            X509TrustManager bundled = bundledTrustManager(context, pins);
            SSLContext tls = SSLContext.getInstance("TLS");
            tls.init(null, new TrustManager[] { new PinnedTrustManager(system, bundled, host, pins) }, null);
            connection.setSSLSocketFactory(tls.getSocketFactory());
            return connection;
        } catch (GeneralSecurityException e) {
            throw new IOException("Falha ao configurar o TLS da atualização.", e);
        }
    }

    private static X509TrustManager trustManager(KeyStore roots) throws GeneralSecurityException {
        TrustManagerFactory factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        factory.init(roots);
        for (TrustManager manager : factory.getTrustManagers()) {
            if (manager instanceof X509TrustManager) return (X509TrustManager) manager;
        }
        throw new GeneralSecurityException("Gerenciador de confiança X.509 indisponível.");
    }

    private static X509TrustManager bundledTrustManager(Context context, Set<String> pins)
        throws GeneralSecurityException, IOException {
        X509Certificate root;
        try (InputStream input = context.getResources().openRawResource(R.raw.isrg_root_x1)) {
            root = (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(input);
        }
        // Only domains whose pin set includes this key can use the bundled root.
        if (!pins.contains(keyPin(MessageDigest.getInstance("SHA-256"), root))) return null;

        KeyStore roots = KeyStore.getInstance(KeyStore.getDefaultType());
        roots.load(null, null);
        roots.setCertificateEntry("isrg-root-x1", root);
        return trustManager(roots);
    }

    private static String keyPin(MessageDigest sha256, X509Certificate certificate) {
        return Base64.encodeToString(sha256.digest(certificate.getPublicKey().getEncoded()), Base64.NO_WRAP);
    }

    private static Set<String> readPins(Context context, String host) throws IOException {
        // Read the exact-host domain groups in the same resource used by Android 7 and later.
        try (XmlResourceParser parser = context.getResources().getXml(R.xml.network_security_config)) {
            boolean matchesHost = false;
            Set<String> pins = new HashSet<>();
            int event;
            while ((event = parser.next()) != XmlPullParser.END_DOCUMENT) {
                String name = parser.getName();
                if (event == XmlPullParser.START_TAG && "domain".equals(name)) {
                    matchesHost |= host.equalsIgnoreCase(parser.nextText().trim());
                } else if (event == XmlPullParser.START_TAG && "pin".equals(name)) {
                    if (!"SHA-256".equals(parser.getAttributeValue(null, "digest"))) {
                        throw new IOException("Algoritmo de pin TLS inválido.");
                    }
                    pins.add(parser.nextText().trim());
                } else if (event == XmlPullParser.END_TAG && "domain-config".equals(name)) {
                    if (matchesHost && !pins.isEmpty()) return pins;
                    matchesHost = false;
                    pins.clear();
                }
            }
        } catch (XmlPullParserException e) {
            throw new IOException("Configuração de pins TLS inválida.", e);
        }
        throw new IOException("Origem da atualização sem pins TLS.");
    }

    private static final class PinnedTrustManager implements X509TrustManager {
        private final X509TrustManager delegate;
        private final X509TrustManagerExtensions system;
        private final X509TrustManagerExtensions bundled;
        private final String host;
        private final Set<String> pins;

        PinnedTrustManager(X509TrustManager delegate, X509TrustManager bundled, String host, Set<String> pins) {
            this.delegate = delegate;
            this.system = new X509TrustManagerExtensions(delegate);
            this.bundled = bundled == null ? null : new X509TrustManagerExtensions(bundled);
            this.host = host;
            this.pins = pins;
        }

        private List<X509Certificate> validateChain(X509Certificate[] chain, String authType)
            throws CertificateException {
            try {
                List<X509Certificate> trusted = system.checkServerTrusted(chain, authType, host);
                X509Certificate anchor = trusted.get(trusted.size() - 1);
                if (system.isUserAddedCertificate(anchor)) {
                    throw new CertificateException("CA do usuário não permitida na atualização.");
                }
                return trusted;
            } catch (CertificateException e) {
                if (bundled == null) throw e;
                return bundled.checkServerTrusted(chain, authType, host);
            }
        }

        @Override
        public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            List<X509Certificate> trustedChain = validateChain(chain, authType);
            MessageDigest sha256;
            try {
                sha256 = MessageDigest.getInstance("SHA-256");
            } catch (GeneralSecurityException e) {
                throw new CertificateException(e);
            }
            for (X509Certificate certificate : trustedChain) {
                if (pins.contains(keyPin(sha256, certificate))) return;
            }
            throw new CertificateException("Cadeia TLS sem pin autorizado para " + host);
        }

        @Override
        public void checkClientTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            delegate.checkClientTrusted(chain, authType);
        }

        @Override
        public X509Certificate[] getAcceptedIssuers() {
            return delegate.getAcceptedIssuers();
        }
    }
}
