import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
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
export function importMessage(t, message) {
  const messages = t("leadImportUi.messages", { returnObjects: true });
  if (messages?.[message]) return messages[message];
  const extraMessages = t("leadImportExtra.messages", { returnObjects: true });
  if (extraMessages?.[message]) return extraMessages[message];
  const maxRows = message?.match(/^The first worksheet may contain up to (\d+) data rows$/);
  if (maxRows) return t("leadImportUi.maxRows", { count: Number(maxRows[1]) });
  const separator = message?.indexOf(": ") ?? -1;
  if (separator < 0) return message;
  const field = message.slice(0, separator);
  const reason = message.slice(separator + 2);
  const columns = t("leadImportUi.columns", { returnObjects: true });
  const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const groups = [t("leads.fields", { returnObjects: true }), t("requirements.fields", { returnObjects: true })];
  const label = columns?.[field] || groups.flatMap((group) => Object.entries(group || {})).find(([key]) => normalize(key) === normalize(field))?.[1];
  if (!label) return message;
  let translatedReason = messages?.[reason] || extraMessages?.[reason];
  if (!translatedReason && /^Path `[^`]+` is required\.$/.test(reason)) translatedReason = t("leadImportExtra.required");
  if (!translatedReason) {
    const invalidChoice = reason.match(/^`([^`]*)` is not a valid enum value for path `[^`]+`\.$/);
    if (invalidChoice) translatedReason = t("leadImportExtra.invalidChoice", { value: invalidChoice[1] });
  }
  return translatedReason ? `${label}: ${translatedReason}` : message;
}

export function ImportResults({ result }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="import-results-title" className="space-y-3">
      <h2 id="import-results-title" className="text-sm font-semibold text-[#252525]">{t("leadImportUi.results")}</h2>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {counts.map(([key, label]) => (
          <div key={key} className={`${card} px-4 py-3`}>
            <dt className="text-xs text-[#858078]">{t(`leadImportUi.counts.${key}`, { defaultValue: label })}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-[#252525]">{result[key]}</dd>
          </div>
        ))}
      </dl>
      {result.errors?.length > 0 && (
        <div className={`${card} overflow-x-auto`} tabIndex={0} role="region" aria-label={t("leadImportUi.rowErrors")}>
          <table className="w-full text-left">
            <thead className="bg-[#F3F0E7]">
              <tr>
                {["Excel row", "Issue", "Details"].map((label) => (
                  <th key={label} scope="col" className={columnHeading}>{t(`leadImportUi.headings.${label}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E0D8]">
              {result.errors.map(({ row, type, messages }) => (
                <tr key={row}>
                  <td className={cell}>{row}</td>
                  <td className={`${cell} whitespace-nowrap`}>{t(`leadImportUi.errorTypes.${type}`, { defaultValue: type })}</td>
                  <td className={`${cell} break-words`}>{messages.map((message) => importMessage(t, message)).join(". ")}</td>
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
  const { t, i18n } = useTranslation();
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage || "en", { dateStyle: "medium", timeStyle: "short" });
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
        {t("leadImportUi.history")}
      </h2>
      {loading ? (
        <p role="status" className="px-4 py-6 text-sm text-[#858078]">{t("leadImportUi.loadingHistory")}</p>
      ) : error ? (
        <div className="space-y-2 p-4">
          <p role="alert" className={errorStyle}>{importMessage(t, error)}</p>
          <button type="button" className={secondaryButton} onClick={() => setRetry(retry + 1)}>{t("common.retry")}</button>
        </div>
      ) : history?.data.length ? (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("leadImportUi.historyTable")}>
          <table className="w-full min-w-[640px] text-left">
            <thead className="bg-[#F3F0E7]">
              <tr>
                {["Filename", "Rows", "Imported", "Failed", "Duplicates", "Uploader", "Date"].map((label) => (
                  <th key={label} scope="col" className={columnHeading}>{t(`leadImportUi.headings.${label}`)}</th>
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
        <p className="px-4 py-6 text-sm text-[#858078]">{t("leadImportUi.emptyHistory")}</p>
      )}
      {history && (pageCount > 1 || page > 1) && (
        <nav aria-label={t("leadImportUi.historyPages")} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E0D8] px-4 py-2.5">
          <p className="text-xs text-[#858078]">{t("leadImportUi.pageCount", { page, pages: pageCount, total: history.total })}</p>
          <div className="flex gap-2">
            <button type="button" className={secondaryButton} disabled={loading || page <= 1} onClick={() => setPage(page - 1)}>{t("leadImportUi.previous")}</button>
            <button type="button" className={secondaryButton} disabled={loading || page >= pageCount} onClick={() => setPage(page + 1)}>{t("leadImportUi.next")}</button>
          </div>
        </nav>
      )}
    </section>
  );
}

function ImportLeads({ canImport = false }) {
  const { t } = useTranslation();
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
    if (!canImport) return;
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
    if (!canImport || !file || uploading) return;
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
        title={t("leadImportUi.title")}
        description={t("leadImportUi.description")}
        actions={
          canImport && <button type="button" className={secondaryButton} onClick={handleDownload} disabled={downloading}>
            <Download size={16} aria-hidden="true" />
            {t(downloading ? "leadImportUi.downloading" : "leadImportUi.download")}
          </button>
        }
      />
      {downloadError && <p role="alert" className={errorStyle}>{importMessage(t, downloadError)}</p>}
      {canImport ? (
        <>
          <form onSubmit={handleUpload} className={`${card} space-y-3 p-4`} aria-busy={uploading}>
            <h2 className="text-sm font-semibold text-[#252525]">{t("leadImportUi.uploadWorkbook")}</h2>
            <label className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-[#D8C9A9] bg-[#FAF9F6] p-3 focus-within:border-[#B99550]">
              <FileSpreadsheet size={20} className="text-[#80683D]" aria-hidden="true" />
              <span className="min-w-0 flex-1 basis-40">
                <span className="block text-sm font-medium text-[#252525]">{t("leadImportUi.chooseFile")}</span>
                <span className="block text-xs text-[#858078]">{t("leadImportUi.fileInstructions")}</span>
              </span>
              <input
                ref={input}
                type="file"
                aria-label={t("leadImportUi.chooseFile")}
                accept=".xlsx,.xls"
                disabled={uploading}
                onChange={selectFile}
                className="w-full min-w-0 text-xs text-[#555149] file:mr-2 file:rounded-md file:border file:border-[#E4E0D8] file:bg-white file:px-3 file:py-2 file:font-medium file:text-[#80683D] sm:w-auto"
              />
            </label>
            {file && <p className="break-all text-xs text-[#555149]">{t("leadImportUi.selectedFile", { name: file.name })}</p>}
            <button
              type="submit"
              disabled={!file || uploading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#24231F] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#302F2D] focus-visible:outline-[#B99550] disabled:opacity-50"
            >
              <Upload size={16} aria-hidden="true" />
              {t(uploading ? "leadImportUi.importing" : "leadImportUi.importLeads")}
            </button>
            {uploading && <p role="status" className="text-xs text-[#555149]">{t("leadImportUi.processing")}</p>}
          </form>
          {uploadError && <p role="alert" className={errorStyle}>{importMessage(t, uploadError)}</p>}
          {notice && <p role="status" className="rounded-lg border border-[#D8C9A9] bg-[#E9E1D1] px-4 py-3 text-sm text-[#555149]">{importMessage(t, notice)}</p>}
          {result && <ImportResults result={result} />}
          <ImportHistory page={page} setPage={setPage} revision={historyRevision} />
        </>
      ) : (
        <p className={`${card} px-4 py-3 text-sm text-[#555149]`}>{importMessage(t, "Lead import permission required")}</p>
      )}
    </div>
  );
}

export default ImportLeads;
