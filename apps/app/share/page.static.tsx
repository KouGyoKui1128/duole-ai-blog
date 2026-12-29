import type { Metadata } from "next"

import { Footer } from "@/components/layout/footer"
import { Header } from "@/components/layout/header"
import { ArticleCount, OwnerStatus } from "@/components/share/favorites"
import { ShareList } from "@/components/share/share-list"
import { formatShareDay, getShareLibrary, groupByBatch, SHARE_TAGS } from "@/lib/share"

export const metadata: Metadata = { title: "好文共享" }

function nextBatchDay(latest: string): string | null {
  const date = new Date(`${latest}T12:00:00+08:00`)
  date.setDate(date.getDate() + 3)
  return formatShareDay(date.toISOString())
}

export default async function SharePage() {
  const { articles, isSample } = await getShareLibrary()
  const batches = groupByBatch(articles)
  const latest = batches[0]?.date ?? null

  return (
    <>
      <Header />
      <main className="sh-lp">
        <section className="wrap sh-ph">
          <h1 className="serif">好文共享</h1>
          <p className="sh-intro">每 3 天自动收录一批 AI 技术好文，英文文章附中文全文翻译。</p>
          <p className="sh-stats">
            共 <ArticleCount ids={articles.map((article) => article.id)} /> 篇 · {latest ? `最近更新 ${formatShareDay(latest)} · 下一批预计 ${nextBatchDay(latest)} · ` : ""}保留最近 6 个月，收藏的永久保留
            <OwnerStatus />
          </p>
          {isSample ? (
            <p className="sh-sample">
              现在显示的是示例数据：作者、机构和链接都是虚构的，用来检查页面。ai-daily 产出第一批好文后，这里会自动换成真实文章。
            </p>
          ) : null}
        </section>
        <ShareList batches={batches} tags={SHARE_TAGS} />
        <section className="sh-cline">
          <div className="wrap sh-cli">
            <p>本栏目文章转载自外部网站，每篇都附有原文链接；如果你是作者并希望删除，请联系博主。</p>
            <p className="sh-mono">版权归原作者所有，仅供个人学习</p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
