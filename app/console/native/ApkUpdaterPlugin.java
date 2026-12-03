package __APP_PACKAGE__;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

/**
 * 应用内 APK 下载：Range 分片 × 4 线程 + 多加速域名回退，下完拉起系统安装器。
 *
 * 为什么要自己写而不是 DownloadManager：
 *  · DownloadManager 是单连接，GitHub / 加速域名在国内单流经常只有几十 KB/s；
 *  · 进度要画在应用内的弹窗里，DownloadManager 只给通知栏；
 *  · 加速域名可能不支持 Range 或中途挂掉，这里逐片换镜像重试。
 *
 * 协议：JS 调 download({urls,fileName,size}) 立刻返回，之后发 progress/done/failed 事件；
 * cancel() 断开所有连接；install() 走 FileProvider + ACTION_VIEW。
 */
@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {
  /** 分片数：4 片在手表/手机上都能吃满加速域名，再多容易被限速 */
  private static final int PARTS = 4;
  private static final int CONNECT_TIMEOUT = 15000;
  private static final int READ_TIMEOUT = 20000;
  private static final long MIN_MULTI = 4L * 1024 * 1024;

  private volatile Job running;

  @PluginMethod
  public void download(PluginCall call) {
    if (running != null) {
      call.reject("已经在下载了");
      return;
    }
    List<String> urls = new ArrayList<>();
    JSArray arr = call.getArray("urls");
    if (arr != null) {
      try {
        for (Object o : arr.toList()) {
          if (o != null) {
            String s = o.toString();
            if (s.startsWith("https://") && !urls.contains(s)) urls.add(s);
          }
        }
      } catch (Exception ignored) {
        /* 数组坏了就当没有，下面还有单条 url 兜底 */
      }
    }
    String single = call.getString("url");
    if (single != null && single.startsWith("https://") && !urls.contains(single)) urls.add(single);
    if (urls.isEmpty()) {
      call.reject("没有可用的下载地址");
      return;
    }

    String name = safeName(call.getString("fileName", "cf-console-update.apk"));
    Long size = call.getLong("size", 0L);
    Job job = new Job(urls, name, size == null ? 0L : size);
    running = job;
    job.start();

    JSObject ok = new JSObject();
    ok.put("started", true);
    call.resolve(ok);
  }

  @PluginMethod
  public void cancel(PluginCall call) {
    Job j = running;
    if (j != null) j.cancel();
    call.resolve();
  }

  @PluginMethod
  public void install(PluginCall call) {
    String name = safeName(call.getString("fileName", "cf-console-update.apk"));
    File apk = new File(dir(), name);
    if (!apk.exists() || apk.length() == 0) {
      call.reject("安装包还没下载好");
      return;
    }
    Context ctx = getContext();

    // Android 8+：没允许「安装未知应用」就先跳设置页，别直接抛一句看不懂的系统错误
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
      try {
        Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
        s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(s);
      } catch (Exception ignored) {
        /* 有的 ROM 没这个页面，让用户自己去设置里找 */
      }
      JSObject r = new JSObject();
      r.put("needsPermission", true);
      call.resolve(r);
      return;
    }

    try {
      Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
      Intent i = new Intent(Intent.ACTION_VIEW);
      i.setDataAndType(uri, "application/vnd.android.package-archive");
      i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
      ctx.startActivity(i);
      JSObject r = new JSObject();
      r.put("needsPermission", false);
      call.resolve(r);
    } catch (Exception e) {
      call.reject("打不开安装器：" + e.getMessage());
    }
  }

  /* ---------- 文件位置 ---------- */

  private File dir() {
    Context c = getContext();
    File d = c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
    if (d == null) d = new File(c.getFilesDir(), "apk");
    if (!d.exists()) {
      //noinspection ResultOfMethodCallIgnored
      d.mkdirs();
    }
    return d;
  }

  private static String safeName(String raw) {
    String n = raw == null ? "" : raw.replaceAll("[^A-Za-z0-9._-]", "_");
    if (n.length() < 5 || !n.endsWith(".apk")) n = "cf-console-update.apk";
    return n;
  }

  private static HttpURLConnection open(String u, String range) throws IOException {
    HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
    c.setInstanceFollowRedirects(true);
    c.setConnectTimeout(CONNECT_TIMEOUT);
    c.setReadTimeout(READ_TIMEOUT);
    // 让代理别压成 gzip：Content-Length / Range 才对得上
    c.setRequestProperty("Accept-Encoding", "identity");
    if (range != null) c.setRequestProperty("Range", range);
    return c;
  }

  private static long parseTotal(String contentRange) {
    if (contentRange == null) return -1;
    int slash = contentRange.lastIndexOf('/');
    if (slash < 0) return -1;
    try {
      return Long.parseLong(contentRange.substring(slash + 1).trim());
    } catch (Exception e) {
      return -1;
    }
  }

  private static long contentLength(HttpURLConnection c) {
    try {
      return Long.parseLong(String.valueOf(c.getHeaderField("Content-Length")).trim());
    } catch (Exception e) {
      return -1;
    }
  }

  /** 一个分片：负责 [start,end] 区间，got 是这个片自己的进度（重试时清零重写） */
  private final class Part {
    final long start;
    final long end;
    final AtomicLong got = new AtomicLong(0);
    volatile HttpURLConnection conn;

    Part(long start, long end) {
      this.start = start;
      this.end = end;
    }

    void abort() {
      HttpURLConnection c = conn;
      if (c != null) c.disconnect();
    }
  }

  private final class Job implements Runnable {
    final List<String> urls;
    final String name;
    final long expect;
    final File file;
    final AtomicBoolean stopped = new AtomicBoolean(false);
    final List<Part> parts = new ArrayList<>();

    volatile long total;
    volatile IOException failure;

    Job(List<String> urls, String name, long expect) {
      this.urls = urls;
      this.name = name;
      this.expect = expect;
      this.file = new File(dir(), name);
    }

    void start() {
      Thread t = new Thread(this, "apk-download");
      t.start();
    }

    void cancel() {
      stopped.set(true);
      synchronized (parts) {
        for (Part p : parts) p.abort();
      }
    }

    @Override
    public void run() {
      try {
        boolean ranged = probe();
        if (total <= 0) throw new IOException("服务器没给文件大小");
        if (expect > 0 && Math.abs(total - expect) > 4096) {
          throw new IOException("文件大小对不上（可能被代理改写），换条线路再试");
        }
        //noinspection ResultOfMethodCallIgnored
        file.delete();

        int n = ranged && total > MIN_MULTI ? PARTS : 1;
        Thread ticker = ticker();
        if (n == 1) {
          Part all = new Part(0, total - 1);
          parts.add(all);
          fetchWhole(all);
        } else {
          long chunk = (total + n - 1) / n;
          for (int i = 0; i < n; i++) {
            long s = i * chunk;
            long e = Math.min(total - 1, s + chunk - 1);
            if (s > e) break;
            parts.add(new Part(s, e));
          }
          List<Thread> ts = new ArrayList<>();
          for (Part p : parts) {
            Thread t = new Thread(() -> fetchRange(p), "apk-part");
            ts.add(t);
            t.start();
          }
          for (Thread t : ts) t.join();
        }
        ticker.interrupt();
        if (failure != null) throw failure;

        if (stopped.get()) throw new IOException("cancelled");
        if (file.length() != total) throw new IOException("下载不完整：" + file.length() + "/" + total);

        JSObject done = new JSObject();
        done.put("path", file.getAbsolutePath());
        done.put("bytes", (double) file.length());
        notifyListeners("done", done);
      } catch (Exception e) {
        String msg = e.getMessage() == null ? "下载失败" : e.getMessage();
        JSObject o = new JSObject();
        o.put("message", stopped.get() ? "cancelled" : msg);
        notifyListeners("failed", o);
      } finally {
        running = null;
      }
    }

    /** 探测总长度：优先找支持 Range 的镜像（能切片），都不支持就单流 */
    private boolean probe() throws IOException {
      IOException last = null;
      String plain = null;
      long plainTotal = 0;
      for (String u : urls) {
        HttpURLConnection c = null;
        try {
          c = open(u, "bytes=0-0");
          int code = c.getResponseCode();
          if (code == 206) {
            long t = parseTotal(c.getHeaderField("Content-Range"));
            if (t > 0) {
              total = t;
              // 这条镜像支持 Range：排到最前，分片先打它，其他镜像只做重试兜底
              urls.remove(u);
              urls.add(0, u);
              return true;
            }
          } else if (code == 200) {
            long t = contentLength(c);
            if (t > 0 && plain == null) {
              plain = u;
              plainTotal = t;
            }
          }
          last = new IOException("HTTP " + code);
        } catch (IOException e) {
          last = e;
        } finally {
          if (c != null) c.disconnect();
        }
      }
      if (plain != null) {
        total = plainTotal;
        urls.remove(plain);
        urls.add(0, plain);
        return false;
      }
      throw last != null ? last : new IOException("连不上下载地址");
    }

    private Thread ticker() {
      Thread t = new Thread(() -> {
        long lastDone = 0;
        long lastAt = System.currentTimeMillis();
        while (!stopped.get()) {
          try {
            Thread.sleep(300);
          } catch (InterruptedException e) {
            return;
          }
          long done = 0;
          int n;
          synchronized (parts) {
            n = parts.size();
            for (Part p : parts) done += p.got.get();
          }
          long now = System.currentTimeMillis();
          long dt = Math.max(1, now - lastAt);
          long bps = (done - lastDone) * 1000 / dt;
          lastDone = done;
          lastAt = now;
          JSObject o = new JSObject();
          o.put("done", (double) done);
          o.put("total", (double) total);
          o.put("bps", (double) bps);
          o.put("parts", n);
          notifyListeners("progress", o);
        }
      }, "apk-progress");
      t.start();
      return t;
    }

    /** 分片下载：206 才写；失败换下一个镜像，最多把镜像列表走两遍 */
    private void fetchRange(Part p) {
      IOException last = null;
      for (int attempt = 0; attempt < urls.size() * 2 && !stopped.get(); attempt++) {
        String u = urls.get(attempt % urls.size());
        HttpURLConnection c = null;
        RandomAccessFile raf = null;
        try {
          c = open(u, "bytes=" + p.start + "-" + p.end);
          p.conn = c;
          int code = c.getResponseCode();
          if (code != 206) throw new IOException("HTTP " + code);
          raf = new RandomAccessFile(file, "rw");
          raf.seek(p.start);
          p.got.set(0);
          InputStream in = c.getInputStream();
          byte[] buf = new byte[64 * 1024];
          long pos = p.start;
          int n;
          while (pos <= p.end && (n = in.read(buf)) > 0) {
            if (stopped.get()) throw new IOException("cancelled");
            int w = (int) Math.min(n, p.end - pos + 1);
            raf.write(buf, 0, w);
            pos += w;
            p.got.addAndGet(w);
          }
          if (pos > p.end) return;
          throw new IOException("连接提前结束");
        } catch (IOException e) {
          if (stopped.get()) return;
          last = e;
          p.got.set(0);
        } finally {
          p.conn = null;
          if (raf != null) {
            try {
              raf.close();
            } catch (IOException ignored) {
              /* 关闭失败不影响结果 */
            }
          }
          if (c != null) c.disconnect();
        }
      }
      if (!stopped.get()) {
        failure = last != null ? last : new IOException("分片下载失败");
      }
    }

    /** 单流下载（镜像不支持 Range 时） */
    private void fetchWhole(Part p) throws IOException {
      IOException last = null;
      for (int attempt = 0; attempt < urls.size(); attempt++) {
        String u = urls.get(attempt);
        HttpURLConnection c = null;
        FileOutputStream out = null;
        try {
          c = open(u, null);
          p.conn = c;
          int code = c.getResponseCode();
          if (code != 200 && code != 206) throw new IOException("HTTP " + code);
          out = new FileOutputStream(file);
          p.got.set(0);
          InputStream in = c.getInputStream();
          byte[] buf = new byte[64 * 1024];
          int n;
          while ((n = in.read(buf)) > 0) {
            if (stopped.get()) throw new IOException("cancelled");
            out.write(buf, 0, n);
            p.got.addAndGet(n);
          }
          return;
        } catch (IOException e) {
          last = e;
        } finally {
          p.conn = null;
          if (out != null) {
            try {
              out.close();
            } catch (IOException ignored) {
              /* 关闭失败不影响结果 */
            }
          }
          if (c != null) c.disconnect();
        }
      }
      throw last != null ? last : new IOException("下载失败");
    }
  }
}
