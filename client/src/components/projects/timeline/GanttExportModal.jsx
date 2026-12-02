// client/src/components/projects/timeline/GanttExportModal.jsx
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Printer,
  Download,
  ZoomIn,
  ZoomOut,
  Layers,
  Calendar,
  Sliders,
  CheckCircle2,
  Info,
  AlertTriangle
} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from '../../ui/ModalPortal';
import { buildSinglePageScheduleMatrix, generateA3GanttPdf } from '../../../utils/a3GanttPdfEngine';
import GanttPrintPreview from './GanttPrintPreview';

function GanttExportModalBody({ onClose, tasks = [], project = {}, config = {} }) {
  // Configuration options state
  // 'custom' = uncompressed continuous plotter (default)
  // 'A3' = fit to single A3 sheet
  // 'A4' = fit to single A4 sheet
  const [paperSize, setPaperSize] = useState('custom');
  const [orientation, setOrientation] = useState('landscape');
  const [timelineScale, setTimelineScale] = useState('auto'); // 'auto', 'monthly', 'weekly'
  const [activityGrouping, setActivityGrouping] = useState('groups'); // 'groups', 'floors', 'none'

  // Feature Toggles
  const [includeSidebar, setIncludeSidebar] = useState(true);
  const [includeDuration, setIncludeDuration] = useState(true);
  const [includeDates, setIncludeDates] = useState(true);
  const [includeStatus, setIncludeStatus] = useState(true);
  const [includeColorLegend, setIncludeColorLegend] = useState(true);
  const [includeProjectDetails, setIncludeProjectDetails] = useState(true);
  const [includePageNumbers, setIncludePageNumbers] = useState(true);

  // Preview Viewport Controls
  const [zoomLevel, setZoomLevel] = useState(0.55); // Default comfortable overview
  const [isExporting, setIsExporting] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  // Capture a stable timestamp for this modal session so zoom/re-renders do not regenerate the document
  const [exportTimestamp] = useState(() => new Date());

  const isMountedRef = useRef(true);
  const exportLockRef = useRef(false);
  const printLockRef = useRef(false);
  const afterPrintCleanupRef = useRef(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (afterPrintCleanupRef.current) {
        afterPrintCleanupRef.current();
      }
    };
  }, []);

  // Consolidated options object
  const exportOptions = useMemo(() => ({
    paperSize,
    orientation,
    timelineScale,
    activityGrouping,
    includeSidebar,
    includeDuration,
    includeDates,
    includeStatus,
    includeColorLegend,
    includeProjectDetails,
    includePageNumbers,
    fitToPaper: paperSize !== 'custom'
  }), [
    paperSize,
    orientation,
    timelineScale,
    activityGrouping,
    includeSidebar,
    includeDuration,
    includeDates,
    includeStatus,
    includeColorLegend,
    includeProjectDetails,
    includePageNumbers
  ]);

  const projectName = project?.name || 'Construction Project';
  const projectClientName = project?.client_name || project?.client_display_name || 'Design Studio 16 Client';
  const projectLocation = project?.location || project?.city || 'Project Site';
  const projectStartDate = project?.start_date || (tasks[0] ? tasks[0].planned_start_date : null);
  const publishedVersion = config?.published_version || 1;

  // Combined project metadata keyed by primitive values to ignore unstable parent object identities
  const projectMetadata = useMemo(() => ({
    name: projectName,
    client_name: projectClientName,
    location: projectLocation,
    start_date: projectStartDate,
    published_version: publishedVersion,
    exportDate: exportTimestamp
  }), [projectName, projectClientName, projectLocation, projectStartDate, publishedVersion, exportTimestamp]);

  // Compute Single-Page schedule composition safely
  const scheduleResult = useMemo(() => {
    try {
      const matrix = buildSinglePageScheduleMatrix(tasks, exportOptions, projectMetadata);
      return { matrix, error: null };
    } catch (err) {
      console.error('Schedule matrix preparation error:', err);
      return {
        matrix: null,
        error: err?.message || 'Failed to prepare construction schedule document.'
      };
    }
  }, [tasks, exportOptions, projectMetadata]);

  const scheduleMatrix = scheduleResult.matrix;
  const preparationError = scheduleResult.error;
  const activePageData = scheduleMatrix?.pages?.[0] || null;
  const layoutDimensions = scheduleMatrix?.layoutDimensions || { width: 0, height: 0 };
  const isReady = Boolean(!preparationError && activePageData);

  // Export to Single-Page Vector PDF
  const handleDownloadPdf = useCallback(async () => {
    if (exportLockRef.current || !isReady || !scheduleMatrix) return;
    exportLockRef.current = true;
    setIsExporting(true);
    const toastId = toast.loading('Generating complete single-page Gantt chart PDF...');
    try {
      // Yield to event loop so loading toast paints before synchronous jsPDF draw
      await new Promise((resolve) => setTimeout(resolve, 60));
      if (!isMountedRef.current) {
        toast.dismiss(toastId);
        return;
      }

      const doc = await generateA3GanttPdf(scheduleMatrix, exportOptions);
      const cleanProjectName = (projectMetadata.name || 'Project').replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `${cleanProjectName}_Complete_Schedule_${layoutDimensions.width}x${layoutDimensions.height}mm.pdf`;

      doc.save(filename);
      toast.success(
        `Complete schedule exported successfully as 1-page PDF (${layoutDimensions.width}×${layoutDimensions.height} mm)`,
        { id: toastId }
      );
    } catch (err) {
      console.error('PDF export error:', err);
      toast.error(err.message || 'Failed to generate PDF', { id: toastId });
    } finally {
      exportLockRef.current = false;
      if (isMountedRef.current) {
        setIsExporting(false);
      }
    }
  }, [isReady, scheduleMatrix, exportOptions, projectMetadata.name, layoutDimensions.width, layoutDimensions.height]);

  // Direct Browser Print operating on the prepared document without closing the modal
  const handlePrintSchedule = useCallback(() => {
    if (printLockRef.current) return;
    if (!isReady) {
      toast.error(preparationError || 'Schedule preview is not ready to print yet.');
      return;
    }

    printLockRef.current = true;
    setIsPrinting(true);

    const cleanupPrintMode = () => {
      document.body.classList.remove('ds16-print-modal-only');
      window.removeEventListener('afterprint', cleanupPrintMode);
      afterPrintCleanupRef.current = null;
      printLockRef.current = false;
      if (isMountedRef.current) {
        setIsPrinting(false);
      }
    };

    if (afterPrintCleanupRef.current) {
      afterPrintCleanupRef.current();
    }
    afterPrintCleanupRef.current = cleanupPrintMode;

    document.body.classList.add('ds16-print-modal-only');
    window.addEventListener('afterprint', cleanupPrintMode);

    try {
      window.print();
    } catch (err) {
      console.error('Print dialog failed:', err);
      toast.error('Unable to open browser print dialog');
      cleanupPrintMode();
    }
  }, [isReady, preparationError]);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="ds16-modal-print-dialog bg-slate-100 rounded-xl sm:rounded-2xl shadow-2xl border border-slate-300 w-full max-w-[1580px] h-[94vh] sm:h-[95vh] flex flex-col overflow-hidden"
    >
      {/* Top Header Bar */}
      <div className="no-print bg-slate-900 text-white px-3 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-lg bg-[#E05A1E] flex items-center justify-center font-bold text-white shadow-sm flex-shrink-0">
            <Printer size={16} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 id="gantt-export-modal-title" className="font-bold text-xs sm:text-sm tracking-tight truncate">
                Complete Construction Schedule Exporter
              </h3>
              <span className="hidden md:inline-flex bg-emerald-950 text-emerald-400 border border-emerald-500/30 text-[10px] font-mono px-2 py-0.5 rounded-full font-bold items-center gap-1 flex-shrink-0">
                <CheckCircle2 size={10} /> Exactly 1 Complete Page
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 truncate">
              {projectMetadata.name} · {tasks.length} Activities{activePageData?.slice?.label ? ` · ${activePageData.slice.label}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={handlePrintSchedule}
            disabled={!isReady || isPrinting}
            className="px-2.5 sm:px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="Print Prepared Schedule"
          >
            <Printer size={14} />
            <span className="hidden sm:inline">{isPrinting ? 'Printing...' : 'Print'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={!isReady || isExporting}
            className="btn-primary text-xs py-1.5 px-2.5 sm:px-3.5 flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            title="Download Complete PDF (1 Page)"
          >
            <Download size={14} />
            <span className="hidden md:inline">{isExporting ? 'Generating PDF...' : 'Download Complete PDF (1 Page)'}</span>
            <span className="md:hidden">{isExporting ? 'Generating...' : 'PDF'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            title="Close Exporter"
            aria-label="Close Exporter"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Main Body: Configuration Sidebar (Left / Top on mobile) + Document Viewer (Right / Bottom on mobile) */}
      <div className="ds16-modal-print-body flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* ─── Left Configuration Sidebar ─────────────────────────────── */}
        <div className="no-print w-full lg:w-80 xl:w-88 max-h-[38vh] sm:max-h-[42vh] lg:max-h-none border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col justify-between overflow-y-auto flex-shrink-0 p-3.5 sm:p-4 space-y-4 sm:space-y-5">
          <div className="space-y-4 sm:space-y-5">
            {/* Paper Format Section */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Sliders size={13} className="text-[#E05A1E]" />
                Page Sizing &amp; Layout Model
              </label>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setPaperSize('custom')}
                  className={`w-full p-2.5 rounded-xl border text-left transition-all ${
                    paperSize === 'custom'
                      ? 'border-[#E05A1E] bg-orange-50/70 shadow-xs ring-1 ring-[#E05A1E]/30'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                      Continuous Full Plotter
                      <span className="bg-[#E05A1E] text-white text-[9px] px-1.5 py-0.5 rounded font-bold">Recommended</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Auto-calculates uncompressed dimensions ({layoutDimensions.width} × {layoutDimensions.height} mm) so all {tasks.length} activities and dates remain 100% legible.
                  </p>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaperSize('A3')}
                    className={`p-2 rounded-lg border text-xs font-semibold flex flex-col text-left transition-all ${
                      paperSize === 'A3'
                        ? 'border-[#E05A1E] bg-orange-50 text-[#E05A1E]'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="font-bold">A3 Single Sheet</span>
                    <span className="text-[10px] text-slate-400">420 × 297 mm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperSize('A4')}
                    className={`p-2 rounded-lg border text-xs font-semibold flex flex-col text-left transition-all ${
                      paperSize === 'A4'
                        ? 'border-[#E05A1E] bg-orange-50 text-[#E05A1E]'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="font-bold">A4 Single Sheet</span>
                    <span className="text-[10px] text-slate-400">297 × 210 mm</span>
                  </button>
                </div>

                {paperSize !== 'custom' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setOrientation('landscape')}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition-colors ${
                        orientation === 'landscape'
                          ? 'border-[#E05A1E] bg-orange-50 text-[#E05A1E]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Landscape
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrientation('portrait')}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition-colors ${
                        orientation === 'portrait'
                          ? 'border-[#E05A1E] bg-orange-50 text-[#E05A1E]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Portrait
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Timeline Scale & Grouping */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar size={13} className="text-[#E05A1E]" />
                Timeline Scale &amp; Grouping
              </label>

              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 block">Date Scale:</span>
                <select
                  value={timelineScale}
                  onChange={(e) => setTimelineScale(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-slate-700 focus:outline-none focus:border-[#E05A1E]"
                >
                  <option value="auto">Automatic (Optimal Fit)</option>
                  <option value="weekly">Weekly View (Detailed 7-Day Subdivisions)</option>
                  <option value="monthly">Monthly View (Calendar Months)</option>
                </select>
              </div>

              <div className="space-y-1 pt-1">
                <span className="text-[11px] font-semibold text-slate-600 block">Activity Grouping:</span>
                <select
                  value={activityGrouping}
                  onChange={(e) => setActivityGrouping(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-slate-700 focus:outline-none focus:border-[#E05A1E]"
                >
                  <option value="groups">Construction Groups (Site, RCC, Masonry, etc.)</option>
                  <option value="floors">Floor-wise (Level Hierarchy)</option>
                  <option value="none">No Grouping (Flat Sequential)</option>
                </select>
              </div>
            </div>

            {/* Document Inclusions / Toggles */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Layers size={13} className="text-[#E05A1E]" />
                Include in Export
              </label>

              <div className="space-y-2 text-xs text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                  <input
                    type="checkbox"
                    checked={includeSidebar}
                    onChange={(e) => setIncludeSidebar(e.target.checked)}
                    className="rounded border-slate-300 text-[#E05A1E] focus:ring-[#E05A1E]"
                  />
                  <span>Include Activity Sidebar Columns</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                  <input
                    type="checkbox"
                    checked={includeDuration}
                    onChange={(e) => setIncludeDuration(e.target.checked)}
                    className="rounded border-slate-300 text-[#E05A1E] focus:ring-[#E05A1E]"
                  />
                  <span>Include Task Duration (Days)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                  <input
                    type="checkbox"
                    checked={includeDates}
                    onChange={(e) => setIncludeDates(e.target.checked)}
                    className="rounded border-slate-300 text-[#E05A1E] focus:ring-[#E05A1E]"
                  />
                  <span>Include Planned Start &amp; Finish Dates</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                  <input
                    type="checkbox"
                    checked={includeStatus}
                    onChange={(e) => setIncludeStatus(e.target.checked)}
                    className="rounded border-slate-300 text-[#E05A1E] focus:ring-[#E05A1E]"
                  />
                  <span>Include Status Indicators &amp; Colors</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                  <input
                    type="checkbox"
                    checked={includeColorLegend}
                    onChange={(e) => setIncludeColorLegend(e.target.checked)}
                    className="rounded border-slate-300 text-[#E05A1E] focus:ring-[#E05A1E]"
                  />
                  <span>Include Colour Legend &amp; Footnotes</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                  <input
                    type="checkbox"
                    checked={includeProjectDetails}
                    onChange={(e) => setIncludeProjectDetails(e.target.checked)}
                    className="rounded border-slate-300 text-[#E05A1E] focus:ring-[#E05A1E]"
                  />
                  <span>Include DS16 Header &amp; Project Info</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                  <input
                    type="checkbox"
                    checked={includePageNumbers}
                    onChange={(e) => setIncludePageNumbers(e.target.checked)}
                    className="rounded border-slate-300 text-[#E05A1E] focus:ring-[#E05A1E]"
                  />
                  <span>Include Page 1 of 1 Indicator</span>
                </label>
              </div>
            </div>

            {/* Single Page Composition Summary Card */}
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2 font-bold text-slate-800 flex-wrap">
                <span className="flex items-center gap-1 text-slate-900">
                  <Info size={13} className="text-[#E05A1E]" />
                  Single-Page Composition:
                </span>
                <span className="text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded font-mono font-bold text-[11px]">
                  Exactly 1 Page
                </span>
              </div>
              <div className="text-[11px] text-slate-600 space-y-1 pt-1">
                <p>• Activities: <strong>{tasks.length} tasks</strong> across all construction groups</p>
                <p>• Timeline Span: <strong>{activePageData?.slice?.label || 'N/A'}</strong> ({activePageData?.slice?.totalDays || 0} days)</p>
                <p>• Document Size: <strong>{layoutDimensions.width} mm × {layoutDimensions.height} mm</strong> ({activePageData?.orientation || 'landscape'})</p>
                <p className="text-emerald-600 font-semibold">• Zero pagination fragmentation: entire schedule in one continuous view</p>
              </div>
            </div>
          </div>

          {/* Bottom Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={!isReady || isExporting}
                className="w-full btn-primary text-xs py-2.5 flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
              >
                <Download size={14} />
                <span>{isExporting ? 'Generating PDF...' : 'Download Complete PDF (1 Page)'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrintSchedule}
                disabled={!isReady || isPrinting}
                className="w-full text-xs font-semibold py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Printer size={14} />
                <span>{isPrinting ? 'Opening Print Dialog...' : 'Print Schedule'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full text-xs font-semibold py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors text-center"
            >
              Cancel &amp; Return
            </button>
          </div>
        </div>

        {/* ─── Right Document Viewer & Controls ───────────────────────── */}
        <div className="ds16-modal-print-viewer flex-1 min-h-[260px] min-w-0 flex flex-col overflow-hidden bg-slate-200/90 relative">
          {/* Viewer Navigation & Zoom Toolbar */}
          <div className="no-print bg-white px-3 sm:px-4 py-2 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 text-xs z-10 flex-shrink-0">
            {/* Status Badge */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px] sm:text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {isReady ? 'Preview Ready (1 Page)' : 'Preparing...'}
              </span>

              <span className="text-[11px] text-slate-500 hidden sm:inline truncate">
                Timeline: <strong>{activePageData?.slice?.label}</strong>
              </span>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setZoomLevel((prev) => Math.max(0.2, +(prev - 0.1).toFixed(2)))}
                className="p-1 rounded bg-slate-100 border border-slate-300 text-slate-700 hover:bg-slate-200"
                title="Zoom Out"
                aria-label="Zoom Out"
              >
                <ZoomOut size={15} />
              </button>

              <span className="text-[11px] font-mono text-slate-600 w-10 text-center">
                {Math.round(zoomLevel * 100)}%
              </span>

              <button
                type="button"
                onClick={() => setZoomLevel((prev) => Math.min(1.5, +(prev + 0.1).toFixed(2)))}
                className="p-1 rounded bg-slate-100 border border-slate-300 text-slate-700 hover:bg-slate-200"
                title="Zoom In"
                aria-label="Zoom In"
              >
                <ZoomIn size={15} />
              </button>

              <div className="h-4 w-px bg-slate-200 mx-0.5 hidden sm:block" />

              <button
                type="button"
                onClick={() => setZoomLevel(0.35)}
                className="text-[11px] font-semibold px-2 py-1 bg-slate-100 border border-slate-300 rounded text-slate-700 hover:bg-slate-200"
                title="Fit whole chart height on screen"
              >
                Fit View
              </button>

              <button
                type="button"
                onClick={() => setZoomLevel(1.0)}
                className="text-[11px] font-semibold px-2 py-1 bg-slate-100 border border-slate-300 rounded text-slate-700 hover:bg-slate-200"
                title="100% full scale inspection"
              >
                100%
              </button>
            </div>
          </div>

          {/* Document Sheet Canvas Preview or Error Banner */}
          <div className="flex-1 overflow-auto min-h-0">
            {preparationError ? (
              <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-3">
                <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                  <AlertTriangle size={20} />
                </div>
                <p className="text-sm font-bold text-slate-800">Unable to prepare schedule preview</p>
                <p className="text-xs text-slate-600 max-w-md">{preparationError}</p>
              </div>
            ) : (
              <GanttPrintPreview
                pageData={activePageData}
                options={exportOptions}
                zoom={zoomLevel}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function GanttExportModal({ isOpen, onClose, tasks = [], project = {}, config = {} }) {
  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy="gantt-export-modal-title"
      backdropClassName="ds16-modal-print-backdrop fixed inset-0 z-50 overflow-hidden bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
    >
      {isOpen ? (
        <GanttExportModalBody
          onClose={onClose}
          tasks={tasks}
          project={project}
          config={config}
        />
      ) : null}
    </ModalPortal>
  );
}
