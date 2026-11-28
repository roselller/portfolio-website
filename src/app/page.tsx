import Link from "next/link";
import { SignpostHero } from "@/components/SignpostHero";
import { getProjectCollection } from "@/lib/projects";
import { siteCopy } from "@/data/site-copy";
import { WorkExplorer } from "@/components/WorkExplorer";
import { getPosts } from "@/lib/photos";
import { toFolders } from "@/lib/photo-posts";
import { getWritings } from "@/lib/writing";

export const revalidate = 3600;

export default async function HomePage() {
  const [{ projects, sample }, writings, posts] = await Promise.all([
    getProjectCollection(),
    getWritings(),
    getPosts(),
  ]);
  const folders = toFolders(posts);
  // Only what the window shows goes to the browser, not the full text.
  const pieces = writings.map(({ slug, title, date, type }) => ({
    slug,
    title,
    date,
    type,
  }));
  return (
    <main id="main">
      <SignpostHero projects={projects} sample={sample} />
      {/* In the 3D view this window rises over the foot of the pole (CSS:
          .hero:not(.hero-list) + .photo-scene), so the signpost hides behind it. */}
      <WorkExplorer folders={folders} pieces={pieces} />
      <nav className="accessible-projects" aria-label="All projects">
        <h2>{siteCopy.hero.accessibleHeading}</h2>
        {projects.map((project) => (
          <Link key={project.slug} href={`/projects/${project.slug}`}>
            {project.title}
          </Link>
        ))}
      </nav>
    </main>
  );
}
