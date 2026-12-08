
function ConfirmDeleteModal({
  item,
  title = "Delete Item?",
  description = "Are you sure you want to delete this item? This action cannot be undone.",
  itemName,
  itemId,
  confirmText = "Delete",
  cancelText = "Cancel",
  loadingText = "Deleting...",
  onConfirm,
  onCancel,
  loading = false,
}) {
  if (!item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md bg-white rounded-xl border border-[#E4E0D8] shadow-xl overflow-hidden">
        {/* Modal Header */}
        <div className="p-6">
          <div className="w-11 h-11 flex items-center justify-center rounded-full bg-[#F3F0E7] mb-4">
            <span className="text-xl text-[#A1844B]">!</span>
          </div>

          <h2 className="text-lg font-semibold text-[#252525]">
            {title}
          </h2>

          <p className="text-sm text-[#858078] mt-2 leading-6">
            {description}
          </p>

          <div className="mt-4 p-3 rounded-lg bg-[#F3F0E7]">
            <p className="text-sm font-medium text-[#252525]">
              {itemName || "-"}
            </p>

            <p className="text-xs text-[#858078] mt-1">
              {itemId || "-"}
            </p>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-[#E4E0D8] bg-[#FAF9F6]">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-5 py-2.5 text-sm font-medium text-[#555149] border border-[#E4E0D8] rounded-lg hover:bg-[#F3F0E7] disabled:opacity-50"
          >
            {cancelText}
          </button>

          <button
            type="button"
            onClick={() => onConfirm?.(item)}
            disabled={loading}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#24231F] rounded-lg hover:bg-[#302F2D] disabled:opacity-50"
          >
            {loading ? loadingText : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDeleteModal;
