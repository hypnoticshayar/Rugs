import { CmsPage, cmsMetadata } from "@/components/store/cms-page";

export const generateMetadata = () => cmsMetadata("rug-care");

export default function Page() {
  return <CmsPage slug="rug-care" eyebrow="Care" />;
}
