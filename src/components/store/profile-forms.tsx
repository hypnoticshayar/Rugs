"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/store/checkout-form";
import { updateProfile } from "@/app/actions/account";
import { authClient } from "@/lib/auth-client";

export function ProfileForms({ user }: { user: { name: string; email: string; phone: string } }) {
  const router = useRouter();
  const [profile, setProfile] = useState({ name: user.name, phone: user.phone });
  const [newEmail, setNewEmail] = useState("");
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pending, start] = useTransition();

  return (
    <div className="max-w-xl space-y-12">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await updateProfile(profile); if (r.ok) { toast.success("Profile updated"); router.refresh(); } else toast.error(r.error); }); }}>
        <h2 className="font-display text-2xl">Personal details</h2>
        <Field label="Full name" name="name" required value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
        <Field label="Phone (with country code)" name="phone" type="tel" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
        <Button type="submit" disabled={pending} className="rounded-none">Save details</Button>
      </form>

      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => {
        const { error } = await authClient.changeEmail({ newEmail, callbackURL: "/account/profile" });
        if (error) toast.error(error.message ?? "Could not change email");
        else { toast.success("Check your current inbox to approve the change, then verify the new address."); setNewEmail(""); }
      }); }}>
        <h2 className="font-display text-2xl">Email address</h2>
        <p className="text-sm text-muted-foreground">Current: {user.email}</p>
        <Field label="New email address" name="newEmail" type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
        <Button type="submit" disabled={pending} variant="outline" className="rounded-none">Change email</Button>
      </form>

      <form className="space-y-4" onSubmit={(e) => { e.preventDefault();
        if (pw.next.length < 8) return void toast.error("New password must be at least 8 characters.");
        if (pw.next !== pw.confirm) return void toast.error("Passwords do not match.");
        start(async () => {
          const { error } = await authClient.changePassword({ currentPassword: pw.current, newPassword: pw.next, revokeOtherSessions: true });
          if (error) toast.error(error.message ?? "Could not change password");
          else { toast.success("Password changed. Other devices have been signed out."); setPw({ current: "", next: "", confirm: "" }); }
        }); }}>
        <h2 className="font-display text-2xl">Password</h2>
        <Field label="Current password" name="current" type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
        <Field label="New password" name="next" type="password" autoComplete="new-password" required value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
        <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
        <Button type="submit" disabled={pending} variant="outline" className="rounded-none">Change password</Button>
      </form>
    </div>
  );
}
