import React, { useEffect, useRef, useState } from "react";
import { Download, Printer, RefreshCw, X, FileText } from "lucide-react";

const ResumePreviewModal = ({
  isOpen,
  onClose,
  interviewId,
  fetchResumePreview,
  getResumePdf,
}) => {
  const [resumeHtml, setResumeHtml] = useState("");
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [previewError, setPreviewError] = useState(null);
  const iframeRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !interviewId || resumeHtml || previewError) {
      return undefined;
    }

    let cancelled = false;
    const loadPreview = async () => {
      setIsLoadingPreview(true);
      setPreviewError(null);
      try {
        const result = await fetchResumePreview({
          interviewId,
          regenerate: false,
        });
        if (!cancelled) {
          setResumeHtml(result?.html || "");
        }
      } catch (err) {
        if (!cancelled) {
          setPreviewError(
            err?.response?.data?.message ||
              "Unable to generate resume preview. Please try again.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingPreview(false);
        }
      }
    };

    loadPreview();

    return () => {
      cancelled = true;
    };
  }, [isOpen, interviewId, resumeHtml, previewError, fetchResumePreview]);

  if (!isOpen) return null;

  const handleRegenerate = async () => {
    if (!interviewId || isRegenerating || isLoadingPreview) return;
    setIsRegenerating(true);
    setPreviewError(null);
    try {
      const result = await fetchResumePreview({
        interviewId,
        regenerate: true,
      });
      setResumeHtml(result?.html || "");
    } catch (err) {
      setPreviewError(
        err?.response?.data?.message || "Unable to regenerate resume preview.",
      );
    } finally {
      setIsRegenerating(false);
    }
  };

  const handlePrint = () => {
    if (!iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.focus();
    iframeRef.current.contentWindow.print();
  };

  const handleDownloadPdf = async () => {
    if (!interviewId || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      await getResumePdf(interviewId, false);
    } catch {
      // Toast handled by useInterview
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const isBusy = isLoadingPreview || isRegenerating;

  return (
    <div
      className="resume-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="resume-modal-title"
    >
      <div className="resume-modal" onClick={(e) => e.stopPropagation()}>
        <header className="resume-modal__header">
          <div className="resume-modal__title-wrap">
            <FileText size={18} className="resume-modal__icon" />
            <h3 id="resume-modal-title">AI-Tailored Resume Preview</h3>
          </div>

          <div className="resume-modal__actions">
            <button
              type="button"
              className="modal-btn modal-btn--secondary"
              onClick={handleRegenerate}
              disabled={isBusy}
            >
              <RefreshCw size={15} className={isBusy ? "spin" : ""} />
              <span>{isRegenerating ? "Regenerating..." : "Regenerate"}</span>
            </button>

            <button
              type="button"
              className="modal-btn modal-btn--secondary"
              onClick={handlePrint}
              disabled={isBusy || !resumeHtml}
            >
              <Printer size={15} />
              <span>Print / Save PDF (Browser)</span>
            </button>

            <button
              type="button"
              className="modal-btn modal-btn--primary"
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf || isBusy}
            >
              <Download size={15} />
              <span>
                {isDownloadingPdf ? "Downloading..." : "Download PDF"}
              </span>
            </button>

            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close modal"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="resume-modal__body">
          {isBusy ? (
            <div className="resume-modal__state">
              <div className="resume-modal__spinner" aria-hidden="true" />
              <p>
                {isRegenerating
                  ? "Regenerating your tailored resume..."
                  : "Rendering your tailored resume preview..."}
              </p>
            </div>
          ) : previewError ? (
            <div className="resume-modal__state">
              <p className="resume-modal__error">{previewError}</p>
              <button
                type="button"
                className="modal-btn modal-btn--primary"
                onClick={() => setPreviewError(null)}
              >
                Retry Preview
              </button>
            </div>
          ) : resumeHtml ? (
            <div className="resume-modal__frame-wrap">
              <iframe
                ref={iframeRef}
                srcDoc={resumeHtml}
                title="AI Resume Preview"
                className="resume-modal__iframe"
              />
            </div>
          ) : (
            <div className="resume-modal__state">
              <p>No resume HTML available yet.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResumePreviewModal;
