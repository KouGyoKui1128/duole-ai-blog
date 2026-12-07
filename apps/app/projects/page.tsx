import type { Metadata } from "next"
import { Suspense } from "react"

import { ProjectListFromUrl, ProjectListView } from "@/components/blog/project-list-view"
import { Footer } from "@/components/layout/footer"
import { Header } from "@/components/layout/header"
import { getAllProjects } from "@/lib/content"
import { renderAtRequestTime } from "@/lib/public-api"

export const metadata: Metadata = { title: "项目" }

export default async function ProjectsPage() {
  await renderAtRequestTime()
  const projects = await getAllProjects()

  return (
    <>
      <Header />
      <main className="flex-1">
        <div className="page wrap">
          <header className="head">
            <h1 className="serif">项目</h1>
            <p>我做过的 AI 应用与开源作品</p>
          </header>

          {/* The built HTML holds the first page; the browser then applies ?page=. */}
          <Suspense fallback={<ProjectListView projects={projects} page={1} />}>
            <ProjectListFromUrl projects={projects} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  )
}
