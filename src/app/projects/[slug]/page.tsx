import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpLeft, ArrowUpRight, Asterisk } from "lucide-react";
import { getProjectBySlug, getProjectReadme } from "@/lib/projects";
import { ProjectCoverTitle } from "@/components/ProjectCoverTitle";
import { ProjectReadme } from "@/components/ProjectReadme";
import { RetrievedAt } from "@/components/RetrievedAt";
import { safeExternalUrl } from "@/lib/utils";
import { projectImageUrl } from "@/lib/images";
import { profile } from "@/data/profile";

export const revalidate = 3600;
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { project } = await getProjectBySlug(slug);
  const title = project?.title || "Project not found";
  return {
    title,
    description: project?.shortDescription,
    // Replaces the layout's openGraph object as a whole, so repeat siteName.
    openGraph: {
      type: "website",
      siteName: profile.name,
      title: `${title} — ${profile.name}`,
      description: project?.shortDescription,
    },
  };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const { project, projects, sample, retrievedAt } =
    await getProjectBySlug(slug);
  if (!project) notFound();
  const position = projects.findIndex((item) => item.slug === slug);
  const previous =
    projects.length > 1
      ? projects[(position - 1 + projects.length) % projects.length]
      : null;
  const next =
    projects.length > 1 ? projects[(position + 1) % projects.length] : null;
  const projectUrl = safeExternalUrl(project.projectUrl);
  const repoUrl = safeExternalUrl(project.repoUrl);
  const thumbnail = projectImageUrl(project.thumbnailUrl);
  const readme = !sample && repoUrl ? await getProjectReadme(repoUrl) : null;
  const hasStory = Boolean(
    (readme && repoUrl) ||
    sample ||
    thumbnail ||
    project.description.trim() !== project.shortDescription.trim(),
  );
  return (
    <main id="main" className="page-shell project-detail-page">
      <div className="project-top-bar">
        <Link href="/" className="project-back">
          <ArrowLeft size={15} aria-hidden="true" /> Back to all work
        </Link>
        {(repoUrl || projectUrl) && (
          <div className="project-top-links">
            {projectUrl && projectUrl !== repoUrl && (
              <a
                className="text-link"
                href={projectUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View live project <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            )}
            {repoUrl && (
              <a
                className="text-link"
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View repository <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </div>
      {/* Without a preview image the cover card below carries the title. */}
      {thumbnail && (
        <div className="project-heading-row">
          <h1 className="page-heading">{project.title}</h1>
        </div>
      )}
      <div className="project-visual">
        {thumbnail ? (
          <Image
            src={thumbnail}
            alt={`${project.title} project preview`}
            fill
            sizes="(max-width: 600px) 89vw, 94vw"
            preload
          />
        ) : (
          <>
            {project.techStack.length > 0 && (
              <div className="tag-list project-visual-tags">
                {project.techStack.map((tech) => (
                  <span key={tech}>{tech}</span>
                ))}
              </div>
            )}
            <Asterisk
              className="project-visual-symbol"
              size={36}
              strokeWidth={1}
              aria-hidden="true"
            />
            <ProjectCoverTitle title={project.title} />
            {project.shortDescription ? (
              <p className="project-visual-description">
                {project.shortDescription}
              </p>
            ) : (
              <span className="project-visual-caption">
                {sample ? "A CONCEPT EXPLORATION" : "DESIGN & DEVELOPMENT"}
              </span>
            )}
            <span className="project-visual-number">
              {String(position + 1).padStart(2, "0")} /{" "}
              {String(projects.length).padStart(2, "0")}
            </span>
            {!sample && retrievedAt && <RetrievedAt iso={retrievedAt} />}
          </>
        )}
      </div>
      {thumbnail &&
        (project.shortDescription || project.techStack.length > 0) && (
          <div className="project-summary">
            {project.shortDescription && (
              <p className="page-lead">{project.shortDescription}</p>
            )}
            {project.techStack.length > 0 && (
              <div className="tag-list">
                {project.techStack.map((tech) => (
                  <span key={tech}>{tech}</span>
                ))}
              </div>
            )}
          </div>
        )}
      {hasStory && (
        <section className="project-story">
          {readme && repoUrl ? (
            <ProjectReadme html={readme} repositoryUrl={repoUrl} />
          ) : (
            project.description
              .split("\n\n")
              .map((paragraph, i) => <p key={i}>{paragraph}</p>)
          )}
          {sample && (
            <aside className="concept-note">
              This is a sample concept, included as editable portfolio content.
            </aside>
          )}
        </section>
      )}
      {previous && next && (
        <nav
          className="project-directions neu-card"
          aria-label="Project navigation"
        >
          <Link
            href={`/projects/${previous.slug}`}
            className="project-direction previous-project"
          >
            <ArrowUpLeft size={42} strokeWidth={1} aria-hidden="true" />
            <div>
              <span className="section-label">PREVIOUS DIRECTION</span>
              <h2>{previous.title}</h2>
            </div>
          </Link>
          <Link
            href={`/projects/${next.slug}`}
            className="project-direction next-project"
          >
            <div>
              <span className="section-label">NEXT DIRECTION</span>
              <h2>{next.title}</h2>
            </div>
            <ArrowUpRight size={42} strokeWidth={1} aria-hidden="true" />
          </Link>
        </nav>
      )}
    </main>
  );
}
