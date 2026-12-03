/**
 * 应用内 APK 下载（原生插件 ApkUpdater，见 android/.../ApkUpdaterPlugin.java）。
 *
 * 为什么要原生：WebView 里 `<a download>` 和 blob 下载都不会落到系统安装器上，
 * 以前只能开浏览器下载页。插件里做「Range 分片 × 多线程 + 多加速域名回退」，
 * 下完直接拉起系统安装器 —— 全程不出应用。
 *
 * 网页/PWA 没有安装能力：canInAppInstall 为 false，界面继续给下载页链接。
 */
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export interface UpdateProgress {
  /** 已下载字节 */
  done: number;
  /** 总字节（0 = 服务器还没给） */
  total: number;
  /** 估算速度，字节/秒 */
  bps: number;
  /** 实际开了几个分片（1 = 单流） */
  parts: number;
}

interface ApkUpdaterPlugin {
  /** 开始下载；进度/完成/失败都走事件 */
  download(o: { urls: string[]; fileName: string; size?: number }): Promise<{ started: boolean }>;
  /** 拉起系统安装器；needsPermission=true 表示已跳到「允许安装未知应用」设置页 */
  install(o: { fileName: string }): Promise<{ needsPermission: boolean }>;
  cancel(): Promise<void>;
  addListener(e: string, cb: (p: never) => void): Promise<PluginListenerHandle>;
}

export const ApkUpdater = registerPlugin<ApkUpdaterPlugin>("ApkUpdater");

/** 只有 Android APK 能应用内下载安装 */
export const canInAppInstall = Capacitor.getPlatform() === "android";

/**
 * 下载一个 APK：合并 progress/done/failed 三个事件成一次 Promise。
 * 失败或取消都 reject；取消由调用方先调 ApkUpdater.cancel()，这里翻译成 "cancelled"。
 */
export async function downloadApk(
  urls: string[],
  fileName: string,
  size: number | undefined,
  onProgress: (p: UpdateProgress) => void,
  isCancelled: () => boolean,
): Promise<void> {
  const handles: PluginListenerHandle[] = [];
  let settle: { resolve: () => void; reject: (e: Error) => void } | null = null;
  const finished = new Promise<void>((resolve, reject) => {
    settle = { resolve, reject };
  });
  try {
    handles.push(
      await ApkUpdater.addListener("progress", ((p: UpdateProgress) => onProgress(p)) as (p: never) => void),
    );
    handles.push(await ApkUpdater.addListener("done", (() => settle?.resolve()) as (p: never) => void));
    handles.push(
      await ApkUpdater.addListener("failed", ((p: { message?: string }) => {
        settle?.reject(new Error(isCancelled() ? "cancelled" : p?.message || "下载失败"));
      }) as (p: never) => void),
    );
    await ApkUpdater.download({ urls, fileName, size });
    await finished;
  } finally {
    for (const h of handles) h.remove().catch(() => {});
  }
}
