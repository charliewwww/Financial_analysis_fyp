import { PipelineRunner } from "@/components/PipelineRunner";
import { PipelineTrustBar } from "@/components/PipelineTrustBar";

export const metadata = { title: "Analysis Pipeline - MarketPulse" };

export default function PipelinePage() {
  return (
    <div
      data-testid="admin-pipeline-page"
      className="min-w-0 max-w-full space-y-4"
    >
      <header className="min-w-0 max-w-full">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Analysis Pipeline
        </h1>
        <p
          data-testid="admin-pipeline-subtitle"
          className="mt-1 text-sm text-slate-600 dark:text-slate-400"
        >
          Run live analysis and track reliability.
        </p>
      </header>
      <PipelineTrustBar />
      <PipelineRunner />
    </div>
  );
}
