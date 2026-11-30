package id.tetraphoto.mingle;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * Cari laptop printer (meja cetak, MG5) di WiFi yang sama: siaran UDP ke semua jaringan tablet, kumpulkan jawaban
 * selama `ms`. WebView tidak bisa UDP, jadi bagian ini native. Isi jawaban diurai di TypeScript (desk.ts).
 */
@CapacitorPlugin(name = "PrintFinder")
public class PrintFinderPlugin extends Plugin {
    @PluginMethod
    public void find(PluginCall call) {
        int ms = call.getInt("ms", 1500);
        int port = call.getInt("port", 47881);
        byte[] hello = call.getString("hello", "tetra-print?").getBytes(StandardCharsets.UTF_8);
        new Thread(() -> {
            JSArray replies = new JSArray();
            try (DatagramSocket s = new DatagramSocket()) {
                s.setBroadcast(true);
                s.setSoTimeout(200);
                for (InetAddress a : targets()) {
                    try {
                        s.send(new DatagramPacket(hello, hello.length, a, port));
                    } catch (Exception ignored) {
                        // Jaringan/alamat yang menolak dilewati; yang lain tetap dicoba.
                    }
                }
                byte[] buf = new byte[2048];
                long end = System.currentTimeMillis() + ms;
                while (System.currentTimeMillis() < end) {
                    DatagramPacket p = new DatagramPacket(buf, buf.length);
                    try {
                        s.receive(p);
                    } catch (SocketTimeoutException e) {
                        continue;
                    }
                    JSObject r = new JSObject();
                    r.put("address", p.getAddress().getHostAddress());
                    r.put("data", new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8));
                    replies.put(r);
                }
            } catch (Exception e) {
                call.reject("udp_failed", e);
                return;
            }
            JSObject out = new JSObject();
            out.put("replies", replies);
            call.resolve(out);
        }).start();
    }

    /**
     * Siaran umum + alamat siaran tiap jaringan IPv4 yang menyala (WiFi, hotspot), lalu tiap alamat di /24 yang
     * sama satu per satu: router rumah Rama tidak meneruskan siaran antar perangkat, sapaan langsung dijawab (uji 30 Nov).
     */
    private static Set<InetAddress> targets() throws Exception {
        Set<InetAddress> out = new LinkedHashSet<>();
        out.add(InetAddress.getByName("255.255.255.255"));
        Set<InetAddress> hosts = new LinkedHashSet<>();
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (n.isLoopback() || !n.isUp()) continue;
            for (InterfaceAddress a : n.getInterfaceAddresses()) {
                if (a.getBroadcast() == null) continue; // hanya IPv4
                out.add(a.getBroadcast());
                byte[] ip = a.getAddress().getAddress();
                for (int h = 1; h < 255; h++) {
                    ip[3] = (byte) h;
                    hosts.add(InetAddress.getByAddress(ip.clone()));
                }
            }
        }
        out.addAll(hosts);
        return out;
    }
}
