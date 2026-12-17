"use client";

import React, { useState } from "react";

interface RegeneratePanelButtonProps {
  imagePrompt: string;
  styleName: string;
  panelNumber: number;
  caption: string;
  onImageUpdated: (newImageUrl: string) => void;
}

export default function RegeneratePanelButton({
  imagePrompt,
  styleName,
  panelNumber,
  caption,
  onImageUpdated,
}: RegeneratePanelButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleRegenerate = async () => {
    if (!imagePrompt.trim() || loading) return;
    setLoading(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          singlePanelPrompt: imagePrompt,
          style: styleName,
          panelNumber,
          caption,
        }),
      });
      const data = await res.json();
      if (res.ok && data.imageUrl) {
        onImageUpdated(data.imageUrl);
      }
    } catch {
      // Оставляем текущее изображение при сетевой ошибке
    } finally {
      setLoading(false);
    }
  };

  return (
    <button type="button" onClick={handleRegenerate} disabled={loading}>
      {loading ? "Рисую кадр..." : "Перерисовать кадр"}
    </button>
  );
}