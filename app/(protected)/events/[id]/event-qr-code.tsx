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
} from "lucide-react";
import QRCode from "qrcode";
import { CappyMascot } from "@/components/mascot/cappy-mascot";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { emitToast } from "@/components/ui/toast-region";
import { buttonClassName, dialogFooterClassName } from "@/components/ui";

export default function EventQrCode({
  token,
  name,
  date,
}: {
  token: string;
  name: string;
  date: string;
}) {
  const displayRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState("");
  const [images, setImages] = useState<{ preview: string; download: string }>();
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
      if (!context) throw new Error("Canvas unavailable");

      const qrImage = new Image();
      const [, cicLogo, cappySprite] = await Promise.all([
        new Promise<void>((resolve, reject) => {
          qrImage.onload = () => resolve();
          qrImage.onerror = () =>
            reject(new Error("Could not prepare Event QR"));
          qrImage.src = qr;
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

      const download = canvas.toDataURL("image/png");
      if (!download.startsWith("data:image/png"))
        throw new Error("PNG unavailable");
      setImages({ preview: qr, download });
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
    setOpen(true);
    if (!images && !loading) void generateQr();
  }

  function closeModal() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    setOpen(false);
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
        className={buttonClassName({ variant: "secondary" })}
      >
        <QrCode aria-hidden="true" size={15} />
        <span>QR Code</span>
      </button>

      <ModalDialog
        open={open}
        onClose={closeModal}
        title="Event check-in QR"
        description="Officers and Members scan this code to record attendance. The QR stays the same if the Event is renamed or rescheduled."
        titleId={titleId}
        descriptionId={descriptionId}
        closeLabel="Close QR code dialog"
      >
        {error ? (
          <div
            role="alert"
            className="feedback-message feedback-error flex flex-wrap items-center justify-between gap-3 rounded-md border px-3.5 py-3 text-sm"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void generateQr()}
              className={buttonClassName({ variant: "secondary", size: "sm" })}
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
                className={isFullscreen ? "size-7 rounded" : "size-5.5 rounded"}
              />
              <span
                className={
                  isFullscreen
                    ? "text-sm font-semibold uppercase tracking-wider text-blue-600"
                    : "text-xs font-semibold uppercase tracking-wider text-blue-600"
                }
              >
                Coding Interview Club · Event Check-in
              </span>
            </div>
            {loading || !images ? (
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
                src={images.preview}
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
            className={buttonClassName({ variant: "secondary" })}
          >
            <ExternalLink aria-hidden="true" size={14} />
            <span>Open page</span>
          </a>
          <button
            type="button"
            onClick={() => void copyCheckInLink()}
            className={buttonClassName({ variant: "secondary" })}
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
            disabled={!images}
            onClick={() => void toggleFullscreen()}
            className={buttonClassName({
              variant: "secondary",
              className: "gap-1.5 disabled:opacity-50",
            })}
          >
            <Maximize2 aria-hidden="true" size={14} />
            <span>Full screen</span>
          </button>
          <a
            aria-disabled={!images}
            className={buttonClassName({
              variant: "primary",
              className: `gap-1.5 ${!images ? "pointer-events-none opacity-50" : ""}`,
            })}
            href={images?.download}
            download={`event-qr-${safeFileSlug || token.slice(0, 8)}.png`}
          >
            <Download aria-hidden="true" size={14} />
            <span>Download PNG</span>
          </a>
        </div>
      </ModalDialog>
    </>
  );
}
