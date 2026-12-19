import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { ProfileForms } from "@/components/store/profile-forms";

export const metadata: Metadata = { title: "Profile & security", robots: { index: false } };

export default async function ProfilePage() {
  const user = await requireUser("/account/profile");
  return (
    <div>
      <h1 className="mb-8 text-4xl">Profile &amp; security</h1>
      <ProfileForms user={{ name: user.name, email: user.email, phone: user.phone ?? "" }} />
    </div>
  );
}
