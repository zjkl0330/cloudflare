<script setup lang="ts">
/**
 * 每日额度（计算页顶部那块）。覆盖 Workers + KV + D1 这一账号免费档的**按日重置**额度。
 *
 * 每条额度的**用量来源不一样，必须分开标**（docs/09 §E16：没取到 ≠ 0，文档值 ≠ 接口值）：
 *  - Workers 请求数：**接口值**，网关在同一条 `/v1/workers/usage` 里并了 GraphQL 账号级
 *    `workersInvocationsAdaptive.sum.requests`（2026-10-11 实测，与 CF 控制台 Workers 分析页同源）。
 *  - Workers 可观测性事件：**接口值**，`observability/usage` 的 events。
 *  - KV 读 / KV 写删列 / D1 行读 / D1 行写：**用量取不到** —— 本机实测这些产品的每日用量
 *    没有任何接口暴露（GraphQL 无对应数据集、AE 系统数据集被 API 拒、D1 列表不返回 size），
 *    所以这里只列文档上限、用量写"接口不提供"，绝不编一个数或显示 0。
 *  - 所有上限（10 万 / 20 万 / …）：Cloudflare 免费套餐的**公开文档值**，接口不返回配额。
 */
import { computed, onMounted, ref, watch } from "vue";
import AsyncBlock from "../board/AsyncBlock.vue";
import BarList from "../BarList.vue";
import { api, GwError, type WorkersUsage } from "../../lib/api";
import { bytes, dt, num } from "../../lib/fmt";

/** 上限来源：developers.cloudflare.com/workers/platform/pricing（免费档，UTC 午夜重置）。接口不返回这些数。 */
const FREE = {
  requests: 100_000,
  events: 200_000,
};
/** ok=接口给了用量；failed=这次该取但没取到 */
type QuotaKind = "ok" | "failed";
interface QuotaRow { key: string; name: string; usage: number | null; limit: number; kind: QuotaKind; extra?: string }

const props = defineProps<{ /** 父屏「刷新」自增，用来带动这块重新取数 */ tick?: number }>();

const usage = ref<WorkersUsage | null>(null);
const err = ref<GwError | null>(null);
const loading = ref(false);
/** 订阅里的套餐标识：只读 ratePlanId，读失败和"没有"要分开 */
const plans = ref<string[] | null>(null);

async function load() {
  loading.value = true;
  err.value = null;
  try {
    const r = await api.workersUsage();
    usage.value = r.result ?? null;
  } catch (e) {
    err.value = e instanceof GwError ? e : new GwError("unknown", 0, null, String(e));
    usage.value = null;
  } finally {
    loading.value = false;
  }
}

/** 订阅那条是附属信息，坏了不该把整块拖成错误态 */
async function loadPlans() {
  try {
    const r = await api.subscriptions();
    const ids = (Array.isArray(r.result) ? r.result : []).map((s) => String(s?.plan ?? "")).filter(Boolean);
    plans.value = [...new Set(ids)];
  } catch {
    plans.value = null;
  }
}

onMounted(() => { load(); loadPlans(); });
watch(() => props.tick, () => { load(); loadPlans(); });

const events = computed(() => (typeof usage.value?.events === "number" ? usage.value.events : null));
const reqErrors = computed(() => (typeof usage.value?.reqErrors === "number" ? usage.value.reqErrors : null));

/** 两条每日额度：只保留接口真能给出用量的（KV / D1 没有任何用量接口，已整块删掉） */
const quotaRows = computed<QuotaRow[]>(() => {
  const u = usage.value;
  const reqNum = typeof u?.requests === "number" ? u.requests : null;
  const rows: QuotaRow[] = [
    { key: "requests", name: "Workers 请求数", usage: reqNum, limit: FREE.requests, kind: reqNum !== null ? "ok" : "failed", extra: u?.requestsErr || "" },
    { key: "events", name: "Workers 可观测性事件", usage: events.value, limit: FREE.events, kind: events.value !== null ? "ok" : "failed" },
  ];
  const score = (r: QuotaRow) => (r.usage === null ? -1 : r.usage / r.limit);
  return rows.sort((a, b) => score(b) - score(a));
});
const okRows = computed(() => quotaRows.value);
const VISIBLE_QUOTA = 1;
const showAllQuota = ref(false);
const shownOk = computed(() => (showAllQuota.value ? okRows.value : okRows.value.slice(0, VISIBLE_QUOTA)));
const restBytes = computed(() => (usage.value?.breakdown ?? []).reduce((s, r) => s + (r.eventSize ?? 0), 0));

/** 按 Worker 的事件分布：同样默认只显最多那条 */
const rows = computed(() =>
  [...(usage.value?.breakdown ?? [])]
    .filter((r) => r?.service)
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0)),
);
const VISIBLE_TOP = 1;
const showAll = ref(false);
/** 按 Worker 分布默认折叠：它只是额度的注解，不该跟主读数抢版面 */
const distOpen = ref(false);
const shownRows = computed(() => (showAll.value ? rows.value : rows.value.slice(0, VISIBLE_TOP)));
const barItems = computed(() => shownRows.value.map((r) => ({ label: r.service, value: r.count })));
const barMax = computed(() => Math.max(1, ...rows.value.map((r) => r.count ?? 0)));

