"use client";

import { useEffect, useState } from "react";
import { gymApi } from "@/lib/api";

const photoCache = new Map();

export function primePhotoCache(filename, dataUrl) {
  if (filename && dataUrl) {
    photoCache.set(filename, dataUrl);
  }
}

export function invalidatePhotoCache(filename) {
  if (filename) {
    photoCache.delete(filename);
  }
}

export function useMemberPhoto(filename, previewSrc = "") {
  const [loaded, setLoaded] = useState({ filename: "", url: "" });

  useEffect(() => {
    if (previewSrc || !filename) {
      return undefined;
    }
    if (photoCache.has(filename)) {
      return undefined;
    }
    let cancelled = false;
    gymApi
      .getMemberPhoto(filename)
      .then((res) => {
        if (cancelled) return;
        const url = res?.dataUrl || "";
        if (url) photoCache.set(filename, url);
        setLoaded({ filename, url });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ filename, url: "" });
      });
    return () => {
      cancelled = true;
    };
  }, [filename, previewSrc]);

  if (previewSrc) return previewSrc;
  if (!filename) return "";
  if (photoCache.has(filename)) return photoCache.get(filename);
  return loaded.filename === filename ? loaded.url : "";
}

export default function MemberAvatar({
  name = "?",
  filename = "",
  previewSrc = "",
  size = "md", // "sm" | "md" | "lg" | "xl"
  className = "",
  onClick,
  title,
}) {
  const url = useMemberPhoto(filename, previewSrc);
  const initial = String(name || "?").trim().charAt(0).toUpperCase() || "?";

  const sizeClasses = {
    sm: "w-8 h-8 rounded-xl text-xs",
    md: "w-10 h-10 rounded-xl text-sm",
    lg: "w-14 h-14 rounded-2xl text-xl",
    xl: "w-24 h-24 rounded-3xl text-3xl",
  }[size] || "w-10 h-10 rounded-xl text-sm";

  const baseClass = `relative flex-shrink-0 overflow-hidden flex items-center justify-center font-bold text-white bg-gradient-to-br from-primary to-accent border border-white/10 shadow-md ${sizeClasses} ${
    onClick ? "cursor-pointer hover:scale-105 hover:border-primary/50 transition-transform" : ""
  } ${className}`;

  if (url) {
    return (
      <button
        type="button"
        onClick={onClick ? () => onClick(url) : undefined}
        className={baseClass}
        title={title || name}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={name}
          className="w-full h-full object-cover"
          draggable={false}
        />
      </button>
    );
  }

  return (
    <div
      onClick={onClick ? () => onClick("") : undefined}
      className={baseClass}
      title={title || name}
    >
      {initial}
    </div>
  );
}

export function PhotoLightbox({ name, url, onClose }) {
  if (!url) return null;
  return (
    <div
      className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-md flex items-center justify-center p-6 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative max-w-lg w-full glass rounded-3xl p-4 border border-white/15 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3 px-1">
          <p className="font-bold text-foreground truncate">{name || "Member Photo"}</p>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-surface-light hover:bg-white/10 text-muted hover:text-foreground flex items-center justify-center"
          >
            ✕
          </button>
        </div>
        <div className="rounded-2xl overflow-hidden bg-black/40 flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={name || "Member"}
            className="max-h-[70vh] w-auto object-contain"
          />
        </div>
      </div>
    </div>
  );
}
