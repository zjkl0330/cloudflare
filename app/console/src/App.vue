<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useGatewayStore } from "./stores/gateway";
import { gwHealth, isNativeApp } from "./lib/api";
import { checkUpdate, type UpdateInfo } from "./lib/version";
import { initGlassBar } from "./lib/glassBar";
import UpdateDialog from "./components/UpdateDialog.vue";
import QuickIndex from "./components/QuickIndex.vue";
import Icon from "./components/Icon.vue";
import { acctState, labelOf, renameAccount, type CfAccount } from "./lib/accounts";
import { agg, aggAccounts, aggReady, aggSkipped } from "./lib/aggregate";
import { pageSub, reloading, reloadTick, requestReload, setPageSub } from "./lib/bus";

const route = useRoute();
const nav = useRouter();
const gw = useGatewayStore();
/**
 * 顶栏账号胶囊读的是 store 里的 config，而切号/合并后退出走的是 lib/config 的 saveConfig
 * （focusAccount 只写本机配置，拿不到 store 上下文）。不在这里补一次重读，
 * 就会出现"数据已经切到 B、顶栏还写着 A"。刷新总线一响就同步一次，代价只是读一遍 localStorage。
 */
watch(reloadTick, () => gw.reload());
/** APK 直连模式：没有网关，进门条件就是"保险箱里有至少一把 CF 令牌" */
const native = isNativeApp();

/* ---------- 冷启动两件静默事：识别展示部署 + 检查更新 ---------- */
/** 发现新版本 → 弹 UpdateDialog（加速/直连双下载）；检查失败就当没有，不弹错误打扰人 */
const updateInfo = ref<UpdateInfo | null>(null);
/** 有更新时先只出一条通知条；点「查看」才弹原来的下载面板（启动不再被模态框挡住） */
const showUpdate = ref(false);
onMounted(async () => {
  nextTick(() => initGlassBar());
  // 展示部署探测：/health 报 demo=true 就免配置出数（失败静默，下次再试）
  if (!native && !gw.demo && !gw.configured) {
    try {
      const h = await gwHealth("");
      if (h?.demo) gw.setDemo(true);
    } catch { /* 未登录（demo 门重定向）或没网：保持原状 */ }
  }
  // 静默检查更新：任何模式都查，出错不出声 —— 更新提示不该打扰正常使用
  try {
    const u = await checkUpdate();
    if (u) updateInfo.value = u;
  } catch { /* 静默 */ }
});

/**
 * 底栏 5 个键，顺序是他 10-11 点的：域名 / 计算 / 看板（正中）/ 数据库（D1+KV+R2 一屏三段）/ Zero Trust。
 * 设置不占底栏一条，是顶栏**右上角**的齿轮（同一轮里他从左上角改到右上角的）。
 */
const tabs = [
  { key: "domains", label: "域名", to: "/domains", icon: "globe" },
  { key: "compute", label: "计算", to: "/compute", icon: "compute" },
  { key: "board", label: "看板", to: "/board", icon: "board" },
  { key: "database", label: "数据库", to: "/database", icon: "disc" },
  { key: "zt", label: "Zero Trust", to: "/zero-trust", icon: "shield" },
];

const activeTab = computed(() => String(route.meta.tab ?? "board"));
/** 底栏滑动胶囊的位置：按 tabs 顺序取当前一级页签的下标 */
const activeIndex = computed(() => {
  const i = tabs.findIndex((t) => t.key === activeTab.value);
  return i < 0 ? 0 : i;
});
const title = computed(() => String(route.meta.title ?? "CF 控制台"));
/** 副题兜底：各屏数据回来后会用自己的口径（「3 个站点」）覆盖 */
const SUBTITLES: Record<string, string> = {
  domains: "站点与 DNS",
  compute: "Workers 与 Pages",
  board: "账号流量",
  database: "D1 / KV / R2",
  zt: "Cloudflare Access",
  settings: "账号、外观与本机",
};
const subtitle = computed(() => pageSub.value || (isRoot.value ? SUBTITLES[activeTab.value] || "" : ""));
/** 一级页签：底栏只在这五屏出现；详情页走路由栈（顶部返回），不再压底栏 */
const ROOT_NAMES = new Set(["domains", "compute", "board", "database", "zero-trust"]);
const isRoot = computed(() => ROOT_NAMES.has(String(route.name ?? "")));
watch(() => route.fullPath, () => {
  setPageSub("");
  nextTick(() => initGlassBar());
});

