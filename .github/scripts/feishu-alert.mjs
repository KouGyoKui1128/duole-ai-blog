// Sends a red Feishu card when the deploy-static workflow fails (docs/design/share.md §3.3, §8).
//
// Node built-ins only, so it runs even when `npm ci` is the step that failed. Reads:
//   FEISHU_WEBHOOK_URL, FEISHU_WEBHOOK_SECRET  the same group bot as ai-daily (secret optional)
//   JOB_STATUS   job.status: failure | cancelled
//   STEPS_JSON   toJSON(steps): the outcome of every step that has an id
//   GITHUB_*     set by Actions: event, sha, run link
//
// This repository's Actions logs are public: print nothing but whether the card went out.
//
// Signature, as ai-daily's feishu.py (checked against Feishu's 自定义机器人使用指南): the string
// `${timestamp}\n${secret}` is the HMAC-SHA256 key, the message is empty, the digest is Base64.

import { createHmac } from "node:crypto";
import { pathToFileURL } from "node:url";

const WEEKDAYS = "一二三四五六日";

// Step ids in deploy-static.yml, in order, with what a failure there usually means.
export const STEP_LABELS = {
  test_alert: "测试告警（手动触发，故意失败）",
  fetch_share: "拉取 ai-daily 的好文（SHARE_CONTENT_TOKEN 失效或权限不对？）",
  place_share: "复制好文",
  fetch_favorites: "读取好文收藏（CLOUDFLARE_API_TOKEN 没有 D1 读取权限，或 SHARE_FAVORITES_DB_ID 不对？）",
  npm_ci: "安装依赖（npm ci）",
  build: "构建静态站（Render 后端没唤醒，或代码 / 好文格式有错？）",
  pages_project: "检查 Pages 项目（CLOUDFLARE_API_TOKEN 失效？）",
  deploy: "上传到 Cloudflare Pages（CLOUDFLARE_API_TOKEN 失效或 Cloudflare 故障？）",
};

const TRIGGERS = {
  push: "推送到 main",
  schedule: "每天凌晨的定时部署",
  workflow_dispatch: "手动运行",
  repository_dispatch: "ai-daily 的好文更新通知",
};

export function sign(timestamp, secret) {
  return createHmac("sha256", `${timestamp}\n${secret}`).update("").digest("base64");
}

// The run's date in Beijing time, as ai-daily labels its cards: 12月9日（周三）.
export function dayLabel(now) {
  const bj = new Date(now.getTime() + 8 * 3600 * 1000);
  return `${bj.getUTCMonth() + 1}月${bj.getUTCDate()}日（周${WEEKDAYS[(bj.getUTCDay() + 6) % 7]}）`;
}

export function failedStep(steps) {
  for (const id of Object.keys(STEP_LABELS)) {
    if (steps?.[id]?.outcome === "failure") return STEP_LABELS[id];
  }
  return null;
}

export function buildCard({ status, event, sha, runUrl, steps, now }) {
  const cancelled = status === "cancelled";
  const lines = [`**触发**：${TRIGGERS[event] ?? event}`];
  if (sha) lines.push(`**提交**：${sha.slice(0, 7)}`);
  if (cancelled) {
    lines.push("**原因**：运行被取消，多半是超过了 30 分钟的时限");
  } else {
    lines.push(`**失败的步骤**：${failedStep(steps) ?? "没有记录，请看运行日志"}`);
  }
  const note =
    event === "repository_dispatch"
      ? "这次好文更新还没上站，线上仍是上一次成功部署的版本。修好后在 Actions 里重跑 deploy-static。"
      : "线上仍是上一次成功部署的版本。修好后在 Actions 里重跑 deploy-static。";
  const elements = [
    { tag: "div", text: { tag: "lark_md", content: lines.join("\n") } },
    { tag: "note", elements: [{ tag: "plain_text", content: note }] },
  ];
  if (runUrl) {
    elements.push({
      tag: "action",
      actions: [
        { tag: "button", text: { tag: "plain_text", content: "查看运行日志" }, type: "danger", url: runUrl },
      ],
    });
  }
  return {
    config: { wide_screen_mode: true },
    header: {
      title: { tag: "plain_text", content: `⚠️ 博客部署${cancelled ? "被取消" : "失败"} · ${dayLabel(now)}` },
      template: "red",
    },
    elements,
  };
}

export async function send(url, card, secret, { now = () => Date.now(), post = fetch } = {}) {
  let body = { msg_type: "interactive", card };
  if (secret) {
    const ts = Math.floor(now() / 1000);
    body = { timestamp: String(ts), sign: sign(ts, secret), ...body };
  }
  const res = await post(url, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let code;
  try {
    code = JSON.parse(text).code;
  } catch {
    code = undefined;
  }
  if (!res.ok || code !== 0) {
    // Feishu's reply holds a code and a short message, never the webhook address.
    throw new Error(`Feishu refused the card: HTTP ${res.status} ${text.slice(0, 200)}`);
  }
}

async function main(env) {
  if (!env.FEISHU_WEBHOOK_URL) {
    console.log("::warning::FEISHU_WEBHOOK_URL is not set; no failure alert sent");
    return;
  }
  let steps = {};
  try {
    steps = JSON.parse(env.STEPS_JSON || "{}");
  } catch {
    steps = {};
  }
  const runUrl =
    env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID
      ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
      : null;
  const card = buildCard({
    status: env.JOB_STATUS,
    event: env.GITHUB_EVENT_NAME,
    sha: env.GITHUB_SHA,
    runUrl,
    steps,
    now: new Date(),
  });
  await send(env.FEISHU_WEBHOOK_URL, card, env.FEISHU_WEBHOOK_SECRET || "");
  console.log("Failure alert sent to Feishu");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.env).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
