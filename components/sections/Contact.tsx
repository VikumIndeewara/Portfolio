import type { ReactNode } from "react";
import { site } from "@/content/site";
import Reveal, { Stagger, StaggerItem } from "@/components/ui/Reveal";
import SectionHeading from "@/components/ui/SectionHeading";
import GridBackdrop from "@/components/ui/GridBackdrop";
import { DownloadIcon, GitHubIcon, LinkedInIcon, MailIcon } from "@/components/ui/Icons";

const BUTTON_CLASS =
  "inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-5 py-3 font-mono text-sm text-text transition-colors hover:border-accent/60 hover:text-accent";

interface ExternalButtonProps {
  href: string;
  label: string;
  ariaLabel: string;
  icon: ReactNode;
  download?: boolean;
  /** Marks the button as a build-tour cursor target (renders data-tour-target=""). */
  tourTarget?: boolean;
}

function ExternalButton({ href, label, ariaLabel, icon, download, tourTarget }: ExternalButtonProps) {
  return (
    <a
      href={href}
      aria-label={ariaLabel}
      data-tour-target={tourTarget ? "" : undefined}
      className={BUTTON_CLASS}
      {...(download
        ? { download: true }
        : { target: "_blank", rel: "noopener noreferrer" })}
    >
      {icon}
      {label}
    </a>
  );
}

export default function Contact() {
  const { contact, email, linkedin, github, cvUrl, name, a11y } = site;

  return (
    <section
      id="contact"
      data-section="Contact"
      aria-labelledby="contact-heading"
      className="relative overflow-hidden border-t border-border py-24 md:py-32"
    >
      <GridBackdrop />
      <div className="relative mx-auto w-full max-w-6xl px-6">
        <SectionHeading
          id="contact"
          title={contact.title}
          headingId="contact-heading"
          variant="display"
        />

        <Reveal delay={0.15}>
          <p className="mt-6 max-w-xl text-lg text-muted md:text-xl">{contact.invitation}</p>
        </Reveal>

        <Reveal delay={0.25}>
          <a
            href={`mailto:${email}`}
            aria-label={a11y.emailLink(name, email)}
            className="group mt-10 inline-flex max-w-full items-center gap-3 break-all text-xl font-semibold text-text transition-colors hover:text-accent sm:text-4xl md:text-5xl"
          >
            <MailIcon className="h-6 w-6 shrink-0 text-accent sm:h-9 sm:w-9" />
            <span className="bg-linear-to-r from-accent to-accent bg-[length:0%_2px] bg-left-bottom bg-no-repeat pb-1 transition-[background-size] duration-500 group-hover:bg-[length:100%_2px] motion-reduce:transition-none">
              {email}
            </span>
          </a>
        </Reveal>

        <Stagger delay={0.35} stagger={0.1} className="mt-10 flex flex-wrap gap-3">
          <StaggerItem>
            <ExternalButton
              href={linkedin}
              label={contact.linkLabels.linkedin}
              ariaLabel={`${a11y.profileLink(name, contact.linkLabels.linkedin)} ${a11y.newTabSuffix}`}
              icon={<LinkedInIcon className="h-4 w-4" />}
            />
          </StaggerItem>
          <StaggerItem>
            <ExternalButton
              href={github}
              label={contact.linkLabels.github}
              ariaLabel={`${a11y.profileLink(name, contact.linkLabels.github)} ${a11y.newTabSuffix}`}
              icon={<GitHubIcon className="h-4 w-4" />}
            />
          </StaggerItem>
          {cvUrl && (
            <StaggerItem>
              <ExternalButton
                href={cvUrl}
                label={contact.linkLabels.cv}
                ariaLabel={a11y.cvLink(contact.linkLabels.cv, name)}
                icon={<DownloadIcon className="h-4 w-4" />}
                download
                tourTarget
              />
            </StaggerItem>
          )}
        </Stagger>
      </div>
    </section>
  );
}
