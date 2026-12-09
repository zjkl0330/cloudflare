<script setup lang="ts">
/**
 * 关于页（结构对齐 ghx 的关于页）：先品牌与作者（信任），再功能（能力），
 * 最后免责与官方渠道（边界）。文案同时镜像到 site/ 的静态官网。
 */
import { onMounted } from "vue";
import Icon from "../components/Icon.vue";
import { setPageSub } from "../lib/bus";
import { APP_VERSION } from "../lib/version";
import avatar827 from "../assets/avatars/827802685.webp";
import avatarZjkl from "../assets/avatars/zjkl0330.webp";

const SITE = "https://zjkl0330.github.io/cloudflare/";
const REPO = "https://github.com/zjkl0330/cloudflare";
const ISSUES = REPO + "/issues";
const LICENSE = "Apache-2.0";

/** 头像按作者 id 取；加人时只改这一处和下面的 AUTHORS */
const AVATAR: Record<string, string> = {
  "827802685": avatar827,
  zjkl0330: avatarZjkl,
};

const AUTHORS = [
  {
    id: "827802685",
    name: "827802685",
    role: "原作者",
    handle: "QQ 827802685",
    note: "CF 控制台最初由他起头：网关、令牌保险箱与各屏数据链路的骨架。",
    href: null as string | null,
  },
  {
    id: "zjkl0330",
    name: "zjkl0330",
    role: "现在的维护者",
    handle: "@zjkl0330",
    note: "接手后继续维护：APK 直连、应用内更新、手表圆屏/方屏适配与官网。",
    href: "https://github.com/zjkl0330",
  },
];

const FEATURE_GROUPS = [
  {
    title: "账号与安全",
    icon: "account",
    items: [
      { title: "多账号工作区", text: "一个账号一把令牌，可切换、可合并查看；合并视图只读。" },
      { title: "令牌保险箱", text: "令牌 AES-256-GCM 加密只存本机，明文只在请求瞬间出现在内存。" },
      { title: "应用内更新", text: "安装包走加速线路、分片下载，同签名覆盖安装，数据不丢。" },
    ],
  },
  {
    title: "域名与网络",
    icon: "globe",
    items: [
      { title: "站点与 DNS", text: "站点列表、DNS 记录增删改，逐条回显确认。" },
      { title: "缓存与 WAF", text: "按 URL / 标签清缓存，查看 WAF 规则与站点状态。" },
      { title: "多账号合并", text: "多个账号的流量与站点概览直接相加查看，缺哪块会如实说明。" },
    ],
  },
  {
    title: "计算与发布",
    icon: "compute",
    items: [
      { title: "Workers", text: "版本、部署历史、自定义域名与今日用量。" },
      { title: "Pages", text: "项目、部署记录、回滚与重试。" },
      { title: "写操作闸门", text: "本机总开关默认关闭，批量动作逐条回执。" },
    ],
  },
  {
    title: "数据与安全",
    icon: "shield",
    items: [
      { title: "D1 / KV / R2", text: "三块存储的概览与常用操作，D1 支持只读 SQL。" },
      { title: "流量看板", text: "请求、带宽、缓存命中、状态码与国家分布。" },
      { title: "Zero Trust", text: "Access 应用、组与策略，只读查看。" },
    ],
  },
];

const DISCLAIMERS = [
  ["这不是 Cloudflare 官方产品。", "本项目与 Cloudflare, Inc. 没有隶属、合作或背书关系；Cloudflare 名称与相关徽标归 Cloudflare, Inc. 所有。"],
  ["令牌由你自己保管。", "APK 没有网关：令牌以 AES-256-GCM 密文存在本机；设备丢失、被他人解锁或截图，都可能泄露，异常请立刻到 Cloudflare 撤销令牌。"],
  ["写操作不可撤销。", "改 DNS、清缓存、回滚部署、删版本本体，按下去就是真的改了你自己的账号；写操作默认关闭。"],
  ["第三方依赖随时会变。", "Cloudflare API、GitHub Releases 与各路加速站都不由本项目控制，改接口、限流、关停都会让对应功能失效，不承诺可用性。"],
  ["请合规使用。", "遵守 Cloudflare 服务条款与所在地法律，不要拿它做攻击、刷量或抓取他人数据这类事情。"],
];

onMounted(() => setPageSub(`v${APP_VERSION} · 无网关 · 无遥测`));
</script>

