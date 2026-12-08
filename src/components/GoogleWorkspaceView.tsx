import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  FileText,
  Table2,
  UploadCloud,
  RefreshCw,
  Trash2,
  ExternalLink,
  Plus,
  Play,
  LogOut,
  Search,
  AlertTriangle,
  Check,
} from 'lucide-react';
import type { DesignRun } from '../types/workforce';
import {
  appendSheetRow,
  createDesignLogSpreadsheet,
  deleteDriveFile,
  getSpreadsheetMetadata,
  listDriveFiles,
  listSpreadsheets,
  readDriveTextFile,
  readSheetValues,
  saveMarkdownToDrive,
  type DriveFileItem,
  type SpreadsheetMetadata,
} from '../services/googleWorkspaceApi';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ConfirmDialog } from './ConfirmDialog';

interface GoogleWorkspaceViewProps {
  user: User | null;
  accessToken: string | null;
  needsAuth: boolean;
  isLoggingIn: boolean;
  activeRun: DesignRun | null;
  onLogin: () => Promise<void>;
  onLogout: () => Promise<void>;
  onAuthExpired: () => void;
  onImportIdea: (title: string, idea: string) => void;
}

interface PendingConfirm {
  title: string;
  description: string;
  details?: string;
  confirmLabel: string;
  destructive?: boolean;
  action: () => Promise<void>;
}