const pct = (v: number, limit: number) => Math.min(100, Math.max(0, (v / limit) * 100));
/** 手表上把第一条额度画成一圈仪表：圆屏里直线进度条没有「表盘」的感觉 */
const RING_R = 50;
const RING_C = 2 * Math.PI * RING_R;
const primary = computed(() => quotaRows.value[0] ?? null);
const ringPct = computed(() => (primary.value ? pct(primary.value.usage ?? 0, primary.value.limit) : 0));
const ringOffset = computed(() => RING_C * (1 - ringPct.value / 100));
const calOpen = ref(false);
const windowLabel = computed(() => {
  const u = usage.value;
  if (!u?.from || !u?.to) return "";
  return `${dt(u.from)} → ${dt(u.to)}`;
});
</script>

<template>
  <div class="card quota-card">
    <div class="hd">
      <h3>每日额度</h3>
      <span class="small muted hmeta">
        <template v-if="plans === null">订阅没取到</template>
        <template v-else-if="!plans.length">没给套餐标识</template>
        <template v-else>{{ plans.join(" / ") }}</template>
      </span>
      <button type="button" class="cal" :aria-expanded="calOpen" @click="calOpen = !calOpen">{{ calOpen ? "收起" : "口径" }}</button>
    </div>

    <div class="cal-x" v-if="calOpen">
      <p>
        订阅
        <template v-if="plans === null">没取到</template>
        <template v-else-if="!plans.length">没给套餐标识</template>
        <template v-else>{{ plans.join(" / ") }}</template>
        <template v-if="windowLabel"> · 窗口 {{ windowLabel }}</template>
      </p>
      <p>这块列的是本账号免费档<b>按日（UTC 午夜）重置</b>的 Workers 额度。两条上限（10 万 / 20 万）都是 Cloudflare <b>公开文档值</b>，没有任何接口返回配额；能读到订阅时把套餐标在上面。</p>
      <p><b>Workers 请求数</b>来自网关在同一条 <code>/v1/workers/usage</code> 里并的 GraphQL 账号级数据集 <code>workersInvocationsAdaptive.sum.requests</code>（2026-10-11 实测，与 CF 控制台 Workers 分析页同源）。它是 Workers 口径，跟看板那个<b>站点（zone）HTTP 请求数</b>不是一回事，两块不能互相当分子。这条 best-effort：万一这次没取到，会退回"没取到"而不是 0。</p>
      <p><b>Workers 可观测性事件</b>来自 <code>observability/usage</code>，是<b>事件数</b>不是请求数；下面那条按 Worker 的分布同理。</p>
      <p>额度按 UTC 午夜重置，界面上的窗口时间是本地时间。</p>
    </div>

    <AsyncBlock :loading="loading && !usage" :err="err" :has="events !== null" empty-text="这个窗口里没有事件（不是没取到）" can-retry @retry="load">
      <!-- 手表：一条额度一整圈，读数在圆心，像仪表而不是缩小的手机卡片 -->
      <div v-if="primary" class="ringwrap">
        <div class="ringbox">
          <svg viewBox="0 0 120 120" class="ring" aria-hidden="true">
            <circle cx="60" cy="60" :r="RING_R" class="ring-bg" />
            <circle cx="60" cy="60" :r="RING_R" class="ring-fg" :stroke-dasharray="RING_C" :stroke-dashoffset="ringOffset" />
          </svg>
          <div class="ring-in">
            <b>{{ Math.round(ringPct) }}<small>%</small></b>
            <span>{{ primary.kind === "ok" ? primary.name : "没取到" }}</span>
          </div>
        </div>
        <div class="ring-meta">
          <template v-if="primary.kind === 'ok'">{{ num(primary.usage) }} / {{ num(primary.limit) }}</template>
          <template v-else>上限 {{ num(primary.limit) }} / 日</template>
        </div>
      </div>

      <!-- 每日额度：只留接口能给准的两条（Workers 请求数 / 可观测性事件） -->
      <div v-for="q in shownOk" :key="q.key" class="quota" :class="{ na: q.kind !== 'ok' }">
        <div class="qhead">
          <span class="qname">{{ q.name }}</span>
          <span v-if="q.kind === 'ok'" class="qnum">{{ num(q.usage) }}<span class="qlim"> / {{ num(q.limit) }}</span></span>
          <span v-else class="qnum miss">没取到<span class="qlim">（上限 {{ num(q.limit) }}/日）</span></span>
        </div>
        <div class="qbar">
          <div class="track"><span v-if="q.kind === 'ok'" class="fill" :style="{ width: pct(q.usage ?? 0, q.limit) + '%' }" /><span v-else class="fill none" /></div>
          <span v-if="q.kind === 'ok'" class="qmeta">{{ pct(q.usage ?? 0, q.limit).toFixed(2) }}%<span v-if="q.key === 'requests' && reqErrors !== null"> · 错误 {{ num(reqErrors) }}</span><span v-if="q.key === 'events'"> · {{ bytes(restBytes) }}</span></span>
          <span v-else class="qmeta">不是 0：这条这次没取到{{ q.extra ? "（" + q.extra + "）" : "" }}</span>
        </div>
      </div>
      <!-- 次要入口合并成一行；按 Worker 分布默认折叠，不跟主读数抢版面 -->
      <div v-if="okRows.length > VISIBLE_QUOTA || rows.length" class="qfoot">
        <button v-if="okRows.length > VISIBLE_QUOTA" type="button" class="fold fold-q" @click="showAllQuota = !showAllQuota">
          {{ showAllQuota ? "收起额度（只看最多那条）" : `展开可测额度（还有 ${okRows.length - VISIBLE_QUOTA} 条）` }}
        </button>
        <button v-if="rows.length" type="button" class="fold" @click="distOpen = !distOpen">
          按 Worker 分布（{{ rows.length }}）{{ distOpen ? "▾" : "▸" }}
        </button>
      </div>
      <div v-if="distOpen && rows.length" class="dist">
        <BarList :items="barItems" :format="num" :max="barMax" />
        <button v-if="rows.length > VISIBLE_TOP" type="button" class="fold" @click="showAll = !showAll">
          {{ showAll ? "收起（只看最多那条）" : `展开全部（还有 ${rows.length - VISIBLE_TOP} 条）` }}
        </button>
      </div>
    </AsyncBlock>
  </div>
