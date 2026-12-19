import { CmsPage, cmsMetadata } from "@/components/store/cms-page";

export const generateMetadata = () => cmsMetadata("craftsmanship");

export default function Page() {
  return <CmsPage slug="craftsmanship" eyebrow="Our craft" />;
}
