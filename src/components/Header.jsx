export default function Header({ editorPage, onSwitchEditorPage }) {
  const isV1 = editorPage === "slider";

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="segmented" role="group" aria-label="Pilih versi editor">
          <button
            type="button"
            className={`seg-btn${isV1 ? " is-active" : ""}`}
            aria-pressed={isV1}
            onClick={() => onSwitchEditorPage("slider")}
          >
            v1
          </button>
          <button
            type="button"
            className={`seg-btn${!isV1 ? " is-active" : ""}`}
            aria-pressed={!isV1}
            onClick={() => onSwitchEditorPage("corner")}
          >
            v2
          </button>
        </div>
      </div>
    </header>
  );
}
