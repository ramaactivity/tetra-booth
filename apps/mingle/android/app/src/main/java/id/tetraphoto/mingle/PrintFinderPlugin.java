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
     * Siaran umum + alamat siaran tiap jaringan IPv4 yang menyala (WiFi, hotspot), lalu tiap alamat di jaringan yang
     * sama satu per satu: router rumah Rama tidak meneruskan siaran antar perangkat, sapaan langsung dijawab (uji 30 Nov).
     * Jaringan disapa selebar netmask-nya (WiFi venue sering /16–/22, mis. laptop 172.16.1.x dan tablet 172.16.0.x), dibatasi
     * 512 alamat di sekitar tablet (#411): tiap sapaan ke alamat kosong mengisi tabel ARP Android (batas ±1024 entri).
     * ponytail: jaringan lebih lebar dari /23 tetap hanya blok 512 itu; sisanya lewat siaran atau ketik alamat.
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
                byte[] b = a.getAddress().getAddress();
                int ip = ((b[0] & 255) << 24) | ((b[1] & 255) << 16) | ((b[2] & 255) << 8) | (b[3] & 255);
                int bits = Math.min(32 - a.getNetworkPrefixLength(), 9);
                if (bits < 2) continue; // /31–/32: tidak ada tetangga
                int base = ip & (-1 << bits);
                for (int h = 1; h < (1 << bits) - 1; h++) {
                    int x = base + h;
                    if (x == ip) continue;
                    hosts.add(InetAddress.getByAddress(new byte[] {
                        (byte) (x >>> 24), (byte) (x >>> 16), (byte) (x >>> 8), (byte) x }));
                }
            }
        }
        out.addAll(hosts);
        return out;
    }
}
