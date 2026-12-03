import { AlertCircle, Archive, CheckCircle2, Clock, CircleDashed } from 'lucide-react';
import {
  OVERALL_STATUS_META,
  STEP_STATUS_META,
  type OverallStatus,
  type StepStatus,
} from '../types/project';

export function StepStatusBadge({
  status,
  compact = false,
}: {
  status: StepStatus;
  compact?: boolean;
}) {
  const meta = STEP_STATUS_META[status];

  const Icon =
    status === 'completed'
      ? CheckCircle2
      : status === 'in_progress'
        ? Clock
        : status === 'returned'
          ? AlertCircle
          : CircleDashed;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.textClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export function OverallStatusText({ status }: { status: OverallStatus }) {
  const meta = OVERALL_STATUS_META[status];

  const Icon =
    status === 'completed'
      ? CheckCircle2
      : status === 'returned'
        ? AlertCircle
        : status === 'archived'
          ? Archive
          : Clock;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.textClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
