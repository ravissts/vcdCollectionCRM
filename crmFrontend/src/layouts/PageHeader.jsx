
function PageHeader({
  title,
  description,
  buttonText,
  onButtonClick,
  buttonIcon = "+",
  actions,
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      {/* Page Information */}
      <div>
        <h1 className="text-xl font-semibold text-[#252525]">
          {title}
        </h1>

        {description && (
          <p className="text-sm text-[#858078] mt-1">
            {description}
          </p>
        )}
      </div>

      {/* Page Actions */}
      <div className="flex flex-wrap items-center gap-3">
        {actions}

        {buttonText && (
          <button
            type="button"
            onClick={onButtonClick}
            className="inline-flex items-center justify-center gap-2
              bg-[#24231F] hover:bg-[#302F2D]
              text-white text-sm font-medium
              px-5 py-2.5 rounded-lg
              transition-colors duration-200
              focus:outline-none focus:ring-2
              focus:ring-[#B99550] focus:ring-offset-2"
          >
            <span className="text-lg leading-none">
              {buttonIcon}
            </span>
            {buttonText}
          </button>
        )}
      </div>
    </div>
  );
}

export default PageHeader;
