"use client";

import { useEffect, useRef, useState } from "react";

const MAX_DIMENSION = 800;

function compressImageSourceToDataUrl(imgElement, mime = "image/jpeg", quality = 0.85) {
  let width = imgElement.naturalWidth || imgElement.videoWidth || imgElement.width;
  let height = imgElement.naturalHeight || imgElement.videoHeight || imgElement.height;
  if (!width || !height) {
    throw new Error("Could not read image dimensions.");
  }

  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    const scale = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(imgElement, 0, 0, width, height);
  return canvas.toDataURL(mime, quality);
}

export default function PhotoCaptureModal({
  title = "Add Member Photo",
  onCapture,
  onClose,
}) {
  const [mode, setMode] = useState("upload"); // "upload" | "camera"
  const [preview, setPreview] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [error, setError] = useState("");
  const [cameraReady, setCameraReady] = useState(false);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const stopCameraTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (mode !== "camera" || preview) {
      stopCameraTracks();
      return undefined;
    }
    let cancelled = false;

    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Webcam is not available on this device.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch (err) {
        if (!cancelled) {
          setCameraError(err?.message || "Could not access webcam.");
        }
      }
    };
    start();

    return () => {
      cancelled = true;
      stopCameraTracks();
    };
  }, [mode, preview]);

  useEffect(() => () => stopCameraTracks(), []);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setError("Please select a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError("Image file is too large (max 15 MB).");
      return;
    }
    setError("");

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const compressed = compressImageSourceToDataUrl(img, "image/jpeg", 0.85);
          setPreview(compressed);
        } catch (err) {
          setError(err.message || "Failed to process image.");
        }
      };
      img.onerror = () => setError("Could not decode the selected image.");
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSnap = () => {
    if (!videoRef.current) return;
    try {
      const dataUrl = compressImageSourceToDataUrl(videoRef.current, "image/jpeg", 0.86);
      setPreview(dataUrl);
      stopCameraTracks();
      setCameraReady(false);
    } catch (err) {
      setError(err.message || "Failed to capture photo.");
    }
  };

  const handleSave = () => {
    if (!preview) return;
    stopCameraTracks();
    setCameraReady(false);
    onCapture(preview);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="glass max-w-md w-full rounded-3xl p-6 border border-primary/30 shadow-2xl bg-gradient-to-br from-surface-light to-surface">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-white/10">
          <h3 className="text-lg font-bold text-foreground">{title}</h3>
          <button
            type="button"
            onClick={() => {
              stopCameraTracks();
              onClose();
            }}
            className="w-8 h-8 rounded-xl bg-surface-light hover:bg-white/10 text-muted hover:text-foreground flex items-center justify-center"
          >
            ✕
          </button>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={() => {
              setPreview("");
              setError("");
              setCameraError("");
              setCameraReady(false);
              setMode("upload");
            }}
            className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
              mode === "upload"
                ? "bg-primary/20 text-primary-light border-primary/40"
                : "bg-surface border-white/10 text-muted hover:text-foreground"
            }`}
          >
            📁 Upload File
          </button>
          <button
            type="button"
            onClick={() => {
              setPreview("");
              setError("");
              setCameraError("");
              setCameraReady(false);
              setMode("camera");
            }}
            className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
              mode === "camera"
                ? "bg-primary/20 text-primary-light border-primary/40"
                : "bg-surface border-white/10 text-muted hover:text-foreground"
            }`}
          >
            📷 Use Webcam
          </button>
        </div>

        {error && (
          <div className="mb-3 p-2.5 rounded-xl bg-danger/15 border border-danger/30 text-danger text-xs">
            ⚠️ {error}
          </div>
        )}

        {/* Preview Stage */}
        {preview ? (
          <div className="mb-4">
            <div className="aspect-square max-h-64 mx-auto rounded-2xl overflow-hidden border border-white/15 bg-black/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Preview" className="w-full h-full object-cover" />
            </div>
            <div className="flex justify-center mt-3">
              <button
                type="button"
                onClick={() => setPreview("")}
                className="text-xs text-muted hover:text-foreground underline"
              >
                {mode === "camera" ? "Retake Photo" : "Choose a Different Image"}
              </button>
            </div>
          </div>
        ) : mode === "upload" ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="mb-4 border-2 border-dashed border-white/15 hover:border-primary/50 rounded-2xl p-8 text-center cursor-pointer transition-colors bg-surface/40"
          >
            <div className="text-4xl mb-2">🖼️</div>
            <p className="text-sm font-semibold text-foreground">Click to browse photo</p>
            <p className="text-xs text-muted mt-1">JPG, PNG, or WebP (auto-compressed for fast local storage)</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        ) : (
          <div className="mb-4">
            {cameraError ? (
              <div className="p-6 rounded-2xl border border-warning/30 bg-warning/10 text-center text-xs text-warning">
                ⚠️ {cameraError}
              </div>
            ) : (
              <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-black/60 border border-white/10">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {!cameraReady && (
                  <div className="absolute inset-0 flex items-center justify-center text-xs text-muted">
                    Starting camera...
                  </div>
                )}
              </div>
            )}
            {!cameraError && (
              <button
                type="button"
                disabled={!cameraReady}
                onClick={handleSnap}
                className="w-full mt-3 py-2.5 rounded-xl bg-accent hover:bg-accent-light text-black font-bold text-xs transition-all disabled:opacity-50"
              >
                📸 Capture Snapshot
              </button>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              stopCameraTracks();
              onClose();
            }}
            className="px-4 py-2 rounded-xl border border-white/10 text-xs text-muted hover:text-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!preview}
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold disabled:opacity-50"
          >
            Save Photo
          </button>
        </div>
      </div>
    </div>
  );
}