/* ---------- 手表（Wear OS / Android 11，圆屏与方屏共用） ----------
 * 两个方向都不超过 520px 就按手表处理：隐藏底栏，顶栏只留返回 + 屏名 + 菜单；
 * 左右滑按底栏顺序切一级页，详情页右滑返回；菜单是全屏可点的入口清单。 */
const watchMode = ref(false);
function syncWatch() {
  const w = window.innerWidth, h = window.innerHeight;
  watchMode.value = Math.max(w, h) <= 520;
  document.documentElement.dataset.watch = watchMode.value ? "1" : "0";
  if (!watchMode.value) navOpen.value = false;
  /* 圆屏几何：屏幕是个直径 d 的圆，离顶边 y 处能用的宽度只有弦宽 2√(d·y−y²)。
   * 把内容左右边和标题最大宽按弦宽算成 px，CSS 直接读变量 ——
   * 比写死 48px 内缩靠谱，换任何表径都自动成立。 */
  const d = Math.min(w, h);
  const chord = (y: number) => 2 * Math.sqrt(Math.max(0, d * y - y * y));
  const side = Math.round((d - chord(56)) / 2);   // 正文从顶栏(44)+12 处开始
  const edge = Math.round((d - chord(18)) / 2);   // 顶栏按钮行在 y=18..44
  const titleW = Math.round(chord(18) - 60);      // 中间留给标题的宽度（两侧让出按钮）
  const st = document.documentElement.style;
  st.setProperty("--round-side", `${Math.max(4, side)}px`);
  st.setProperty("--round-edge", `${Math.max(10, edge)}px`);
  st.setProperty("--round-title-w", `${Math.max(56, titleW)}px`);
}
const navOpen = ref(false);
function goTab(to: string) { navOpen.value = false; nav.push(to); }
function watchAction(kind: "reload" | "index" | "settings") {
  navOpen.value = false;
  if (kind === "reload") requestReload();
  else if (kind === "index") indexOpen.value = true;
  else if (activeTab.value !== "settings") nav.push("/settings");
}
let sx = 0, sy = 0, swiping = false, swipedAt = 0;
/** 这些控件自己要吃横向手势（输入、分段、下拉、横滑列表、地图/弹层），不参与翻页。
 *  按钮/链接**不排除**：手表上整屏几乎都是可点的行，排除按钮等于整屏都不能翻页；
 *  划动后那一下 click 由 onClickCapture 拦掉，点按（位移不够）照常生效。 */
const NO_SWIPE = "input,textarea,select,.seg,.seg-b,.dchips,.cfind,.preview,.zdd,.sheet,.dialog,.jn,.dials,.tblwrap,.mapwrap,.wm-scrim,[role=menu]";
function onTouchStart(e: TouchEvent) {
  if (!watchMode.value || e.touches.length !== 1) { swiping = false; return; }
  const t = e.target as Element | null;
  if (t && t.closest(NO_SWIPE)) { swiping = false; return; }
  const p = e.touches[0];
  sx = p.clientX; sy = p.clientY; swiping = true;
}
function onTouchEnd(e: TouchEvent) {
  if (!swiping) return;
  swiping = false;
  const t = e.changedTouches[0];
  if (!t) return;
  const dx = t.clientX - sx, dy = t.clientY - sy;
  if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
  swipedAt = Date.now();
  // 划动之后浏览器还会补一个 click：拦掉它，避免"翻页顺手把下面那行点开"
  if (!isRoot.value) { if (dx > 0) goBack(); return; }
  const i = tabs.findIndex((x) => x.key === activeTab.value);
  if (i < 0) return;
  if (dx < 0 && i < tabs.length - 1) nav.push(tabs[i + 1].to);
  else if (dx > 0 && i > 0) nav.push(tabs[i - 1].to);
}
function onClickCapture(e: MouseEvent) {
  if (Date.now() - swipedAt < 350) { e.stopPropagation(); e.preventDefault(); }
}
syncWatch();
onMounted(() => window.addEventListener("resize", syncWatch));
onUnmounted(() => window.removeEventListener("resize", syncWatch));
/** 详情页返回：有历史就退，深链进来没有历史就回它所属的一级页签 */
function goBack() {
  const home = tabs.find((t) => t.key === activeTab.value)?.to ?? "/board";
  if (window.history.state?.back) nav.back();
  else nav.push(home);
}
/** 设置齿轮是开关：不在设置页就进，已经在设置页就返回上一页（看板/详情页原路返回） */
function toggleSettings() {
  if (activeTab.value === "settings") nav.back();
  else nav.push("/settings");
}

