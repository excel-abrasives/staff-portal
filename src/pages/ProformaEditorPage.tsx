import { PageHeader } from "../components/PageHeader";
import { ProformaForm } from "../components/ProformaForm";

export function ProformaEditorPage() {
  return (
    <div>
      <PageHeader
        title="New PI"
        subtitle="Build a draft proforma invoice with items and a dispatch rule. Issue it when it is ready."
        backTo={{ to: "/proformas", label: "PIs" }}
      />
      <ProformaForm mode="create" />
    </div>
  );
}
