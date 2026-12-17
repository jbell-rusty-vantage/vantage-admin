"use client";
/** Setup → Website (doc 19): the testimonials the main site can show. The Owner-only gate is the page's. */
import Link from "next/link";
import { SetupSectionHead } from "@/components/setup/setup-shell";
import { CmsWorkspace } from "./cms-workspace";

export function WebsiteSection() {
  return (
    <>
      <SetupSectionHead section="website">Manage shared content for both website previews.</SetupSectionHead>
      <Link href="/studio" className="cms-button cms-button--primary">Open Website Studio · Edit page drafts and research →</Link>
      <CmsWorkspace />
    </>
  );
}
