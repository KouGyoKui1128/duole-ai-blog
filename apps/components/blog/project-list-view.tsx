'use client'

import { useSearchParams } from "next/navigation"

import { ProjectCard } from "@/components/blog/project-card"
import { Pagination } from "@/components/ui/pagination"
import type { Project } from "@/lib/content"

const PAGE_SIZE = 10

/** Reads ?page= in the browser, so the list works as plain files on a CDN. */
export function ProjectListFromUrl({ projects }: { projects: Project[] }) {
  const page = Number.parseInt(useSearchParams().get("page") || "1", 10) || 1
  return <ProjectListView projects={projects} page={page} />
}

export function ProjectListView({ projects, page: requestedPage }: { projects: Project[]; page: number }) {
  const totalPages = Math.ceil(projects.length / PAGE_SIZE)
  const page = Math.min(Math.max(1, requestedPage), Math.max(totalPages, 1))
  const pageProjects = projects.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <>
      {projects.length === 0 ? (
        <div className="empty">
          <h2 className="serif">还没有项目</h2>
          <p>做好之后会放在这里。</p>
        </div>
      ) : (
        <div className="works">
          {pageProjects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}

      <div className="list-end">
        <Pagination page={page} totalPages={totalPages} createHref={(nextPage) => `/projects?page=${nextPage}`} />
      </div>
    </>
  )
}
