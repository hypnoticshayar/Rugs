import Link from "next/link";
import { requireUser, isStaff } from "@/lib/session";
import { SignOutButton } from "@/components/store/sign-out-button";

const links = [
  ["/account", "Overview"],
  ["/account/orders", "Orders"],
  ["/wishlist", "Wishlist"],
  ["/account/addresses", "Addresses"],
  ["/account/profile", "Profile & security"],
];

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/account");
  return (
    <div className="container-page grid gap-10 py-12 lg:grid-cols-[220px_1fr] lg:py-16">
      <aside>
        <p className="eyebrow mb-1">My account</p>
        <p className="font-display text-2xl">{user.name}</p>
        <nav className="mt-6 flex gap-4 overflow-x-auto text-sm lg:flex-col lg:gap-1" aria-label="Account">
          {links.map(([href, label]) => (
            <Link key={href} href={href} className="shrink-0 py-1.5 hover:text-brand">{label}</Link>
          ))}
          {isStaff(user) && <Link href="/admin" className="shrink-0 py-1.5 text-brand">Admin dashboard →</Link>}
          <SignOutButton />
        </nav>
      </aside>
      <div>{children}</div>
    </div>
  );
}
