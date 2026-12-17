"use client";

import React, { useState, useEffect } from "react";
import SoundToggleButton from "./components/SoundToggleButton";
import RegeneratePanelButton from "./components/RegeneratePanelButton";

interface ComicPanel {
  panelNumber: number;
  caption: string;
  dialogue: string;
  kzTranslation: string;
  kzWordHint: string;
  imagePrompt: string;
  imageUrl?: string;
}

interface SavedComic {
  id: string;
  title: string;
  style: string;
  layoutMode?: string;
  createdAt: string;
  panels: ComicPanel[];
}

type LayoutMode = "split" | "stack" | "focus";

const STYLES = [
  { id: "graphic-novel", label: "Графический роман" },
  { id: "noir", label: "Нуар" },
  { id: "engraving", label: "Гравюра XIX в." },
  { id: "manga", label: "Манга" },
];

const FORMATS: { id: LayoutMode; label: string }[] = [
  { id: "split", label: "Два кадра рядом" },
  { id: "stack", label: "Лента сверху вниз" },
  { id: "focus", label: "Крупный фокус" },
];

const QUICK_EXAMPLES = [
  {
    label: "Пушкин — «Станционный смотритель»",
    text: "Бедный смотритель стоял у окна, глядя на пустую дорогу. «Бог знает, вернётся ли она...» — прошептал он, поправляя старую шинель.",
  },
  {
    label: "Чехов — «Хамелеон»",
    text: "Через базарную площадь идёт полицейский надзиратель Очумелов в новой шинели. Вдруг из дровяного склада слышится отчаянный крик: «Держи её! Кусай!»",
  },
];

const STORAGE_KEY = "book_comic_library_v1";

const getBtnStyle = (active: boolean): React.CSSProperties => ({
  backgroundColor: active ? "#2b241d" : "#fffdf9",
  color: active ? "#fffdf9" : "#2b241d",
  border: "2px solid #2b241d",
  boxShadow: active ? "1px 1px 0px #2b241d" : "2px 2px 0px #2b241d",
  cursor: "pointer",
});