</template>

<style scoped>
.hd { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.hd > h3 { margin-bottom: 0; flex: none; }
/* 订阅套餐放在标题右边，只占一行；口径键仍是最右的次级动作 */
.hmeta { margin-left: auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 口径键退成小号幽灵键，跟列表行里的次级动作同一档 */
.cal { background: none; border: 0; padding: 0; color: var(--muted); font: inherit; font-size: var(--t-2xs);
  text-decoration: underline; text-underline-offset: 2px; cursor: pointer; flex: none; }
.cal:hover { color: var(--brand-ink); }
.cal-x { margin-top: 8px; border: 1px solid var(--line-soft); background: var(--panel-2); border-radius: var(--r-sm);
  padding: 8px 10px; font-size: var(--t-xs); line-height: 1.6; color: var(--fg-2); }
.cal-x p { margin: 0 0 6px; }
.cal-x p:last-child { margin-bottom: 0; }
.quota { margin-top: 10px; }
.quota.na { opacity: .9; }
.qhead { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
.qname { font-size: var(--t-sm); font-weight: 600; }
.qnum { font-family: var(--font-num); font-variant-numeric: tabular-nums; font-size: var(--t-md); }
.qnum.miss { color: var(--muted); font-size: var(--t-sm); }
.qlim { color: var(--muted); font-size: var(--t-xs); margin-left: 4px; }
/* 进度条与百分比同一行：读数不再单独占一行 */
.qbar { display: flex; align-items: center; gap: 8px; margin-top: 5px; }
.track { flex: 1; height: 5px; background: var(--panel-2); border-radius: 3px; overflow: hidden; box-shadow: 0 0 0 1px var(--line-soft) inset; }
.fill { display: block; height: 100%; background: var(--accent); border-radius: 3px; }
.fill.none { width: 0; }
.qmeta { flex: none; font-size: var(--t-2xs); color: var(--muted); font-variant-numeric: tabular-nums; }
.dist { margin-top: 8px; }
.quota-card { padding-top: 11px; padding-bottom: 11px; }
.quota-card > .hd > h3 { font-size: var(--t-sm); }
.fold { align-self: flex-start; background: none; border: 0; padding: 0; color: var(--muted);
  font-size: var(--t-2xs); text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
.fold:hover { color: var(--accent); }
.qfoot { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-top: 8px; }
.qfoot .fold { margin-top: 0; }

/* ---------- 手表：额度仪表盘 ---------- */
.ringwrap { display: none; }
.ringbox { position: relative; width: 124px; height: 124px; }
.ring { display: block; width: 124px; height: 124px; transform: rotate(-90deg); }
.ring-bg { fill: none; stroke: var(--line); stroke-width: 7; }
.ring-fg { fill: none; stroke: var(--accent); stroke-width: 7; stroke-linecap: round; transition: stroke-dashoffset .45s ease; }
.ring-in {
  position: absolute; top: 0; right: 0; bottom: 0; left: 0; inset: 0;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
}
.ring-in b { font-family: var(--font-num); font-size: 27px; font-weight: 600; letter-spacing: -.03em; line-height: 1; font-variant-numeric: tabular-nums; }
.ring-in b small { font-size: 12px; margin-left: 1px; color: var(--muted); font-weight: 500; }
.ring-in span { max-width: 88px; text-align: center; font-size: 10px; line-height: 1.25; color: var(--muted); }
.ring-meta { font-family: var(--font-num); font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
html[data-watch="1"] .ringwrap { display: flex; flex-direction: column; align-items: center; gap: 4px; margin: 4px 0 8px; }
html[data-watch="1"] .quota, html[data-watch="1"] .fold-q { display: none; }
code { font-family: var(--font-num); }
</style>