export const GoogleWorkspaceView: React.FC<GoogleWorkspaceViewProps> = ({
  user,
  accessToken,
  needsAuth,
  isLoggingIn,
  activeRun,
  onLogin,
  onLogout,
  onAuthExpired,
  onImportIdea,
}) => {
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveSearch, setDriveSearch] = useState('');
  const [loadingDrive, setLoadingDrive] = useState(false);

  const [spreadsheets, setSpreadsheets] = useState<DriveFileItem[]>([]);
  const [selectedSheetId, setSelectedSheetId] = useState<string>('');
  const [sheetMeta, setSheetMeta] = useState<SpreadsheetMetadata | null>(null);
  const [selectedTab, setSelectedTab] = useState<string>('');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [loadingSheets, setLoadingSheets] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const handleApiError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : 'Google Workspace request failed.';
    if (
      msg.toLowerCase().includes('invalid authentication') ||
      msg.toLowerCase().includes('unauthorized') ||
      msg.includes('401')
    ) {
      onAuthExpired();
    }
    setErrorMessage(msg);
  };

  const refreshDrive = async (token: string, query = driveSearch) => {
    setLoadingDrive(true);
    setErrorMessage(null);
    try {
      const files = await listDriveFiles(token, query);
      setDriveFiles(files);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingDrive(false);
    }
  };

  const refreshSpreadsheets = async (token: string) => {
    setLoadingSheets(true);
    setErrorMessage(null);
    try {
      const sheets = await listSpreadsheets(token);
      setSpreadsheets(sheets);
      if (sheets.length > 0 && !selectedSheetId) {
        setSelectedSheetId(sheets[0].id);
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingSheets(false);
    }
  };

  useEffect(() => {
    if (!accessToken) return;
    void refreshDrive(accessToken);
    void refreshSpreadsheets(accessToken);
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken || !selectedSheetId) {
      setSheetMeta(null);
      setSheetRows([]);
      return;
    }

    let cancelled = false;
    const loadMetaAndRows = async () => {
      setLoadingSheets(true);
      try {
        const meta = await getSpreadsheetMetadata(accessToken, selectedSheetId);
        if (cancelled) return;
        setSheetMeta(meta);
        const firstTab = meta.sheets[0]?.title || '';
        setSelectedTab(firstTab);
        if (firstTab) {
          const rows = await readSheetValues(accessToken, selectedSheetId, firstTab);
          if (!cancelled) setSheetRows(rows);
        } else {
          setSheetRows([]);
        }
      } catch (err) {
        if (!cancelled) handleApiError(err);
      } finally {
        if (!cancelled) setLoadingSheets(false);
      }
    };

    void loadMetaAndRows();
    return () => {
      cancelled = true;
    };
  }, [accessToken, selectedSheetId]);

  const handleTabChange = async (tabName: string) => {
    setSelectedTab(tabName);
    if (!accessToken || !selectedSheetId || !tabName) return;
    setLoadingSheets(true);
    try {
      const rows = await readSheetValues(accessToken, selectedSheetId, tabName);
      setSheetRows(rows);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingSheets(false);
    }
  };

  const buildRunMarkdown = (run: DesignRun): string => {
    return [
      `# ${run.title}`,
      ``,
      `- **Idea:** ${run.idea}`,
      run.constraints ? `- **Notes:** ${run.constraints}` : '',
      `- **Status:** ${run.status}`,
      `- **Created:** ${new Date(run.createdAt).toLocaleString()}`,
      ``,
      `## Final Design Summary`,
      ``,
      run.finalSynthesis || '_No final summary generated yet._',
      ``,
      `## Individual Agent Outputs`,
      ...run.stages.map(
        (s) =>
          `\n### ${s.agentName} (${s.provider === 'comfyui-docker' ? 'ComfyUI' : s.model})\n\n${s.output || '_No output_'}`
      ),
    ]
      .filter(Boolean)
      .join('\n');
  };

  const requestSaveActiveToDrive = () => {
    if (!accessToken || !activeRun) return;
    const fileName = `${activeRun.title.replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'FoundryDeck-Design'}.md`;
    setConfirmState({
      title: 'Save Design to Google Drive?',
      description:
        'This will create a new Markdown file in your Google Drive containing the current design summary and agent outputs.',
      details: `File: ${fileName}`,
      confirmLabel: 'Save to Drive',
      action: async () => {
        const created = await saveMarkdownToDrive(
          accessToken,
          fileName,
          buildRunMarkdown(activeRun)
        );
        setStatusMessage(`Saved "${created.name}" to Google Drive.`);
        await refreshDrive(accessToken);
      },
    });
  };

  const requestDeleteDriveFile = (file: DriveFileItem) => {
    if (!accessToken) return;
    setConfirmState({
      title: 'Delete File from Google Drive?',
      description:
        'Are you sure you want to permanently delete this file from your Google Drive? This action cannot be undone.',
      details: `${file.name} (${file.id})`,
      confirmLabel: 'Delete File',
      destructive: true,
      action: async () => {
        await deleteDriveFile(accessToken, file.id);
        setStatusMessage(`Deleted "${file.name}" from Google Drive.`);
        await refreshDrive(accessToken);
      },
    });
  };

  const requestCreateLogSheet = () => {
    if (!accessToken) return;
    const sheetTitle = 'FoundryDeck Design Log';
    setConfirmState({
      title: 'Create New Google Sheet?',
      description:
        'This will create a new Google Sheet in your Drive with columns for Date, Project Title, Idea, Mode, Status, Models Used, and Summary.',
      details: `Spreadsheet: ${sheetTitle}`,
      confirmLabel: 'Create Sheet',
      action: async () => {
        const created = await createDesignLogSpreadsheet(accessToken, sheetTitle);
        setStatusMessage(`Created Google Sheet "${created.title}".`);
        await refreshSpreadsheets(accessToken);
        setSelectedSheetId(created.spreadsheetId);
      },
    });
  };

  const requestAppendRunToSheet = () => {
    if (!accessToken || !activeRun || !selectedSheetId || !selectedTab) return;
    const modelsUsed = activeRun.stages
      .map((s) => `${s.agentName}: ${s.provider === 'comfyui-docker' ? 'ComfyUI' : s.model}`)
      .join(', ');
    const summaryExcerpt = (activeRun.finalSynthesis || activeRun.idea)
      .replace(/\s+/g, ' ')
      .slice(0, 280);

    setConfirmState({
      title: 'Log Design Run to Google Sheets?',
      description: `This will append a new row to "${sheetMeta?.title || 'Selected Spreadsheet'}" in the "${selectedTab}" tab.`,
      details: `Project: ${activeRun.title} · Status: ${activeRun.status}`,
      confirmLabel: 'Append Row',
      action: async () => {
        await appendSheetRow(accessToken, selectedSheetId, selectedTab, [
          new Date(activeRun.createdAt).toLocaleString(),
          activeRun.title,
          activeRun.idea,
          activeRun.mode,
          activeRun.status,
          modelsUsed,
          summaryExcerpt,
        ]);
        setStatusMessage(`Logged "${activeRun.title}" to ${selectedTab}.`);
        const rows = await readSheetValues(accessToken, selectedSheetId, selectedTab);
        setSheetRows(rows);
      },
    });
  };

  const handleImportFromDrive = async (file: DriveFileItem) => {
    if (!accessToken) return;
    setErrorMessage(null);
    try {
      const content = await readDriveTextFile(accessToken, file.id, file.mimeType);
      onImportIdea(file.name.replace(/\.[^.]+$/, ''), content.slice(0, 2000));
    } catch (err) {
      handleApiError(err);
    }
  };

  const executeConfirm = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    setErrorMessage(null);
    try {
      await confirmState.action();
      setConfirmState(null);
    } catch (err) {
      handleApiError(err);
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  if (needsAuth || !accessToken) {
    return (
      <div className="space-y-6">
        <section className="rounded-xl border border-slate-800 bg-[#111620] p-8 max-w-2xl mx-auto text-center space-y-4">
          <h2 className="text-lg font-semibold text-white">
            Connect Google Drive &amp; Google Sheets
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Sign in with your Google account to save AI design summaries to Google Drive, import project notes as new ideas, and log team runs into Google Sheets.
          </p>
          <div className="pt-2 flex justify-center">
            <GoogleSignInButton onClick={onLogin} loading={isLoggingIn} />
          </div>
          {errorMessage && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3">
              {errorMessage}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Connected Account Bar */}
      <section className="rounded-xl border border-slate-800 bg-[#111620] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Google Drive &amp; Google Sheets
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Signed in as{' '}
            <span className="text-slate-200 font-medium">
              {user?.displayName || user?.email || 'Google User'}
            </span>
            {user?.email ? ` (${user.email})` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </section>

      {statusMessage && (
        <div className="flex items-center justify-between gap-3 text-xs text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-4 py-2.5">
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            {statusMessage}
          </span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-emerald-300 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2.5 text-xs text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-lg px-4 py-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Two-column Drive & Sheets Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Google Drive Panel */}
        <section className="rounded-xl border border-slate-800 bg-[#111620] flex flex-col">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-400" />
              <div>
                <h3 className="text-sm font-semibold text-white">Google Drive Files</h3>
                <p className="text-xs text-slate-400">
                  Save design outputs or import notes as a new idea
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={requestSaveActiveToDrive}
              disabled={!activeRun}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              Save Current Design
            </button>
          </div>

          <div className="p-4 border-b border-slate-800/80 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={driveSearch}
                onChange={(e) => setDriveSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void refreshDrive(accessToken, driveSearch);
                }}
                placeholder="Search your Drive files..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="button"
              onClick={() => refreshDrive(accessToken, driveSearch)}
              disabled={loadingDrive}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-300 hover:text-white border border-slate-800 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          <div className="divide-y divide-slate-800/70 max-h-[420px] overflow-y-auto">
            {driveFiles.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {loadingDrive ? 'Loading Drive files...' : 'No matching files found in Google Drive.'}
              </div>
            ) : (
              driveFiles.map((file) => {
                const canImportText =
                  file.mimeType.startsWith('text/') ||
                  file.mimeType === 'application/vnd.google-apps.document' ||
                  file.name.endsWith('.md') ||
                  file.name.endsWith('.txt');

                return (
                  <div
                    key={file.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-100 truncate">
                        {file.name}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                        {file.modifiedTime
                          ? new Date(file.modifiedTime).toLocaleDateString()
                          : 'Unknown date'}{' '}
                        · {file.mimeType.split('.').pop()}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {canImportText && (
                        <button
                          type="button"
                          onClick={() => handleImportFromDrive(file)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 rounded-md transition-colors whitespace-nowrap"
                        >
                          <Play className="w-3 h-3" />
                          Use as Idea
                        </button>
                      )}
                      {file.webViewLink && (
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800"
                          title="Open in Google Drive"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => requestDeleteDriveFile(file)}
                        className="p-1.5 text-rose-400 hover:text-rose-300 rounded hover:bg-rose-500/10"
                        title="Delete file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Google Sheets Panel */}
        <section className="rounded-xl border border-slate-800 bg-[#111620] flex flex-col">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Table2 className="w-4 h-4 text-emerald-400" />
              <div>
                <h3 className="text-sm font-semibold text-white">Google Sheets Sync</h3>
                <p className="text-xs text-slate-400">
                  Log completed designs or pull idea rows from any tab
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={requestCreateLogSheet}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                New Log Sheet
              </button>
              <button
                type="button"
                onClick={requestAppendRunToSheet}
                disabled={!activeRun || !selectedSheetId || !selectedTab}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Log Current Run
              </button>
            </div>
          </div>

          {/* Spreadsheet & Tab Selectors (Dynamic — never hardcoded Sheet1!) */}
          <div className="p-4 border-b border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Spreadsheet
              </label>
              <select
                value={selectedSheetId}
                onChange={(e) => setSelectedSheetId(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {spreadsheets.length === 0 ? (
                  <option value="">No spreadsheets found</option>
                ) : (
                  spreadsheets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Sheet Tab
              </label>
              <select
                value={selectedTab}
                onChange={(e) => handleTabChange(e.target.value)}
                disabled={!sheetMeta?.sheets.length}
                className="w-full px-3 py-1.5 text-xs rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 disabled:opacity-50 focus:outline-none focus:border-blue-500"
              >
                {sheetMeta?.sheets.map((tab) => (
                  <option key={tab.sheetId} value={tab.title}>
                    {tab.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[380px] overflow-y-auto flex-1">
            {loadingSheets ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Loading spreadsheet rows...
              </div>
            ) : sheetRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {selectedSheetId
                  ? 'This sheet tab is empty. Click "Log Current Run" to add your first entry.'
                  : 'Select a spreadsheet or click "New Log Sheet" to get started.'}
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#0B0E14] border-b border-slate-800">
                  <tr>
                    {(sheetRows[0] || []).slice(0, 5).map((col, idx) => (
                      <th
                        key={idx}
                        className="py-2 px-3 font-medium text-slate-400 whitespace-nowrap"
                      >
                        {col || `Col ${idx + 1}`}
                      </th>
                    ))}
                    <th className="py-2 px-3 text-right font-medium text-slate-400">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {sheetRows.slice(1).map((row, rowIdx) => {
                    const rowIdeaText = row.filter(Boolean).join(' — ');
                    return (
                      <tr key={rowIdx} className="hover:bg-slate-800/30 transition-colors">
                        {(sheetRows[0] || []).slice(0, 5).map((_, colIdx) => (
                          <td
                            key={colIdx}
                            className="py-2.5 px-3 text-slate-300 max-w-[170px] truncate"
                            title={row[colIdx] || ''}
                          >
                            {row[colIdx] || '—'}
                          </td>
                        ))}
                        <td className="py-2.5 px-3 text-right">
                          {rowIdeaText && (
                            <button
                              type="button"
                              onClick={() =>
                                onImportIdea(row[1] || row[0] || 'Sheet Idea', rowIdeaText)
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 rounded transition-colors whitespace-nowrap"
                            >
                              Use Idea
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        details={confirmState?.details}
        confirmLabel={confirmState?.confirmLabel}
        destructive={confirmState?.destructive}
        busy={confirmBusy}
        onConfirm={executeConfirm}
        onCancel={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
      />
    </div>
  );
};