const needSetup = computed(() => !gw.configured && activeTab.value !== "settings");

/**
 * 顶栏账号胶囊（2026-10-25）：多账号是这个 App 的核心能力，但切换原来埋在设置页第 6 张卡里。
 * 只有直连模式（APK）才有"账号"这回事 —— 网页模式的身份是网关设备令牌，没有账号可切。
 * 切换动作仍走 gw.save（配置落本机），切完请求一次全局刷新：缓存键含 account，不会串数据，
 * 但屏上仍是旧账号的数值，得让各屏自己重取。
 */
const showWho = computed(() => native && acctState.list.length > 0);
const whoLabel = computed(() => {
  if (agg.on) return `合并 ${aggAccounts().length} 账号`;
  const hit = acctState.list.find((a) => a.id === gw.config.account);
  if (hit) return labelOf(hit);
  return acctState.list.length ? "选择账号" : "未配账号";
});
const whoOpen = ref(false);
/** 功能索引：底栏 5 个键之外的能力都在这里可搜可跳 */
const indexOpen = ref(false);
function pickWho(a: CfAccount) {
  whoOpen.value = false;
  const wasAgg = agg.on;
  agg.on = false;
  if (a.id === gw.config.account) {
    if (wasAgg) requestReload(); // 只是从合并视图退回单账号，数还得重取
    return;
  }
  gw.save({ account: a.id, accountName: labelOf(a) });
  requestReload();
}
function goManage() {
  whoOpen.value = false;
  nav.push("/settings");
}

/* ---------- 合并视图（只读）：入口在账号下拉，至少两个账号才出现 ---------- */
function toggleAgg() {
  whoOpen.value = false;
  agg.on = !agg.on;
  requestReload(); // 各屏 watch(reloadTick) 自己决定取数与切换视图
}

/* ---------- 下拉内联改名：只改本机显示名，令牌与账号 id 一律不动 ---------- */
const renaming = ref("");
const aliasDraft = ref("");
const renameErr = ref("");
function beginRename(a: CfAccount) {
  renaming.value = a.id;
  aliasDraft.value = a.alias || "";
  renameErr.value = "";
}
function cancelRename() {
  renaming.value = "";
  aliasDraft.value = "";
  renameErr.value = "";
}
async function saveRename(a: CfAccount) {
  try {
    const list = await renameAccount(a.id, aliasDraft.value);
    const cur = list.find((x) => x.id === a.id);
    // 改的是当前账号时，顶栏配置里那份显示名一起跟上（缓存键只看 id，不影响取数）
    if (cur && gw.config.account === a.id) gw.save({ account: cur.id, accountName: labelOf(cur) });
    cancelRename();
  } catch (e) {
    renameErr.value = String((e as Error)?.message || e);
  }
}

/**
 * 顶栏现在三件：屏名 / 账号胶囊（仅直连）/ 刷新 / 设置。它们都是"设备与这一屏"的控制，
 * 不是数据口径，所以放顶栏；网关地址与账号详情仍在设置屏（10-11 他点的：设置挪右上角，
 * 右上角原来那条塞进设置里）。地址三级回落的判断在 SettingsView 里用同一个 baseSource() 算。
 */
</script>

