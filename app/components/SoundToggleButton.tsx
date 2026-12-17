"use client";

import React, { useEffect, useState } from "react";
import { soundEngine, type AmbienceMood } from "../lib/soundEngine";

interface SoundToggleButtonProps {
  styleName?: string;
}

export default function SoundToggleButton({
  styleName = "graphic-novel",
}: SoundToggleButtonProps) {
  const [enabled, setEnabled] = useState(false);

  const resolveMood = (): AmbienceMood => {
    if (styleName === "noir") return "rain";
    if (styleName === "engraving") return "dramatic";
    return "calm";
  };

  const handleToggle = () => {
    if (enabled) {
      soundEngine.stop();
      setEnabled(false);
    } else {
      soundEngine.start(resolveMood());
      soundEngine.playChime();
      setEnabled(true);
    }
  };

  useEffect(() => {
    if (enabled) {
      soundEngine.start(resolveMood());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleName]);

  useEffect(() => {
    return () => {
      soundEngine.stop();
    };
  }, []);

  return (
    <button type="button" onClick={handleToggle}>
      {enabled ? "Звук: Вкл" : "Звук: Выкл"}
    </button>
  );
}