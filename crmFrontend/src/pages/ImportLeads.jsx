import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import PageHeader from "../layouts/PageHeader";
import {
  downloadLeadTemplate,
  getLeadImportHistory,
  uploadLeadWorkbook,
} from "../services/leadImportService";
import { getAllUsers } from "../services/userService";

const card = "rounded-lg border border-[#E4E0D8] bg-white";
const secondaryButton = "inline-flex items-center justify-center gap-2 rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-xs font-medium text-[#80683D] hover:bg-[#FAF9F6] focus-visible:outline-[#B99550] disabled:opacity-50";
const errorStyle = "rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700";
const columnHeading = "px-3 py-2.5 text-left text-[11px] font-semibold whitespace-nowrap text-[#555149]";
const cell = "px-3 py-2.5 text-xs text-[#555149]";

const counts = [
  ["totalRows", "Total rows"],
  ["imported", "Successfully imported"],
  ["failed", "Failed records"],
  ["duplicates", "Duplicate records"],
];
const errorTypes = { invalid: "Invalid", duplicate: "Duplicate", save_error: "Save error" };
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function ImportResults({ result }) {
  return (
    <section aria-labelledby="import-results-title" className="space-y-3">
      <h2 id="import-results-title" className="text-sm font-semibold text-[#252525]">Import results</h2>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {counts.map(([key, label]) => (
          <div key={key} className={`${card} px-4 py-3`}>
            <dt className="text-xs text-[#858078]">{label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-[#252525]">{result[key]}</dd>
          </div>
        ))}
      </dl>
      {result.errors?.length > 0 && (
        <div className={`${card} overflow-x-auto`} tabIndex={0} role="region" aria-label="Row errors">
          <table className="w-full text-left">
            <thead className="bg-[#F3F0E7]">
              <tr>
                {["Excel row", "Issue", "Details"].map((label) => (
                  <th key={label} scope="col" className={columnHeading}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E0D8]">
              {result.errors.map(({ row, type, messages }) => (
                <tr key={row}>
                  <td className={cell}>{row}</td>
                  <td className={`${cell} whitespace-nowrap`}>{errorTypes[type] || type}</td>
                  <td className={`${cell} break-words`}>{messages.join(". ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ImportHistory({ page, setPage, revision }) {
  const [requestState, setRequestState] = useState(null);
  const [uploaderNames, setUploaderNames] = useState({});
  const [retry, setRetry] = useState(0);
  const requestKey = `${page}:${revision}:${retry}`;
  const loading = requestState?.key !== requestKey;
  const history = requestState?.history;
  const error = loading ? "" : requestState.error;

  useEffect(() => {
    let active = true;
    getAllUsers().then(({ data }) => {
      if (active) setUploaderNames(Object.fromEntries(data.map(({ _id, name }) => [_id, name])));
    }).catch(() => {
      // Keep the uploader ID visible when the user directory is unavailable.
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const request = new AbortController();
    getLeadImportHistory(page, 20, request.signal)
      .then((response) => {
        if (!request.signal.aborted) setRequestState({ key: requestKey, history: response });
      })
      .catch((error) => {
        if (!request.signal.aborted) {
          setRequestState((previous) => ({ ...previous, key: requestKey, error: error.message }));
        }
      });
    return () => request.abort();
  }, [page, requestKey]);

  const pageCount = history ? Math.max(1, Math.ceil(history.total / history.limit)) : 1;

  return (
    <section aria-labelledby="import-history-title" className={card} aria-busy={loading}>
      <h2 id="import-history-title" className="border-b border-[#E4E0D8] px-4 py-3 text-sm font-semibold text-[#252525]">
        Import History
      </h2>
      {loading ? (
        <p role="status" className="px-4 py-6 text-sm text-[#858078]">Loading import history…</p>
      ) : error ? (
        <div className="space-y-2 p-4">
          <p role="alert" className={errorStyle}>{error}</p>
          <button type="button" className={secondaryButton} onClick={() => setRetry(retry + 1)}>Retry</button>
        </div>
      ) : history?.data.length ? (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Import history table">
          <table className="w-full min-w-[640px] text-left">
            <thead className="bg-[#F3F0E7]">
              <tr>
                {["Filename", "Rows", "Imported", "Failed", "Duplicates", "Uploader", "Date"].map((label) => (
                  <th key={label} scope="col" className={columnHeading}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E0D8]">
              {history.data.map((entry) => (
                <tr key={entry._id} className="hover:bg-[#FAF9F6]">
                  <td className={`${cell} max-w-60 break-all font-medium text-[#252525]`}>{entry.fileName}</td>
                  {counts.map(([key]) => <td key={key} className={`${cell} tabular-nums`}>{entry[key]}</td>)}
                  <td className={cell}>{uploaderNames[entry.importedBy] || entry.importedBy || "—"}</td>
                  <td className={`${cell} whitespace-nowrap`}>{dateFormat.format(new Date(entry.createdAt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-4 py-6 text-sm text-[#858078]">No imports on this page.</p>
      )}
      {history && (pageCount > 1 || page > 1) && (
        <nav aria-label="Import history pages" className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E0D8] px-4 py-2.5">
          <p className="text-xs text-[#858078]">Page {page} of {pageCount} · {history.total} imports</p>
          <div className="flex gap-2">
            <button type="button" className={secondaryButton} disabled={loading || page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button type="button" className={secondaryButton} disabled={loading || page >= pageCount} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </nav>
      )}
    </section>
  );
}

function ImportLeads({ user }) {
  const isAdmin = user?.role === "Admin";
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [result, setResult] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const [historyRevision, setHistoryRevision] = useState(0);

  const handleDownload = async () => {
    setDownloading(true);
    setDownloadError("");
    try {
      const blob = await downloadLeadTemplate();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "lead-import-template.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setDownloadError(error.message);
    } finally {
      setDownloading(false);
    }
  };

  const selectFile = (event) => {
    const selected = event.target.files[0];
    setUploadError("");
    setFile(null);
    if (!selected) return;
    if (!/\.(xlsx|xls)$/i.test(selected.name) || selected.size > 5 * 1024 * 1024) {
      setUploadError("Choose an .xlsx or .xls file up to 5 MB.");
      event.target.value = "";
      return;
    }
    setFile(selected);
  };

  const handleUpload = async (event) => {
    event.preventDefault();
    if (!isAdmin || !file || uploading) return;
    setUploading(true);
    setUploadError("");
    setNotice("");
    setResult(null);
    try {
      const { data } = await uploadLeadWorkbook(file);
      setResult(data);
      setNotice("Import complete.");
      setFile(null);
      if (input.current) input.current.value = "";
      setPage(1);
      setHistoryRevision((value) => value + 1);
    } catch (error) {
      setUploadError(error.message);
      if (error.data?.totalRows != null) {
        setResult(error.data);
        setFile(null);
        if (input.current) input.current.value = "";
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Excel Import"
        description="Use the template to prepare your leads for import."
        actions={
          <button type="button" className={secondaryButton} onClick={handleDownload} disabled={downloading}>
            <Download size={16} aria-hidden="true" />
            {downloading ? "Downloading…" : "Download template"}
          </button>
        }
      />
      {downloadError && <p role="alert" className={errorStyle}>{downloadError}</p>}
      {isAdmin ? (
        <>
          <form onSubmit={handleUpload} className={`${card} space-y-3 p-4`} aria-busy={uploading}>
            <h2 className="text-sm font-semibold text-[#252525]">Upload workbook</h2>
            <label className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-[#D8C9A9] bg-[#FAF9F6] p-3 focus-within:border-[#B99550]">
              <FileSpreadsheet size={20} className="text-[#80683D]" aria-hidden="true" />
              <span className="min-w-0 flex-1 basis-40">
                <span className="block text-sm font-medium text-[#252525]">Choose Excel file</span>
                <span className="block text-xs text-[#858078]">.xlsx or .xls · Up to 5 MB</span>
              </span>
              <input
                ref={input}
                type="file"
                accept=".xlsx,.xls"
                disabled={uploading}
                onChange={selectFile}
                className="w-full min-w-0 text-xs text-[#555149] file:mr-2 file:rounded-md file:border file:border-[#E4E0D8] file:bg-white file:px-3 file:py-2 file:font-medium file:text-[#80683D] sm:w-auto"
              />
            </label>
            {file && <p className="break-all text-xs text-[#555149]">Selected file: {file.name}</p>}
            <button
              type="submit"
              disabled={!file || uploading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#24231F] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#302F2D] focus-visible:outline-[#B99550] disabled:opacity-50"
            >
              <Upload size={16} aria-hidden="true" />
              {uploading ? "Importing…" : "Import leads"}
            </button>
            {uploading && <p role="status" className="text-xs text-[#555149]">Uploading and processing workbook…</p>}
          </form>
          {uploadError && <p role="alert" className={errorStyle}>{uploadError}</p>}
          {notice && <p role="status" className="rounded-lg border border-[#D8C9A9] bg-[#E9E1D1] px-4 py-3 text-sm text-[#555149]">{notice}</p>}
          {result && <ImportResults result={result} />}
          <ImportHistory page={page} setPage={setPage} revision={historyRevision} />
        </>
      ) : (
        <p className={`${card} px-4 py-3 text-sm text-[#555149]`}>Only Admin users can import leads.</p>
      )}
    </div>
  );
}

export default ImportLeads;