export default function BookComicApplication() {
  const [activeTab, setActiveTab] = useState<"studio" | "library">("studio");
  const [storyText, setStoryText] = useState("");
  const [style, setStyle] = useState("graphic-novel");
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("split");
  const [focusedPanel, setFocusedPanel] = useState<number>(1);
  const [panels, setPanels] = useState<ComicPanel[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [showAllKz, setShowAllKz] = useState(false);
  const [openKzHints, setOpenKzHints] = useState<Record<number, boolean>>({});
  const [library, setLibrary] = useState<SavedComic[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        setLibrary(JSON.parse(raw));
      }
    } catch {
      // Игнорируем ошибку чтения localStorage
    }
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleSpeak = (text: string, lang: "ru-RU" | "kk-KZ", key: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }

    if (speakingKey === key) {
      window.speechSynthesis.cancel();
      setSpeakingKey(null);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanText = text.trim();
    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = lang;
    utterance.rate = 0.95;
    utterance.onend = () => setSpeakingKey(null);
    utterance.onerror = () => setSpeakingKey(null);

    setSpeakingKey(key);
    window.speechSynthesis.speak(utterance);
  };

  const saveToLibrary = (titleText: string, newPanels: ComicPanel[]) => {
    const newItem: SavedComic = {
      id: String(Date.now()),
      title: titleText.trim().slice(0, 48) || "Новый комикс",
      style,
      layoutMode,
      createdAt: new Date().toLocaleString("ru-RU"),
      panels: newPanels,
    };
    const updated = [newItem, ...library].slice(0, 12);
    setLibrary(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Игнорируем переполнение localStorage
    }
  };

  const handleGenerate = async () => {
    if (!storyText.trim()) {
      setError("Введите отрывок произведения или выберите пример ниже.");
      return;
    }

    setLoading(true);
    setError(null);
    setOpenKzHints({});
    setShowAllKz(false);
    setFocusedPanel(1);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storyText, style }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Ошибка при генерации комикса.");
      }

      const generatedPanels: ComicPanel[] = data.panels || [];
      setPanels(generatedPanels);
      if (generatedPanels.length > 0) {
        saveToLibrary(storyText, generatedPanels);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Не удалось создать комикс."
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleHint = (panelNumber: number) => {
    setOpenKzHints((prev) => ({
      ...prev,
      [panelNumber]: !prev[panelNumber],
    }));
  };

  const openFromLibrary = (item: SavedComic) => {
    setStyle(item.style);
    if (
      item.layoutMode === "split" ||
      item.layoutMode === "stack" ||
      item.layoutMode === "focus"
    ) {
      setLayoutMode(item.layoutMode);
    }
    setFocusedPanel(1);
    setPanels(item.panels);
    setActiveTab("studio");
    setError(null);
  };

  const deleteFromLibrary = (id: string) => {
    const updated = library.filter((item) => item.id !== id);
    setLibrary(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Игнорируем ошибку записи
    }
  };
  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: "#f3ece0", color: "#2b241d" }}
    >
      <header
        style={{
          borderBottom: "2px solid #2b241d",
          backgroundColor: "#fffdf9",
        }}
      >
        <div className="max-w-5xl w-full mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Книга → Комикс</h1>
            <p className="text-xs" style={{ color: "#5c4d3c" }}>
              Литературный разбор в 2 кадрах (RU / KZ)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("studio")}
              style={getBtnStyle(activeTab === "studio")}
              className="px-3 py-1.5 text-xs sm:text-sm font-semibold rounded"
            >
              Студия
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("library")}
              style={getBtnStyle(activeTab === "library")}
              className="px-3 py-1.5 text-xs sm:text-sm font-semibold rounded"
            >
              Библиотека ({library.length})
            </button>
            <SoundToggleButton styleName={style} />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6">
        {activeTab === "studio" && (
          <div className="space-y-6">
            <section
              className="rounded-lg p-4 sm:p-5"
              style={{
                backgroundColor: "#fffdf9",
                border: "2px solid #2b241d",
                boxShadow: "4px 4px 0px #2b241d",
              }}
            >
              <div className="mb-3">
                <span
                  className="block text-xs font-bold uppercase mb-2"
                  style={{ color: "#5c4d3c" }}
                >
                  Быстрый старт — выберите фрагмент классики:
                </span>
                <div className="flex flex-wrap gap-2">
                  {QUICK_EXAMPLES.map((ex) => (
                    <button
                      key={ex.label}
                      type="button"
                      disabled={loading}
                      onClick={() => setStoryText(ex.text)}
                      style={{
                        backgroundColor: "#f3ece0",
                        color: "#2b241d",
                        border: "2px solid #2b241d",
                        boxShadow: "2px 2px 0px #2b241d",
                        cursor: loading ? "not-allowed" : "pointer",
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded"
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                value={storyText}
                onChange={(e) => setStoryText(e.target.value)}
                rows={4}
                placeholder="Вставьте отрывок из произведения (1–3 предложения)..."
                style={{
                  backgroundColor: "#fffdf9",
                  color: "#2b241d",
                  border: "2px solid #2b241d",
                }}
                className="w-full p-3 rounded text-sm mb-4"
              />

              <div className="space-y-3 mb-4">
                <div>
                  <span
                    className="block text-xs font-bold uppercase mb-1.5"
                    style={{ color: "#5c4d3c" }}
                  >
                    Стиль иллюстраций:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {STYLES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={loading}
                        onClick={() => setStyle(s.id)}
                        style={getBtnStyle(style === s.id)}
                        className="px-3 py-1.5 text-xs sm:text-sm font-semibold rounded"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span
                    className="block text-xs font-bold uppercase mb-1.5"
                    style={{ color: "#5c4d3c" }}
                  >
                    Формат кадров:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {FORMATS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        disabled={loading}
                        onClick={() => setLayoutMode(f.id)}
                        style={getBtnStyle(layoutMode === f.id)}
                        className="px-3 py-1.5 text-xs sm:text-sm font-semibold rounded"
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={loading}
                  style={{
                    backgroundColor: "#2b241d",
                    color: "#fffdf9",
                    border: "2px solid #2b241d",
                    boxShadow: "2px 2px 0px #2b241d",
                    opacity: loading ? 0.6 : 1,
                    cursor: loading ? "not-allowed" : "pointer",
                  }}
                  className="px-5 py-2 text-sm font-semibold rounded"
                >
                  {loading ? "Создаю 2 кадра..." : "Создать комикс"}
                </button>
              </div>

              {error && (
                <div
                  className="mt-4 p-3 rounded text-sm font-medium"
                  style={{
                    border: "2px solid #991b1b",
                    backgroundColor: "#fef2f2",
                    color: "#7f1d1d",
                  }}
                >
                  {error}
                </div>
              )}
            </section>
            {panels.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold">Готовый комикс (2 кадра)</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {layoutMode === "focus" && (
                      <>
                        <button
                          type="button"
                          onClick={() => setFocusedPanel(1)}
                          style={getBtnStyle(focusedPanel === 1)}
                          className="px-3 py-1.5 text-xs font-semibold rounded"
                        >
                          Кадр 1
                        </button>
                        <button
                          type="button"
                          onClick={() => setFocusedPanel(2)}
                          style={getBtnStyle(focusedPanel === 2)}
                          className="px-3 py-1.5 text-xs font-semibold rounded"
                        >
                          Кадр 2
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowAllKz((prev) => !prev)}
                      style={getBtnStyle(showAllKz)}
                      className="px-3 py-1.5 text-xs font-semibold rounded"
                    >
                      {showAllKz
                        ? "Скрыть казахский перевод"
                        : "Показать перевод KZ"}
                    </button>
                  </div>
                </div>

                <div
                  className={
                    layoutMode === "split"
                      ? "grid grid-cols-1 md:grid-cols-2 gap-6"
                      : "grid grid-cols-1 max-w-2xl mx-auto gap-6"
                  }
                >
                  {panels
                    .filter((panel) =>
                      layoutMode === "focus"
                        ? panel.panelNumber === focusedPanel
                        : true
                    )
                    .map((panel) => {
                      const showKz =
                        showAllKz || !!openKzHints[panel.panelNumber];
                      const ruKey = `ru-${panel.panelNumber}`;
                      const kzKey = `kz-${panel.panelNumber}`;

                      return (
                        <article
                          key={panel.panelNumber}
                          className="rounded-lg overflow-hidden flex flex-col"
                          style={{
                            backgroundColor: "#fffdf9",
                            border: "2px solid #2b241d",
                            boxShadow: "4px 4px 0px #2b241d",
                          }}
                        >
                          <div
                            className="px-4 py-2 flex items-center justify-between gap-2"
                            style={{
                              borderBottom: "2px solid #2b241d",
                              backgroundColor: "#f3ece0",
                            }}
                          >
                            <span className="font-bold text-sm">
                              Кадр {panel.panelNumber}
                            </span>
                            <span
                              className="text-xs italic text-right"
                              style={{ color: "#5c4d3c" }}
                            >
                              {panel.caption}
                            </span>
                          </div>

                          <div
                            className="relative aspect-square w-full"
                            style={{ backgroundColor: "#e5d8c3" }}
                          >
                            {panel.imageUrl ? (
                              <img
                                src={panel.imageUrl}
                                alt={`Кадр ${panel.panelNumber}`}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div
                                className="w-full h-full flex items-center justify-center text-sm"
                                style={{ color: "#5c4d3c" }}
                              >
                                Иллюстрация загружается...
                              </div>
                            )}
                          </div>

                          <div className="p-4 flex-1 flex flex-col gap-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSpeak(panel.dialogue, "ru-RU", ruKey)
                                }
                                style={getBtnStyle(speakingKey === ruKey)}
                                className="px-3 py-1.5 text-xs font-semibold rounded"
                              >
                                {speakingKey === ruKey
                                  ? "Стоп озвучки"
                                  : "Озвучить реплику"}
                              </button>

                              <RegeneratePanelButton
                                imagePrompt={panel.imagePrompt}
                                styleName={style}
                                panelNumber={panel.panelNumber}
                                caption={panel.caption}
                                onImageUpdated={(newUrl) => {
                                  setPanels((prev) =>
                                    prev.map((item) =>
                                      item.panelNumber === panel.panelNumber
                                        ? { ...item, imageUrl: newUrl }
                                        : item
                                    )
                                  );
                                }}
                              />
                            </div>

                            <p className="text-sm font-medium leading-relaxed">
                              «{panel.dialogue}»
                            </p>

                            <button
                              type="button"
                              onClick={() => toggleHint(panel.panelNumber)}
                              className="self-start text-xs font-semibold underline"
                              style={{ color: "#5c4d3c" }}
                            >
                              {showKz
                                ? "Скрыть перевод и словарь KZ"
                                : "Перевод и словарь KZ"}
                            </button>

                            {showKz && (
                              <div
                                className="p-3 rounded text-xs space-y-2"
                                style={{
                                  backgroundColor: "#f3ece0",
                                  border: "1px solid #2b241d",
                                }}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p>
                                    <strong>KZ:</strong> {panel.kzTranslation}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSpeak(
                                        panel.kzTranslation,
                                        "kk-KZ",
                                        kzKey
                                      )
                                    }
                                    style={getBtnStyle(speakingKey === kzKey)}
                                    className="px-2 py-1 text-[11px] font-semibold rounded shrink-0"
                                  >
                                    {speakingKey === kzKey ? "Стоп" : "KZ голос"}
                                  </button>
                                </div>
                                <p style={{ color: "#5c4d3c" }}>
                                  <strong>Словарь:</strong> {panel.kzWordHint}
                                </p>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                </div>
              </section>
            )}
          </div>
        )}

        {activeTab === "library" && (
          <section className="space-y-4">
            <h2 className="text-lg font-bold">Сохранённые комиксы</h2>
            {library.length === 0 ? (
              <div
                className="p-6 rounded-lg text-sm"
                style={{
                  backgroundColor: "#fffdf9",
                  border: "2px solid #2b241d",
                  boxShadow: "4px 4px 0px #2b241d",
                  color: "#5c4d3c",
                }}
              >
                Пока нет сохранённых комиксов. Создайте первый во вкладке
                «Студия».
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {library.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-lg flex flex-col justify-between gap-3"
                    style={{
                      backgroundColor: "#fffdf9",
                      border: "2px solid #2b241d",
                      boxShadow: "4px 4px 0px #2b241d",
                    }}
                  >
                    <div>
                      <h3 className="font-bold text-sm">{item.title}</h3>
                      <p className="text-xs" style={{ color: "#5c4d3c" }}>
                        {item.createdAt} • {item.panels.length} кадра
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openFromLibrary(item)}
                        style={getBtnStyle(true)}
                        className="px-3 py-1.5 text-xs font-semibold rounded"
                      >
                        Открыть
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFromLibrary(item.id)}
                        style={getBtnStyle(false)}
                        className="px-3 py-1.5 text-xs font-semibold rounded"
                      >
                        Удалить
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}