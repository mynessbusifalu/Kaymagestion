import React, { useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';

interface ExportButtonProps {
  label: string;
  onExport: () => Promise<void>;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
  icon?: 'excel' | 'pdf';
}

export const ExportButton: React.FC<ExportButtonProps> = ({
  label,
  onExport,
  disabled = false,
  variant = 'secondary',
  icon = 'excel',
}) => {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClick = async () => {
    setError(null);
    setExporting(true);
    try {
      await onExport();
    } catch {
      setError("Impossible de générer le fichier.");
    } finally {
      setExporting(false);
    }
  };

  const Icon = icon === 'pdf' ? FileText : FileSpreadsheet;

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || exporting}
        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
          variant === 'primary'
            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
            : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{exporting ? 'Export en cours...' : label}</span>
      </button>
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
};
