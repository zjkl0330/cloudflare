<script setup lang="ts">
/**
 * 更新弹窗：应用内下载 + 4 线程分片加速。
 *  - APK 里按钮直接下（native 插件 ApkUpdater），进度、速度、取消都在这一张卡里，下完拉起系统安装器；
 *  - 网页/PWA 或 API 没给资产直链时，退回「打开下载页」。
 * 文案只留一句（同签名覆盖安装），不再铺说明。
 */
import { computed, onBeforeUnmount, ref } from "vue";
import { assetMirrors, type UpdateInfo } from "../lib/version";
import { ApkUpdater, canInAppInstall, downloadApk, type UpdateProgress } from "../lib/updater";
import { bytes as fmtBytes } from "../lib/fmt";

const props = defineProps<{ info: UpdateInfo }>();
defineEmits<{ close: [] }>();

const fileName = computed(() => props.info.assetName || `cf-console-${props.info.version}.apk`);
const mirrors = computed(() => (props.info.assetUrl ? assetMirrors(props.info.assetUrl) : []));
const inApp = computed(() => canInAppInstall && mirrors.value.length > 0);

const phase = ref<"idle" | "downloading" | "done" | "error">("idle");
const got = ref(0);
const total = ref(props.info.assetSize || 0);
const bps = ref(0);
const parts = ref(0);
const err = ref("");
let cancelled = false;

const pct = computed(() => (total.value > 0 ? Math.min(100, Math.round((got.value / total.value) * 100)) : 0));
const sizeText = computed(() => (props.info.assetSize ? fmtBytes(props.info.assetSize) : ""));

async function start() {
  err.value = "";
  cancelled = false;
  phase.value = "downloading";
  got.value = 0;
  try {
    await downloadApk(
      mirrors.value,
      fileName.value,
      props.info.assetSize,
      (p: UpdateProgress) => {
        got.value = p.done;
        if (p.total) total.value = p.total;
        bps.value = p.bps;
        parts.value = p.parts;
      },
      () => cancelled,
    );
    phase.value = "done";
  } catch (e) {
    if (cancelled) return;
    phase.value = "error";
    err.value = String((e as Error)?.message || e);
  }
}

async function stop() {
  cancelled = true;
  phase.value = "idle";
  got.value = 0;
  try {
    await ApkUpdater.cancel();
  } catch {
    /* 插件没在跑就算了 */
  }
}

async function installNow() {
  err.value = "";
  try {
    const r = await ApkUpdater.install({ fileName: fileName.value });
    if (r?.needsPermission) err.value = "先在系统里允许「安装未知应用」，再点一次安装";
  } catch (e) {
    err.value = String((e as Error)?.message || e);
  }
}

// 关弹窗（稍后/遮罩）就掐掉后台下载：别让一个看不见的任务继续吃流量
onBeforeUnmount(() => {
  if (phase.value === "downloading") {
    cancelled = true;
    ApkUpdater.cancel().catch(() => {});
  }
});
</script>

<template>
  <div class="upd-mask" role="dialog" aria-modal="true" aria-label="发现新版本">
    <div class="upd">
      <h3>新版本 v{{ info.version }}</h3>

      <!-- APK：应用内下载 -->
      <template v-if="inApp">
        <p class="meta">
          <template v-if="phase === 'downloading'">
            {{ pct }}% · {{ fmtBytes(bps) }}/s · {{ fmtBytes(got) }}<template v-if="total"> / {{ fmtBytes(total) }}</template>
            <template v-if="parts > 1"> · {{ parts }} 线程</template>
          </template>
          <template v-else-if="phase === 'done'">已下载 · 同签名覆盖安装，数据不丢</template>
          <template v-else>{{ sizeText ? sizeText + " · " : "" }}同签名覆盖安装，数据不丢</template>
        </p>

        <div v-if="phase === 'downloading'" class="bar" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100">
          <i :style="{ width: pct + '%' }" />
        </div>

        <div class="btns">
          <button v-if="phase === 'idle'" class="primary" @click="start">下载并安装</button>
          <button v-else-if="phase === 'downloading'" class="ghost" @click="stop">取消</button>
          <button v-else-if="phase === 'done'" class="primary" @click="installNow">安装</button>
          <button v-else class="primary" @click="start">重试</button>
          <a v-if="phase === 'error'" class="ghost" :href="info.downloadUrl" target="_blank" rel="noopener">下载页</a>
          <a v-else class="ghost" :href="info.notesUrl" target="_blank" rel="noopener">更新说明</a>
        </div>
        <p v-if="err" class="err">{{ err }}</p>
      </template>

      <!-- 网页 / 没拿到资产直链：只能去下载页 -->
      <template v-else>
        <p class="meta">{{ sizeText ? sizeText + " · " : "" }}当前版本较旧，去下载页装最新 APK</p>
        <div class="btns">
          <a class="primary" :href="info.downloadUrl" target="_blank" rel="noopener">打开下载页</a>
          <a class="ghost" :href="info.notesUrl" target="_blank" rel="noopener">更新说明</a>
        </div>
      </template>

      <button class="later" @click="$emit('close')">稍后</button>
    </div>
  </div>
</template>

<style scoped>
.upd-mask { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: var(--scrim); padding: 20px; }
.upd { width: min(380px, 92vw); background: var(--bg-elev); border: 1px solid var(--line); border-radius: var(--r-lg);
  padding: 18px; box-shadow: var(--e-2); }
.upd h3 { margin: 0 0 6px; font-size: var(--t-md); font-weight: 600; letter-spacing: -.01em; }
.meta { margin: 0; font-size: var(--t-sm); color: var(--fg-2); font-family: var(--font-num); }
.bar { height: 6px; margin-top: 12px; border-radius: 99px; background: var(--panel-2); overflow: hidden; }
.bar i { display: block; height: 100%; background: var(--accent); border-radius: 99px; transition: width .2s linear; }
.btns { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.btns button, .btns a { display: inline-block; height: 38px; line-height: 36px; padding: 0 13px; border-radius: var(--r-sm);
  font-size: var(--t-sm); text-decoration: none; cursor: pointer; border: 1px solid transparent; }
.btns .primary { background: var(--accent); color: var(--on-accent); font-weight: 600; border-color: var(--accent); }
.btns .ghost { border: 1px solid var(--line); color: var(--fg-2); background: var(--panel-2); }
.err { margin: 10px 0 0; font-size: var(--t-2xs); color: var(--bad); }
.later { margin-top: 12px; background: none; border: 0; color: var(--muted); font-size: var(--t-2xs); cursor: pointer; text-decoration: underline; }

/* 手表圆屏：弹窗收窄，按钮铺满一行 */
html[data-watch="1"] .upd { width: min(300px, 86vw); padding: 14px; }
html[data-watch="1"] .upd h3 { font-size: var(--t-sm); }
html[data-watch="1"] .btns { flex-direction: column; }
html[data-watch="1"] .btns button, html[data-watch="1"] .btns a { width: 100%; text-align: center; }
</style>
