export default function Header({ activePage, onSwitchPage }) {
  const isV1 = activePage === "v1";

  return (
    <header className="app-header">
      <div className="header-inner">
        <span className="brand-title">storymatcha</span>

        <div className="segmented header-toggle" role="group" aria-label="Pilih versi halaman">
          <button
            type="button"
            className={`seg-btn${isV1 ? " is-active" : ""}`}
            aria-pressed={isV1}
            onClick={() => onSwitchPage("v1")}
          >
            v1
          </button>
          <button
            type="button"
            className={`seg-btn${!isV1 ? " is-active" : ""}`}
            aria-pressed={!isV1}
            onClick={() => onSwitchPage("v2")}
          >
            v2
          </button>
        </div>
      </div>
    </header>
  );
}