<template>
  <div class="ab">
    <div class="card ab-brand">
      <img class="ab-tile" src="/icon.svg" alt="CF 控制台图标" width="52" height="52" />
      <div class="ab-brand-main">
        <div class="ab-name">
          CF 控制台<span class="ab-ver">v{{ APP_VERSION }}</span>
        </div>
        <div class="ab-tag">Android / PWA / 手表上的 Cloudflare 本地控制台</div>
      </div>
    </div>

    <p class="ab-lede">
      不套网页壳，直接调 Cloudflare API —— 令牌只存在本机，手机、浏览器和手表共用同一个包。
    </p>

    <div class="ab-chips">
      <span>Android</span>
      <span>手表圆屏 / 方屏</span>
      <span>PWA</span>
      <span>{{ LICENSE }} 许可</span>
    </div>

    <div class="ab-sec">作者</div>
    <div class="ab-authors">
      <div v-for="a in AUTHORS" :key="a.id" class="card ab-author">
        <img class="ab-ava" :src="AVATAR[a.id]" :alt="a.name + ' 的头像'" width="46" height="46" />
        <div class="ab-a-main">
          <div class="ab-a-top">
            <b>{{ a.name }}</b>
            <span class="ab-role">{{ a.role }}</span>
          </div>
          <div class="ab-a-handle">{{ a.handle }}</div>
          <div class="ab-a-note">{{ a.note }}</div>
          <a v-if="a.href" class="ab-a-link" :href="a.href" target="_blank" rel="noreferrer">
            <Icon name="link" :size="11" />GitHub
          </a>
        </div>
      </div>
    </div>

    <div class="ab-sec">功能</div>
    <div class="ab-feats">
      <div v-for="g in FEATURE_GROUPS" :key="g.title" class="card ab-feat">
        <div class="ab-feat-head">
          <span class="ab-feat-ic"><Icon :name="g.icon" :size="15" /></span>
          <b>{{ g.title }}</b>
        </div>
        <ul class="ab-feat-list">
          <li v-for="it in g.items" :key="it.title">
            <b>{{ it.title }}</b>
            <span>{{ it.text }}</span>
          </li>
        </ul>
      </div>
    </div>

    <div class="ab-sec">免责声明</div>
    <div class="card ab-legal">
      <ul>
        <li v-for="[lead, text] in DISCLAIMERS" :key="lead">
          <b>{{ lead }}</b>{{ text }}
        </li>
      </ul>
      <p class="ab-hint">代码按 {{ LICENSE }} 协议「原样」提供，不附带任何明示或默示担保。</p>
    </div>

    <div class="ab-sec">官方渠道</div>
    <div class="card ab-links">
      <a class="ab-linkrow" :href="SITE" target="_blank" rel="noreferrer">
        <span><b>官方网站</b><i>zjkl0330.github.io/cloudflare</i></span>
        <Icon name="globe" :size="14" />
      </a>
      <a class="ab-linkrow" :href="REPO" target="_blank" rel="noreferrer">
        <span><b>源码仓库</b><i>zjkl0330/cloudflare</i></span>
        <Icon name="link" :size="13" />
      </a>
      <a class="ab-linkrow" :href="ISSUES" target="_blank" rel="noreferrer">
        <span><b>问题反馈</b><i>装不上、用不了、想要的功能，都提到这里</i></span>
        <Icon name="link" :size="13" />
      </a>
      <p class="ab-hint">官网只有一页静态说明，不放统计脚本、不收任何数据；安装包一律从 GitHub Releases 取。</p>
    </div>

    <p class="ab-foot">
      CF 控制台 v{{ APP_VERSION }} · {{ LICENSE }}<br />
      本机应用，没有中转服务器；令牌、设置、缓存都只存在这台设备上。
    </p>
  </div>
</template>

<style scoped>
.ab { display: flex; flex-direction: column; gap: 8px; }
.ab .card { margin-bottom: 0; }

.ab-brand { display: flex; align-items: center; gap: 12px; }
.ab-tile {
  flex: none; width: 52px; height: 52px; border-radius: 13px;
  border: 1px solid var(--line-soft); background: #fff; object-fit: contain;
}
.ab-brand-main { min-width: 0; }
.ab-name { display: flex; align-items: center; gap: 8px; font-size: var(--t-lg); font-weight: 600; letter-spacing: -.01em; }
.ab-ver {
  padding: 1px 7px; border-radius: var(--r-pill);
  font-family: var(--font-num); font-size: var(--t-2xs); font-weight: 500;
  color: var(--muted); background: var(--panel-2);
}
.ab-tag { margin-top: 2px; font-size: var(--t-xs); color: var(--muted); }