<template>
  <div
    class="shell" :class="{ detail: !isRoot }"
    @touchstart.passive="onTouchStart" @touchend="onTouchEnd" @click.capture="onClickCapture"
  >
    <header class="topbar">
      <button v-if="!isRoot" class="back" title="返回" aria-label="返回" @click="goBack">
        <Icon name="back" :size="15" />
      </button>
      <div class="brand">
        <span v-if="isRoot" class="logo-mark"><Icon name="cloud" :size="17" /></span>
        <span class="brand-tx">
          <b>{{ title }}</b>
          <small v-if="subtitle">{{ subtitle }}</small>
        </span>
        <span v-if="!gw.configured" class="dot off" />
      </div>
      <!-- 顶栏三件套（2026-10-25）：账号胶囊（仅直连）/ 刷新当前屏 / 设置。
           各自只做一件事，原来散在各屏右上角的 6 个「刷新」键收进这里。 -->
      <div class="tb-act">
        <button
          v-if="watchMode" class="cfg watch-menu-btn" :class="{ on: navOpen }"
          title="主导航" aria-label="主导航" :aria-expanded="navOpen" @click="navOpen = !navOpen"
        >
          <Icon name="menu" :size="16" />
        </button>
        <template v-else>
          <button
            v-if="showWho" class="who" :class="{ on: whoOpen }" :title="'当前账号：' + whoLabel + '（点开切换）'"
            :aria-expanded="whoOpen" @click="whoOpen = !whoOpen"
          >
            <Icon name="account" :size="12" />
            <span class="who-t">{{ whoLabel }}</span>
            <Icon name="chevron" :size="9" />
          </button>
          <button class="tbtn" :class="{ spin: reloading }" :disabled="reloading" title="刷新当前屏" aria-label="刷新当前屏" @click="requestReload">
            <Icon name="refresh" :size="14" />
          </button>
          <button class="tbtn" title="功能索引（能去哪）" aria-label="功能索引" @click="indexOpen = true">
            <Icon name="search" :size="14" />
          </button>
          <button class="cfg" :class="{ on: activeTab === 'settings' }" :title="activeTab === 'settings' ? '返回' : '设置'" aria-label="设置" @click="toggleSettings"><Icon name="settings" :size="14" /></button>
        </template>
      </div>

      <!-- 账号下拉：每行 = 一个账号（别名优先），底部一条去设置管理。
           下面那层透明遮罩负责"点空白处关掉"——比 document 监听省事，也不会漏掉 iframe 之外的点击。 -->
      <div v-if="whoOpen" class="who-scrim" @click="whoOpen = false" />
      <div v-if="whoOpen" class="who-pop" role="menu">
        <div
          v-for="a in acctState.list" :key="a.id" class="who-row"
          :class="{ on: a.id === gw.config.account && !agg.on }"
        >
          <template v-if="renaming === a.id">
            <input
              v-model="aliasDraft" class="who-edit" :placeholder="a.name || '本地显示名'"
              spellcheck="false" autocomplete="off"
              @keydown.enter.prevent="saveRename(a)" @keydown.esc.prevent="cancelRename"
            />
            <button class="who-save" @click="saveRename(a)">存</button>
            <button class="who-x" @click="cancelRename">撤</button>
          </template>
          <template v-else>
            <button class="who-item" role="menuitem" @click="pickWho(a)">
              <span class="who-n">{{ labelOf(a) }}</span>
              <span class="who-id">{{ a.id.slice(0, 8) }}…</span>
            </button>
            <button class="who-pen" :title="'重命名「' + labelOf(a) + '」（只改本机显示名）'" @click.stop="beginRename(a)">改</button>
          </template>
        </div>
        <p v-if="renameErr" class="who-err">{{ renameErr }}</p>
        <!-- 合并视图（只读）：一次性把两个以上账号的数据加起来看；切换/写操作仍回单账号 -->
        <button v-if="aggReady()" class="who-agg" :class="{ on: agg.on }" role="menuitem" @click="toggleAgg">
          {{ agg.on ? "退出合并视图" : `合并全部账号（${aggAccounts().length} 个 · 只读）` }}
        </button>
        <p v-if="aggReady() && !agg.on && aggSkipped().length" class="who-note">
          网页模式下 OAuth 账号拿不到令牌，合并时跳过 {{ aggSkipped().length }} 个。
        </p>
        <button class="who-more" role="menuitem" @click="goManage">管理账号与令牌</button>
      </div>
    </header>

    <div v-if="updateInfo && !showUpdate" class="updatebar">
      <Icon name="refresh" :size="13" />
      <span>新版本 <b>v{{ updateInfo.version }}</b> 可用</span>
      <button class="ub-open" @click="showUpdate = true">查看</button>
      <button class="ub-x" aria-label="关闭更新提示" @click="updateInfo = null">×</button>
    </div>

    <main class="body">
      <div v-if="needSetup" class="gate">
        <template v-if="native">
          <p>还没有添加 Cloudflare 账号。</p>
          <p class="muted">APK 是直连模式（不经过网关）：去「设置」粘一把 Cloudflare API Token，验证通过就能用。</p>
        </template>
        <template v-else>
          <p>还没有填网关设备令牌。</p>
          <p class="muted">开发期直接 <code>npm run dev</code>（网关 8788）就能用，令牌在 <code>app/gateway/.device-token</code> 里。</p>
        </template>
        <button class="primary" @click="nav.push('/settings')">去设置</button>
      </div>
      <RouterView v-else />
    </main>

    <UpdateDialog v-if="updateInfo && showUpdate" :info="updateInfo" @close="showUpdate = false" />
    <QuickIndex v-if="indexOpen" @close="indexOpen = false" />

    <!-- 底栏玻璃：压暗层与胶囊同 inset / 同高 / 同圆角，超出圆角就成「糊方框套胶囊」。
         pointer-events:none，只负责把背后的正文压下去。 -->
    <div v-if="isRoot && !watchMode" class="glass-backdrop" aria-hidden="true" />

    <!-- 手表主导航：菜单全屏铺开，条目按圆屏内切圆留边，点空白关闭 -->
    <div v-if="watchMode && navOpen" class="wm-scrim" @click.self="navOpen = false">
      <div class="wm" role="menu" aria-label="主导航">
        <button
          v-for="t in tabs" :key="t.key" class="wm-item" :class="{ on: activeTab === t.key }"
          role="menuitem" @click="goTab(t.to)"
        >
          <Icon :name="t.icon" :size="16" />
          <span>{{ t.label }}</span>
          <span v-if="activeTab === t.key" class="wm-dot" aria-hidden="true" />
        </button>
        <div class="wm-sep" />
        <button class="wm-item" role="menuitem" @click="watchAction('reload')"><Icon name="refresh" :size="16" /><span>刷新当前屏</span></button>
        <button class="wm-item" role="menuitem" @click="watchAction('index')"><Icon name="search" :size="16" /><span>功能索引</span></button>
        <button class="wm-item" role="menuitem" @click="watchAction('settings')"><Icon name="settings" :size="16" /><span>设置</span></button>
        <button v-if="showWho" class="wm-item" role="menuitem" @click="navOpen = false; whoOpen = true">
          <Icon name="account" :size="16" /><span>账号 · {{ whoLabel }}</span>
        </button>
      </div>
    </div>

    <nav v-if="isRoot" class="tabbar" aria-label="主导航">
      <!-- 滑动胶囊：位置由当前一级页签下标决定；桌面左栏/手表不显示 -->
      <span class="tab-ind" :style="`--i:${activeIndex}`" aria-hidden="true" />
      <!-- 桌面档底栏转成左栏后，栏顶要有个名字压阵（不然五个键孤零零贴在浏览器边上）。
           手机档 display:none，不占网格格，所以底栏那 5 列的判定一个字没动。 -->
      <span class="rail-brand">
        <span class="logo-mark sm"><Icon name="cloud" :size="15" /></span>
        CF 控制台
      </span>
      <button
        v-for="t in tabs"
        :key="t.key"
        class="tab"
        :class="{ on: activeTab === t.key }"
        :aria-current="activeTab === t.key ? 'page' : undefined"
        @click="nav.push(t.to)"
      >
        <Icon class="ico" :name="t.icon" :size="17" />
        <span>{{ t.label }}</span>
      </button>
    </nav>
  </div>
</template>
