package cn.desk.codexlight;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.util.Base64;
import org.json.JSONObject;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Collections;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Only the USB peer can provision a key. Wi-Fi has no pairing or control endpoint. */
final class WifiLink implements Runnable {
    static final int PORT = 49371;
    interface Receiver {
        boolean live();
        boolean show(JSONObject packet) throws Exception;
        String acknowledgement();
    }
    private final SharedPreferences prefs;
    private final Receiver receiver;
    private volatile boolean finished;
    private volatile DatagramSocket socket;
    private volatile byte[] master;
    private long newest = 0;
    private volatile long skew;
    WifiLink(Context app, Receiver receiver) {
        this.receiver=receiver;
        prefs=app.getSharedPreferences("local-link-v1",Context.MODE_PRIVATE);
        String key=prefs.getString("pair","");
        if (!key.isEmpty()) master=Base64.decode(key,Base64.NO_WRAP);
        skew=prefs.getLong("skew",0);
    }
    void pair(String text,long now) throws IOException {
        byte[] key=text.isEmpty()?null:Base64.decode(text,Base64.NO_WRAP);
        if (key!=null&&key.length!=32) throw new IOException();
        long delta=now-System.currentTimeMillis();
        if (!Arrays.equals(key,master)||Math.abs(delta-skew)>5000) {
            prefs.edit().putString("pair",text).putLong("skew",delta).apply();
            skew=delta;
            master=key;
        }
    }
    static String address() {
        try {
            for (NetworkInterface nic:Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!nic.isUp() || !nic.getName().startsWith("wlan")) continue;
                for (InetAddress a:Collections.list(nic.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) return a.getHostAddress();
                }
            }
        } catch(Exception ignored) {}
        return "-";
    }
    private static SecretKeySpec derive(byte[] master,String context) throws Exception {
        MessageDigest hash=MessageDigest.getInstance("SHA-256");
        hash.update(context.getBytes(StandardCharsets.US_ASCII));
        return new SecretKeySpec(hash.digest(master),"AES");
    }
    private void receive(DatagramSocket s,DatagramPacket data,byte[] key) throws Exception {
        if (!data.getAddress().isSiteLocalAddress() || data.getLength()<30 || data.getLength()>512) return;
        byte[] buf=data.getData();
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,derive(key,"codexlight/send/v1"),new GCMParameterSpec(128,buf,0,12));
        byte[] plain=cipher.doFinal(buf,12,data.getLength()-12);
        JSONObject packet=new JSONObject(new String(plain,StandardCharsets.UTF_8));
        long stamp=packet.getLong("stamp");
        long now=System.currentTimeMillis()+skew;
        if (stamp<now-9000 || stamp>now+9000 || stamp<=newest || !receiver.live() || master!=key) return;
        if (!receiver.show(packet)) return;
        newest=stamp;
        // Authenticate the acknowledgement against this exact datagram with a separate key.
        Cipher back=Cipher.getInstance("AES/GCM/NoPadding");
        back.init(Cipher.ENCRYPT_MODE,derive(key,"codexlight/ack/v1"));
        back.updateAAD(buf,0,12);
        byte[] contents=back.doFinal(receiver.acknowledgement().getBytes(StandardCharsets.US_ASCII));
        byte[] ack=new byte[12+contents.length];
        System.arraycopy(back.getIV(),0,ack,0,12);
        System.arraycopy(contents,0,ack,12,contents.length);
        s.send(new DatagramPacket(ack,ack.length,data.getAddress(),data.getPort()));
    }
    @Override public void run() {
        byte[] buf=new byte[640];
        while (!finished) {
            String ip=master!=null && receiver.live() ? address() : "-";
            if ("-".equals(ip)) {SystemClock.sleep(800);continue;}
            try (DatagramSocket s=new DatagramSocket(null)) {
                socket=s;
                s.bind(new InetSocketAddress(InetAddress.getByName(ip),PORT));
                s.setSoTimeout(1600);
                long checked=SystemClock.elapsedRealtime();
                while (!finished && master!=null && receiver.live()) {
                    try {
                        DatagramPacket data=new DatagramPacket(buf,buf.length);
                        s.receive(data);
                        receive(s,data,master);
                    } catch (SocketTimeoutException ignored) {
                        if (!ip.equals(address())) break;
                    } catch (IOException problem) { break; }
                    catch (Exception ignored) { /* no response to unauthenticated datagrams */ }
                    if (SystemClock.elapsedRealtime()-checked>12000) {
                        if (!ip.equals(address())) break;
                        checked=SystemClock.elapsedRealtime();
                    }
                }
            } catch (Exception e) {SystemClock.sleep(900);}
            finally {socket=null;}
        }
    }
    void stop(){finished=true;DatagramSocket s=socket;if(s!=null)s.close();}
}
