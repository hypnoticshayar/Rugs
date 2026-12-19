import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { COUNTRIES } from "@/lib/countries";
import { AddressBook } from "@/components/store/address-book";

export const metadata: Metadata = { title: "Addresses", robots: { index: false } };

export default async function AddressesPage() {
  const user = await requireUser("/account/addresses");
  const addresses = await db.address.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
  return (
    <div>
      <h1 className="mb-8 text-4xl">Addresses</h1>
      <AddressBook
        countries={COUNTRIES}
        addresses={addresses.map((a) => ({
          id: a.id,
          label: a.label ?? "",
          isDefaultShipping: a.isDefaultShipping,
          isDefaultBilling: a.isDefaultBilling,
          address: { fullName: a.fullName, company: a.company ?? "", line1: a.line1, line2: a.line2 ?? "", city: a.city, state: a.state ?? "", postalCode: a.postalCode ?? "", country: a.country, phone: a.phone ?? "" },
        }))}
      />
    </div>
  );
}
