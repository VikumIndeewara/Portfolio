import { site } from "@/content/site";
import { Stagger, StaggerItem } from "@/components/ui/Reveal";
import ProjectCard from "@/components/ui/ProjectCard";
import SectionHeading from "@/components/ui/SectionHeading";

export default function Projects() {
  return (
    <section
      id="projects"
      data-section="Projects"
      aria-labelledby="projects-heading"
      className="relative mx-auto w-full max-w-6xl px-6 py-24 md:py-32"
    >
      <SectionHeading id="projects" title={site.projectsSection.heading} headingId="projects-heading" />

      <Stagger
        as="ul"
        stagger={0.12}
        className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
      >
        {site.projects.map((project, i) => (
          <StaggerItem as="li" key={project.slug} className="h-full">
            <ProjectCard project={project} index={i} />
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}
