import { requireAdmin } from "@/lib/auth";
import { getPdfUploadSettings } from "@/lib/upload-settings";
import { UploadSettingsForm } from "@/components/admin/upload-settings-form";
import { brand } from "@/lib/brand";
export default async function Settings() {
  const { user } = await requireAdmin();
  const settings = await getPdfUploadSettings();
  return (
    <>
      <h1 className="text-3xl font-semibold">Workspace settings</h1>
      <UploadSettingsForm
        limitMb={settings.limitMb}
        available={settings.available}
      />
      <dl className="panel mt-8 space-y-6">
        <div>
          <dt className="text-sm text-slate-500">Signed-in owner</dt>
          <dd className="mt-1 break-all font-medium">{user.email}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-500">Brand</dt>
          <dd className="mt-1 font-medium">{brand.name}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-500">Payments</dt>
          <dd className="mt-1 font-medium text-indigo-600">Coming Soon</dd>
        </div>
      </dl>
      <p className="mt-5 text-sm leading-7 text-slate-500">
        Brand settings are centralized in src/lib/brand.ts. Owner roles are
        managed through trusted database administration, never through this
        public application.
      </p>
    </>
  );
}
