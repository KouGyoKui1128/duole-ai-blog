// Run with: node --test .github/scripts/feishu-alert.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCard, dayLabel, failedStep, send, sign } from "./feishu-alert.mjs";

test("sign matches ai-daily's feishu.sign", () => {
  // Value from ai_daily.feishu.sign(1700000000, "test-secret").
  assert.equal(sign(1700000000, "test-secret"), "mbm4Y4oluIPQ00qlBIhX8vAZ0EKv3nw0LuTb91jPL84=");
});

test("dayLabel uses Beijing time", () => {
  // 2026-12-09 19:23 UTC is 03:23 on Thursday 12-10 in Beijing.
  assert.equal(dayLabel(new Date("2026-12-09T19:23:00Z")), "12月10日（周四）");
  assert.equal(dayLabel(new Date("2026-12-09T01:00:00Z")), "12月9日（周三）");
});

test("failedStep names the first failed step and ignores skipped ones", () => {
  const steps = {
    fetch_share: { outcome: "success" },
    npm_ci: { outcome: "success" },
    build: { outcome: "failure" },
    deploy: { outcome: "skipped" },
  };
  assert.match(failedStep(steps), /^构建静态站/);
  assert.equal(failedStep({}), null);
});

test("card for a failed dispatch deploy", () => {
  const card = buildCard({
    status: "failure",
    event: "repository_dispatch",
    sha: "d9f91ba0123456789",
    runUrl: "https://github.com/o/r/actions/runs/1",
    steps: { deploy: { outcome: "failure" } },
    now: new Date("2026-12-09T05:00:00Z"),
  });
  assert.equal(card.header.template, "red");
  assert.equal(card.header.title.content, "⚠️ 博客部署失败 · 12月9日（周三）");
  const body = card.elements[0].text.content;
  assert.match(body, /ai-daily 的好文更新通知/);
  assert.match(body, /d9f91ba\b/);
  assert.doesNotMatch(body, /d9f91ba0/);
  assert.match(body, /上传到 Cloudflare Pages/);
  assert.match(card.elements[1].elements[0].content, /好文更新还没上站/);
  assert.equal(card.elements[2].actions[0].url, "https://github.com/o/r/actions/runs/1");
});

test("card for a cancelled run", () => {
  const card = buildCard({ status: "cancelled", event: "schedule", steps: {}, now: new Date() });
  assert.match(card.header.title.content, /被取消/);
  assert.match(card.elements[0].text.content, /30 分钟/);
  assert.equal(card.elements.length, 2); // no run link, no button
});

function fakePost(reply, status = 200) {
  const calls = [];
  const post = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return { ok: status === 200, status, text: async () => JSON.stringify(reply) };
  };
  return { post, calls };
}

test("send signs the request when there is a secret", async () => {
  const { post, calls } = fakePost({ code: 0, msg: "success" });
  await send("https://hook", { x: 1 }, "test-secret", { now: () => 1700000000_000, post });
  assert.deepEqual(calls[0].body, {
    timestamp: "1700000000",
    sign: "mbm4Y4oluIPQ00qlBIhX8vAZ0EKv3nw0LuTb91jPL84=",
    msg_type: "interactive",
    card: { x: 1 },
  });
});

test("send without a secret sends no signature", async () => {
  const { post, calls } = fakePost({ code: 0 });
  await send("https://hook", { x: 1 }, "", { post });
  assert.deepEqual(Object.keys(calls[0].body), ["msg_type", "card"]);
});

test("send throws when Feishu refuses", async () => {
  const { post } = fakePost({ code: 19021, msg: "sign match fail or timestamp is not within one hour from current time" });
  await assert.rejects(send("https://hook", {}, "s", { post }), /19021/);
  const bad = fakePost({}, 500);
  await assert.rejects(send("https://hook", {}, "", { post: bad.post }), /HTTP 500/);
});