.ab-lede { margin: 2px 2px 0; font-size: var(--t-sm); line-height: 1.6; color: var(--fg-2); }
.ab-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 2px; }
.ab-chips span {
  padding: 2px 9px; border-radius: var(--r-pill);
  border: 1px solid var(--line); background: var(--bg-2);
  font-size: var(--t-2xs); color: var(--muted);
}

.ab-sec { margin: 10px 2px -2px; font-size: var(--t-2xs); font-weight: 600; letter-spacing: .02em; color: var(--muted); }

.ab-authors { display: flex; flex-direction: column; gap: 8px; margin-top: 6px; }
.ab-author { display: flex; gap: 11px; align-items: flex-start; }
.ab-ava { flex: none; width: 46px; height: 46px; border-radius: 50%; object-fit: cover; border: 1px solid var(--line-soft); background: var(--panel-2); }
.ab-a-main { min-width: 0; flex: 1; }
.ab-a-top { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.ab-a-top b { font-size: var(--t-sm); font-weight: 600; }
.ab-role {
  padding: 1px 7px; border-radius: var(--r-pill);
  font-size: 10.5px; font-weight: 600;
  color: var(--brand-ink); background: rgb(var(--accent-rgb) / .12);
  border: 1px solid rgb(var(--accent-rgb) / .25);
}
.ab-a-handle { margin-top: 1px; font-family: var(--font-num); font-size: var(--t-2xs); color: var(--muted); }
.ab-a-note { margin-top: 3px; font-size: var(--t-xs); line-height: 1.55; color: var(--muted); }
.ab-a-link {
  display: inline-flex; align-items: center; gap: 4px; margin-top: 5px;
  font-size: var(--t-2xs); color: var(--brand-ink);
}

.ab-feats { display: flex; flex-direction: column; gap: 8px; margin-top: 6px; }
.ab-feat-head { display: flex; align-items: center; gap: 8px; }
.ab-feat-head b { font-size: var(--t-sm); font-weight: 600; }
.ab-feat-ic {
  width: 26px; height: 26px; border-radius: 8px; flex: none;
  display: grid; place-items: center;
  color: var(--brand-ink); background: rgb(var(--accent-rgb) / .12);
}
.ab-feat-list { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 7px; }
.ab-feat-list li { display: flex; flex-direction: column; gap: 1px; }
.ab-feat-list b { font-size: var(--t-xs); font-weight: 600; }
.ab-feat-list span { font-size: var(--t-xs); line-height: 1.55; color: var(--muted); }

.ab-legal ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.ab-legal li { font-size: var(--t-xs); line-height: 1.6; color: var(--muted); }
.ab-legal li b { display: block; color: var(--fg); font-weight: 600; }
.ab-hint { margin: 10px 0 0; font-size: var(--t-2xs); line-height: 1.55; color: var(--muted); }

.ab-links { display: flex; flex-direction: column; gap: 2px; }
.ab-linkrow {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 8px 2px; color: var(--fg);
}
.ab-linkrow + .ab-linkrow { border-top: 1px solid var(--line-soft); }
.ab-linkrow span { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.ab-linkrow b { font-size: var(--t-xs); font-weight: 600; }
.ab-linkrow i { font-style: normal; font-size: var(--t-2xs); color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ab-linkrow svg { flex: none; color: var(--muted); }

.ab-foot { margin: 10px 2px 6px; text-align: center; font-size: var(--t-2xs); line-height: 1.6; color: var(--muted); }

/* 手表：品牌卡压成一行（图标 + 名称 + 版本），标语让位给内容；作者头像小一档 */
html[data-watch="1"] .ab-brand { gap: 9px; }
html[data-watch="1"] .ab-tile { width: 34px; height: 34px; border-radius: 9px; }
html[data-watch="1"] .ab-tag { display: none; }
html[data-watch="1"] .ab-name { font-size: 15px; gap: 6px; white-space: nowrap; }
html[data-watch="1"] .ab-ver { font-size: 10px; padding: 0 5px; }
html[data-watch="1"] .ab-author { gap: 8px; }
html[data-watch="1"] .ab-ava { width: 38px; height: 38px; }
html[data-watch="1"] .ab-a-link { display: none; }
html[data-watch="1"] .ab-lede { font-size: var(--t-xs); }
</style>
