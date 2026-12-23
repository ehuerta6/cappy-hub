"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import NextImage from "next/image";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Maximize2,
  Minimize2,
  QrCode,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import { CappyMascot } from "@/components/cappy-mascot";
import { emitToast } from "@/components/toast-region";
import {
  dialogContentClassName,
  dialogDescriptionClassName,
  dialogFooterClassName,
  dialogHeaderClassName,
  dialogSurfaceClassName,
  dialogTitleClassName,
} from "@/components/ui";

export default function EventQrCode({
  token,
  name,
  date,
}: {
  token: string;
  name: string;
  date: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const displayRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  const [origin, setOrigin] = useState("");
  const [image, setImage] = useState("");
  const [downloadImage, setDownloadImage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const checkInPath = `/check-in/${token}`;
  const fullUrl = origin ? `${origin}${checkInPath}` : checkInPath;

  const generateQr = useCallback(async () => {
    const currentOrigin = window.location.origin;
    setOrigin(currentOrigin);
    setLoading(true);
    setError("");

    try {
      const targetUrl = `${currentOrigin}${checkInPath}`;
      const qr = await QRCode.toDataURL(targetUrl, {
        margin: 2,
        width: 560,
        color: { dark: "#09090b", light: "#ffffff" },
      });
      setImage(qr);

      const loadOptionalImage = (src: string) =>
        new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = src;
        });

      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 830;
      const context = canvas.getContext("2d");
      if (!context) return;

      const qrImage = new Image();
      qrImage.src = qr;
      const [, cicLogo, cappySprite] = await Promise.all([
        new Promise<void>((resolve, reject) => {
          qrImage.onload = () => resolve();
          qrImage.onerror = () =>
            reject(new Error("Could not prepare Event QR"));
        }),
        loadOptionalImage("/icons/icon-192.png"),
        loadOptionalImage("/mascot/cappy_ticket_events.png"),
      ]);

      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);

      // CIC brand header
      const headerLabel = "CODING INTERVIEW CLUB · EVENT CHECK-IN";
      context.font =
        "700 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      const labelWidth = context.measureText(headerLabel).width;
      const logoSize = cicLogo ? 28 : 0;
      const logoGap = cicLogo ? 10 : 0;
      const totalHeaderWidth = logoSize + logoGap + labelWidth;
      const headerStartX = (canvas.width - totalHeaderWidth) / 2;
      if (cicLogo) {
        context.drawImage(cicLogo, headerStartX, 34, logoSize, logoSize);
      }
      context.fillStyle = "#2563eb";
      context.textAlign = "left";
      context.textBaseline = "middle";
      context.fillText(headerLabel, headerStartX + logoSize + logoGap, 48);
      context.textBaseline = "alphabetic";

      // QR code (quiet zone untouched)
      context.drawImage(qrImage, 80, 82, 560, 560);

      context.fillStyle = "#18181b";
      context.textAlign = "center";
      context.font =
        "600 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      const displayName = name.length > 48 ? `${name.slice(0, 47)}…` : name;
      context.fillText(displayName, 360, 694, 640);

      context.fillStyle = "#52525b";
      context.font =
        "500 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      context.fillText(date, 360, 734, 640);

      const footerLabel = "Scan to check in · Cappy Hub";
      context.font =
        "500 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      const footerWidth = context.measureText(footerLabel).width;
      const cappyH = cappySprite ? 34 : 0;
      const cappyW = cappySprite
        ? Math.round((cappySprite.width / cappySprite.height) * cappyH)
        : 0;
      const footerGap = cappySprite ? 8 : 0;
      const footerStartX =
        (canvas.width - (cappyW + footerGap + footerWidth)) / 2;
      if (cappySprite) {
        context.imageSmoothingEnabled = false;
        context.drawImage(cappySprite, footerStartX, 756, cappyW, cappyH);
        context.imageSmoothingEnabled = true;
      }
      context.fillStyle = "#71717a";
      context.textAlign = "left";
      context.textBaseline = "middle";
      context.fillText(footerLabel, footerStartX + cappyW + footerGap, 775);
      context.textBaseline = "alphabetic";

      setDownloadImage(canvas.toDataURL("image/png"));
    } catch {
      setError("Could not generate the QR code. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [checkInPath, date, name]);

  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(document.fullscreenElement === displayRef.current);
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  function openModal() {
    dialogRef.current?.showModal();
    if (!image && !loading) void generateQr();
  }

  function closeModal() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    dialogRef.current?.close();
  }

  async function toggleFullscreen() {
    const element = displayRef.current;
    if (!element) return;
    try {
      if (document.fullscreenElement === element) {
        await document.exitFullscreen();
      } else if (element.requestFullscreen) {
        await element.requestFullscreen();
      } else {
        emitToast("Full screen is not supported in this browser", "error");
      }
    } catch {
      emitToast("Could not enter full screen mode", "error");
    }
  }

  async function copyCheckInLink() {
    const urlToCopy =
      typeof window !== "undefined"
        ? `${window.location.origin}${checkInPath}`
        : fullUrl;
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      emitToast("Check-in link copied");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      emitToast("Could not copy check-in link", "error");
    }
  }

  const safeFileSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="button-secondary inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium lg:min-h-0"
      >
        <QrCode aria-hidden="true" size={15} />
        <span>QR Code</span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClick={(event) => {
          if (event.target === dialogRef.current) closeModal();
        }}
        className={dialogSurfaceClassName}
      >
        <div className={dialogContentClassName}>
          <div className="flex items-start justify-between gap-3">
            <div className={dialogHeaderClassName}>
              <h2 id={titleId} className={dialogTitleClassName}>
                Event check-in QR
              </h2>
              <p id={descriptionId} className={dialogDescriptionClassName}>
                Officers and Members scan this code to record attendance. The QR
                stays the same if the Event is renamed or rescheduled.
              </p>
            </div>
            <button
              type="button"
              onClick={closeModal}
              aria-label="Close QR code dialog"
              className="button-secondary inline-flex size-9 shrink-0 items-center justify-center rounded-md border p-0"
            >
              <X aria-hidden="true" size={16} />
            </button>
          </div>

          {error ? (
            <div
              role="alert"
              className="feedback-message feedback-error flex flex-wrap items-center justify-between gap-3 rounded-md border px-3.5 py-3 text-sm"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void generateQr()}
                className="button-secondary !min-h-8 rounded-md border px-2.5 py-1 text-xs font-medium"
              >
                Retry
              </button>
            </div>
          ) : (
            <div
              ref={displayRef}
              className="flex flex-col items-center justify-center rounded-lg border border-border bg-white p-6 text-center text-zinc-950"
            >
              <div className="mb-3 inline-flex items-center gap-2">
                <NextImage
                  src="/icons/icon-192.png"
                  alt=""
                  aria-hidden="true"
                  width={isFullscreen ? 28 : 22}
                  height={isFullscreen ? 28 : 22}
                  className={
                    isFullscreen ? "size-7 rounded" : "size-5.5 rounded"
                  }
                />
                <span
                  className={
                    isFullscreen
                      ? "text-sm font-semibold uppercase tracking-wide text-blue-600"
                      : "text-xs font-semibold uppercase tracking-wide text-blue-600"
                  }
                >
                  Coding Interview Club · Event Check-in
                </span>
              </div>
              {loading || !image ? (
                <div
                  aria-busy="true"
                  aria-label="Generating QR code"
                  className="flex size-64 items-center justify-center rounded-md bg-zinc-100 text-sm text-zinc-500"
                >
                  Generating QR code…
                </div>
              ) : (
                /* QR is generated locally; its opaque token is the public check-in capability. */
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  className={
                    isFullscreen
                      ? "mx-auto w-full max-w-[28rem] rounded"
                      : "mx-auto w-60 max-w-full rounded sm:w-64"
                  }
                  src={image}
                  alt={`Check-in QR for ${name}`}
                />
              )}
              <div className="mt-4 space-y-1">
                <p
                  className={
                    isFullscreen
                      ? "text-2xl font-semibold tracking-tight text-zinc-950"
                      : "text-base font-semibold tracking-tight text-zinc-950"
                  }
                >
                  {name}
                </p>
                <p
                  className={
                    isFullscreen
                      ? "text-base text-zinc-600"
                      : "text-sm text-zinc-600"
                  }
                >
                  {date}
                </p>
              </div>
              <div className="mt-3 inline-flex items-center gap-2 text-zinc-500">
                <CappyMascot scene="ticket" height={isFullscreen ? 38 : 28} />
                <span
                  className={
                    isFullscreen ? "text-sm font-medium" : "text-xs font-medium"
                  }
                >
                  Scan to check in · Cappy Hub
                </span>
              </div>
              {isFullscreen && (
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  className="mt-6 inline-flex min-h-11 items-center gap-1.5 rounded-md border border-zinc-300 bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-200"
                >
                  <Minimize2 aria-hidden="true" size={15} />
                  <span>Exit full screen</span>
                </button>
              )}
            </div>
          )}

          <div className={dialogFooterClassName}>
            <a
              href={checkInPath}
              target="_blank"
              rel="noopener noreferrer"
              className="button-secondary inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium lg:min-h-0"
            >
              <ExternalLink aria-hidden="true" size={14} />
              <span>Open page</span>
            </a>
            <button
              type="button"
              onClick={() => void copyCheckInLink()}
              className="button-secondary inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium lg:min-h-0"
            >
              {copied ? (
                <Check aria-hidden="true" size={14} className="text-success" />
              ) : (
                <Copy aria-hidden="true" size={14} />
              )}
              <span>{copied ? "Copied" : "Copy link"}</span>
            </button>
            <button
              type="button"
              disabled={!image}
              onClick={() => void toggleFullscreen()}
              className="button-secondary inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium disabled:opacity-50 lg:min-h-0"
            >
              <Maximize2 aria-hidden="true" size={14} />
              <span>Full screen</span>
            </button>
            <a
              aria-disabled={!image}
              className={`button-primary inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium lg:min-h-0 ${
                !image ? "pointer-events-none opacity-50" : ""
              }`}
              href={downloadImage || image || "#"}
              download={`event-qr-${safeFileSlug || token.slice(0, 8)}.png`}
            >
              <Download aria-hidden="true" size={14} />
              <span>Download PNG</span>
            </a>
          </div>
        </div>
      </dialog>
    </>
  );
}
