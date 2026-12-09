<script setup lang="ts">
/**
 * 关于页：作者、功能介绍、免责声明、官方网站。
 * 内容同时镜像到 site/ 下的静态页（GitHub Pages），改文案时两边一起改。
 */
import { onMounted } from "vue";
import Icon from "../components/Icon.vue";
import { setPageSub } from "../lib/bus";
import { APP_VERSION } from "../lib/version";

const SITE = "https://zjkl0330.github.io/cloudflare/";
const REPO = "https://github.com/zjkl0330/cloudflare";

const AUTHORS = [
  {
    id: "827802685",
    name: "827802685",
    role: "原项目作者",
    initials: "82",
    url: "https://github.com/827802685",
  },
  {
    id: "zjkl0330",
    name: "zjkl0330",
    role: "当前维护 · 界面与手表适配",
    initials: "ZJ",
    url: "https://github.com/zjkl0330",
  },
];

const FEATURES = [
  ["域名与 DNS", "站点列表、DNS 记录增删改、缓存清理"],
  ["计算", "Workers / Pages 项目、部署、回滚与灰度"],
  ["看板", "请求、带宽、缓存、状态码与国家分布"],
  ["数据库", "D1 / KV / R2 的概览与常用操作"],
  ["Zero Trust", "Access 应用、策略与身份源"],
  ["本机与手表", "令牌加密只存本机、应用内更新、圆屏/方屏自适应"],
];

const DISCLAIMERS = [
  "本项目是第三方开源客户端，与 Cloudflare 官方无隶属关系，也不代表 Cloudflare 的立场。",
  "所有操作直接作用于你自己的 Cloudflare 账号：写操作默认关闭，开启后请逐次确认再执行。",
  "因使用本应用造成的配置变更、服务中断、数据或费用损失，作者不承担任何责任。",
  "API 令牌只保存在本机；请妥善保管设备与令牌，不要发给不可信的人或环境。",
];

onMounted(() => setPageSub("作者 · 功能 · 免责声明"));
</script>

<template>
  <div class="ab">
    <div class="card ab-hero">
      <div class="ab-mark"><Icon name="cloud" :size="22" /></div>
      <div class="ab-hero-tx">
        <h1>CF 控制台</h1>
        <p class="muted small">Cloudflare 第三方控制台 · 直连 API / PWA / 手表</p>
        <span class="ab-ver">v{{ APP_VERSION }}</span>
      </div>
    </div>

    <div class="card">
      <h3>开发作者</h3>
      <div class="ab-authors">
        <div v-for="a in AUTHORS" :key="a.id" class="ab-author">
          <!-- 头像占位：拿到作者本人的头像图后，把 .ab-ava 换成 <img :src="..." alt=""> -->
          <div class="ab-ava" :data-id="a.id">{{ a.initials }}</div>
          <div class="ab-who">
            <b>{{ a.name }}</b>
            <span class="small muted">{{ a.role }}</span>
          </div>
          <a class="chip" :href="a.url" target="_blank" rel="noreferrer">GitHub</a>
        </div>
      </div>
    </div>

    <div class="card">
      <h3>功能介绍</h3>
      <ul class="ab-feat">
        <li v-for="[k, v] in FEATURES" :key="k">
          <b>{{ k }}</b><span>{{ v }}</span>
        </li>
      </ul>
    </div>

    <div class="card">
      <h3>免责声明</h3>
      <ul class="ab-disc">
        <li v-for="(t, i) in DISCLAIMERS" :key="i">{{ t }}</li>
      </ul>
    </div>

    <div class="card">
      <h3>官方网站</h3>
      <p class="small muted">功能介绍、免责声明与下载入口都放在官网；源码、Issue 在 GitHub。</p>
      <div class="row" style="margin-top: 10px">
        <a class="chip" :href="SITE" target="_blank" rel="noreferrer">官方网站</a>
        <a class="chip" :href="REPO" target="_blank" rel="noreferrer">源码仓库</a>
        <a class="chip" :href="REPO + '/releases'" target="_blank" rel="noreferrer">下载与更新</a>
      </div>
    </div>

    <p class="ab-foot small muted">Apache-2.0 · 非 Cloudflare 官方产品</p>
  </div>
</template>

<style scoped>
.ab { display: flex; flex-direction: column; gap: 10px; }
.ab .card { margin-bottom: 0; }

.ab-hero { display: flex; align-items: center; gap: 12px; }
.ab-mark {
  flex: none; width: 42px; height: 42px; border-radius: 12px;
  display: grid; place-items: center;
  color: var(--on-accent); background: var(--accent);
}
.ab-hero-tx { min-width: 0; }
.ab-hero h1 { margin: 0 0 2px; font-size: var(--t-lg); font-weight: 600; letter-spacing: -.01em; }
.ab-hero p { margin: 0 0 4px; }
.ab-ver {
  display: inline-block; padding: 1px 7px; border-radius: var(--r-pill);
  font-family: var(--font-num); font-size: var(--t-2xs);
  color: var(--muted); background: var(--panel-2);
}

.ab-authors { display: flex; flex-direction: column; gap: 8px; }
.ab-author { display: flex; align-items: center; gap: 10px; min-width: 0; }
.ab-ava {
  flex: none; width: 36px; height: 36px; border-radius: 50%;
  display: grid; place-items: center;
  font-family: var(--font-num); font-size: 13px; font-weight: 600;
  color: var(--brand-ink); background: rgb(var(--accent-rgb) / .12);
  border: 1px solid rgb(var(--accent-rgb) / .3);
}
.ab-who { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.ab-who b { font-size: var(--t-sm); font-weight: 600; }
.ab-who span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.ab-feat { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 7px; }
.ab-feat li { display: flex; gap: 8px; font-size: var(--t-xs); line-height: 1.5; }
.ab-feat b { flex: none; min-width: 68px; color: var(--fg); font-weight: 600; }
.ab-feat span { color: var(--muted); }

.ab-disc { margin: 0; padding-left: 17px; display: flex; flex-direction: column; gap: 6px; }
.ab-disc li { font-size: var(--t-xs); line-height: 1.55; color: var(--muted); }

.ab-foot { text-align: center; margin: 2px 0 6px; }

/* 手表上作者行会挤：GitHub 单链先收掉（页面底部已有仓库/官网入口），名字与角色优先 */
html[data-watch="1"] .ab-author .chip { display: none; }
html[data-watch="1"] .ab-hero { gap: 10px; }
html[data-watch="1"] .ab-hero p { display: none; }
html[data-watch="1"] .ab-mark { width: 32px; height: 32px; border-radius: 9px; }
html[data-watch="1"] .ab-hero h1 { font-size: var(--t-md); }
html[data-watch="1"] .ab-feat b { min-width: 56px; }
</style>
