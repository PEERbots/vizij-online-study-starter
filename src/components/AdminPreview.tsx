// src/components/AdminPreview.tsx
import { useState, useEffect, useMemo, useRef } from 'react';
import { Button, KIND, SIZE } from 'baseui/button';
import { Slider } from 'baseui/slider';
import { Input } from 'baseui/input';
import { getRobotFacesForVariant, type RobotFaceStimulus, type ExperimentVariant } from '../config/experimentConfig';
import { ViziJRobotFace, type RobotDisplayType } from './VizijSceneViewer';
import { ALL_ANIMATIONS } from '../config/animations';
import { BASE_RIG_CONTROLLERS, type RigControllerDef } from '../config/rigConfig';

/**
 * Each live thumbnail owns its own WebGL context (via @vizij/render's Canvas), and
 * browsers cap simultaneous WebGL contexts (commonly ~16). Mounting many stimuli at once
 * can silently evict the oldest context, leaving it blank. Only mount the real 3D canvas
 * once a thumbnail is near the viewport, and release it again once scrolled away, so the
 * live count stays under that cap.
 */
function LazyLiveFaceThumbnail({
  preset,
  displayType,
  canvasBgColor,
  className
}: {
  preset: RobotFaceStimulus;
  displayType: RobotDisplayType;
  canvasBgColor: 'dark' | 'white';
  className: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { rootMargin: '200px', threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className={className}>
      {isVisible ? (
        <ViziJRobotFace
          glbUrl={preset.glbUrl}
          adjustments={preset.adjustments}
          animationClamps={preset.animationClamps}
          animationOffsets={preset.animationOffsets}
          displayType={displayType}
          stimulusId={preset.stimulusId}
          canvasBgColor={canvasBgColor}
          defaultAnimationId={preset.defaultAnimationId}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-slate-600 text-[9px] font-mono">
          •••
        </div>
      )}
    </div>
  );
}

export type { RigControllerDef };
export { BASE_RIG_CONTROLLERS };

export function AdminPreview() {
  const [variant, setVariant] = useState<ExperimentVariant>('dynamic');
  const ROBOT_FACES = useMemo(() => getRobotFacesForVariant(variant), [variant]);
  const [selectedPreset, setSelectedPreset] = useState<string>(ROBOT_FACES[0].stimulusId);
  const [activeTab, setActiveTab] = useState<'interactive' | 'grid' | 'row'>('interactive');
  const [adjustments, setAdjustments] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState(false);
  const [overrideDisplayType, setOverrideDisplayType] = useState<RobotDisplayType | null>(null);
  const [canvasBgColor, setCanvasBgColor] = useState<'dark' | 'white'>('dark');
  const [tunerAnimation, setTunerAnimation] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [rootBounds, setRootBounds] = useState<{
    center: { x: number; y: number; z: number };
    size: { x: number; y: number; z: number };
  }>({
    center: { x: 1.22, y: -0.2, z: 0.03 },
    size: { x: 4.2, y: 2.8, z: 2.0 }
  });
  const [autoBoundsTrigger, setAutoBoundsTrigger] = useState(0);
  const [autoBoundsNotice, setAutoBoundsNotice] = useState<string | null>(null);
  const [customGlbUrl, setCustomGlbUrl] = useState<string>('');
  const [customFileName, setCustomFileName] = useState<string>('');
  const [inputUrlText, setInputUrlText] = useState<string>('');

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (customGlbUrl && customGlbUrl.startsWith('blob:')) {
      URL.revokeObjectURL(customGlbUrl);
    }

    const blobUrl = URL.createObjectURL(file);
    setCustomGlbUrl(blobUrl);
    setCustomFileName(file.name);
    setSelectedPreset('custom');
    setAutoBoundsNotice(`Loaded custom file "${file.name}". Click ✨ Auto RootBounds to auto-fit camera.`);
    setTimeout(() => setAutoBoundsNotice(null), 6000);
  };

  const handleLoadUrl = () => {
    const trimmed = inputUrlText.trim();
    if (!trimmed) return;

    if (customGlbUrl && customGlbUrl.startsWith('blob:')) {
      URL.revokeObjectURL(customGlbUrl);
    }

    setCustomGlbUrl(trimmed);
    const fileNameFromUrl = trimmed.split('/').pop() || 'Remote GLB';
    setCustomFileName(fileNameFromUrl);
    setSelectedPreset('custom');
    setAutoBoundsNotice(`Loaded custom URL. Click ✨ Auto RootBounds to auto-fit camera.`);
    setTimeout(() => setAutoBoundsNotice(null), 6000);
  };

  const clearCustomModel = () => {
    if (customGlbUrl && customGlbUrl.startsWith('blob:')) {
      URL.revokeObjectURL(customGlbUrl);
    }
    setCustomGlbUrl('');
    setCustomFileName('');
    setInputUrlText('');
    setSelectedPreset(ROBOT_FACES[0].stimulusId);
  };

  const handleAutoRootBounds = (bounds: { center: { x: number; y: number; z: number }; size: { x: number; y: number; z: number } }) => {
    setRootBounds(bounds);
    setAutoBoundsNotice(
      `Auto-detected! Center (${bounds.center.x}, ${bounds.center.y}, ${bounds.center.z}) | Size (${bounds.size.x}, ${bounds.size.y}, ${bounds.size.z})`
    );
    setTimeout(() => setAutoBoundsNotice(null), 5000);
  };

  const triggerAutoRootBounds = () => {
    setAutoBoundsTrigger((prev) => prev + 1);
  };

  const updateRootBoundsCenter = (axis: 'x' | 'y' | 'z', value: number) => {
    setRootBounds((prev) => ({
      ...prev,
      center: { ...prev.center, [axis]: value }
    }));
  };

  const updateRootBoundsSize = (axis: 'x' | 'y' | 'z', value: number) => {
    setRootBounds((prev) => ({
      ...prev,
      size: { ...prev.size, [axis]: Math.max(0.1, value) }
    }));
  };

  const resetRootBounds = () => {
    setRootBounds({
      center: { x: 1.22, y: -0.2, z: 0.03 },
      size: { x: 4.2, y: 2.8, z: 2.0 }
    });
  };

  // Switching variant invalidates whatever preset id was selected (the two
  // condition sets use disjoint dynamic_*/static_* ids), so jump back to the
  // new set's first stimulus rather than leaving a stale selection.
  useEffect(() => {
    setSelectedPreset(ROBOT_FACES[0].stimulusId);
  }, [variant, ROBOT_FACES]);

  // Load preset adjustments when selectedPreset changes
  useEffect(() => {
    if (selectedPreset === 'custom') return;
    const preset = ROBOT_FACES.find((f) => f.stimulusId === selectedPreset);
    if (preset) {
      setOverrideDisplayType(null);
      setTunerAnimation(undefined);
      // Rely directly on native GLB defaults for non-specified parameters
      setAdjustments({ ...preset.adjustments });
    }
  }, [selectedPreset, ROBOT_FACES]);

  const handleSliderChange = (path: string, value: number) => {
    setAdjustments((prev) => {
      const next = { ...prev, [path]: value };

      // Symmetrically map left/right controls
      if (path.includes('/l_')) {
        const rightPath = path.replace('/l_', '/r_');
        next[rightPath] = value;
      } else if (path.includes('/lbrow/')) {
        const rightPath = path.replace('/lbrow/', '/rbrow/');
        next[rightPath] = value;
      } else if (path.includes('cylinder001')) {
        next[path.replace('cylinder001', 'cylinder002')] = value;
      } else if (path.includes('plane006')) {
        next['rig/study-rig-eye-test/propsrig/plane007/opacity/value'] = value;
        next['rig/study-rig-eye-test/propsrig/plane008/opacity/value'] = value;
        next['rig/study-rig-eye-test/propsrig/plane009/opacity/value'] = value;
      }

      return next;
    });
  };

  const rotate90Deg = (axis: 'x' | 'y' | 'z', dir: 1 | -1 = 1) => {
    const path = `rig/study-rig-eye-test/propsrig/bg_geo/rotation/${axis}`;
    const rad90 = 1.57079632679; // 90 degrees in radians
    setAdjustments((prev) => {
      const current = prev[path] || 0;
      let updated = current + (rad90 * dir);
      if (updated > Math.PI) updated -= Math.PI * 2;
      if (updated < -Math.PI) updated += Math.PI * 2;
      return {
        ...prev,
        [path]: parseFloat(updated.toFixed(2))
      };
    });
  };

  const setRotationExact = (axis: 'x' | 'y' | 'z', rad: number) => {
    const path = `rig/study-rig-eye-test/propsrig/bg_geo/rotation/${axis}`;
    setAdjustments((prev) => ({
      ...prev,
      [path]: rad
    }));
  };

  const resetRotation = () => {
    setAdjustments((prev) => ({
      ...prev,
      'rig/study-rig-eye-test/propsrig/bg_geo/rotation/x': 0,
      'rig/study-rig-eye-test/propsrig/bg_geo/rotation/y': 0,
      'rig/study-rig-eye-test/propsrig/bg_geo/rotation/z': 0
    }));
  };

  const resetToPreset = () => {
    const preset = ROBOT_FACES.find((f) => f.stimulusId === selectedPreset);
    if (preset) {
      setTunerAnimation(undefined);
      setAdjustments({ ...preset.adjustments });
    }
  };

  const resetToZeros = () => {
    setTunerAnimation(undefined);
    setAdjustments({});
  };

  // Compute active JSON deltas for exporting
  const activeDeltasJSON = useMemo(() => {
    const filtered: Record<string, number> = {};
    Object.entries(adjustments).forEach(([path, val]) => {
      const ctrl = BASE_RIG_CONTROLLERS.find((s) => s.path === path);
      if (ctrl) {
        if (ctrl.category.includes('Rotation') && val === ctrl.defaultValue) return;
        if (Math.abs(val - ctrl.defaultValue) > 0.001) {
          filtered[path] = parseFloat(val.toFixed(2));
        }
      } else {
        filtered[path] = parseFloat(val.toFixed(2));
      }
    });
    return JSON.stringify(filtered, null, 2);
  }, [adjustments]);

  const copyConfigToClipboard = () => {
    navigator.clipboard.writeText(activeDeltasJSON).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const currentPreset = ROBOT_FACES.find(f => f.stimulusId === selectedPreset);
  const currentGLB = selectedPreset === 'custom' && customGlbUrl
    ? customGlbUrl
    : (currentPreset?.glbUrl || ROBOT_FACES[0].glbUrl);
  const defaultDisplayType = currentPreset?.displayType || 'paper_robot';
  const currentDisplayType = overrideDisplayType !== null ? overrideDisplayType : defaultDisplayType;

  // Filter controllers based on search query
  const filteredControllers = useMemo(() => {
    if (!searchQuery.trim()) return BASE_RIG_CONTROLLERS;
    const q = searchQuery.toLowerCase();
    return BASE_RIG_CONTROLLERS.filter(
      (c) => c.label.toLowerCase().includes(q) || c.path.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans select-none">
      {/* Header Bar */}
      <header className="bg-slate-950/80 backdrop-blur-md border-b border-slate-800/80 px-6 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center space-x-3">
          <span className="text-2xl">🔧</span>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">Stimulus Preview & Parameter Dashboard</h1>
            <p className="text-[10px] text-slate-400 font-mono">HRI Research Lab / Admin Console</p>
          </div>
          <div className="flex items-center bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden ml-2">
            <button
              onClick={() => setVariant('static')}
              className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-wider font-mono transition ${variant === 'static'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
                }`}
            >
              Static
            </button>
            <button
              onClick={() => setVariant('dynamic')}
              className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-wider font-mono transition ${variant === 'dynamic'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
                }`}
            >
              Dynamic
            </button>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            size={SIZE.compact}
            kind={KIND.secondary}
            onClick={() => {
              window.location.search = '';
            }}
            overrides={{
              BaseButton: {
                style: {
                  backgroundColor: '#1e293b',
                  color: '#cbd5e1',
                  ':hover': {
                    backgroundColor: '#334155',
                  }
                }
              }
            }}
          >
            ← Exit Preview
          </Button>
        </div>
      </header>

      {/* Tab Switcher Bar */}
      <div className="bg-slate-950/20 border-b border-slate-800/50 px-6 py-3 flex space-x-2">
        <button
          onClick={() => setActiveTab('interactive')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider font-mono transition border ${activeTab === 'interactive'
              ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-md shadow-indigo-500/5'
              : 'bg-slate-950/10 border-slate-850 text-slate-400 hover:bg-slate-800/30 hover:text-white'
            }`}
        >
          🎮 Interactive Parameter Tuner
        </button>
        <button
          onClick={() => setActiveTab('grid')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider font-mono transition border ${activeTab === 'grid'
              ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-md shadow-indigo-500/5'
              : 'bg-slate-950/10 border-slate-850 text-slate-400 hover:bg-slate-800/30 hover:text-white'
            }`}
        >
          📱 All {ROBOT_FACES.length} Stimuli Live Grid
        </button>
        <button
          onClick={() => setActiveTab('row')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider font-mono transition border ${activeTab === 'row'
              ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-md shadow-indigo-500/5'
              : 'bg-slate-950/10 border-slate-850 text-slate-400 hover:bg-slate-800/30 hover:text-white'
            }`}
        >
          🎞️ All {ROBOT_FACES.length} Stimuli Row View
        </button>
      </div>

      {activeTab === 'interactive' ? (
        /* Main Layout Grid */
        <main className="flex-1 max-w-[1600px] w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Presets & Actions (3 cols) */}
          <section className="lg:col-span-3 flex flex-col space-y-6">
            {/* Custom 3D Model Loader Card */}
            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 font-mono">Custom 3D Model</h2>
                {customGlbUrl && (
                  <button
                    onClick={clearCustomModel}
                    className="text-[10px] text-rose-400 hover:text-rose-300 font-mono underline"
                  >
                    Clear Custom
                  </button>
                )}
              </div>

              <div className="flex flex-col space-y-3">
                {/* File Upload Button */}
                <div>
                  <label className="text-[10px] text-slate-400 font-mono uppercase block mb-1">Upload GLB / GLTF File</label>
                  <input
                    type="file"
                    accept=".glb,.gltf"
                    onChange={handleFileUpload}
                    className="hidden"
                    id="glb-file-upload"
                  />
                  <label
                    htmlFor="glb-file-upload"
                    className="w-full px-4 py-2.5 bg-slate-950/40 hover:bg-slate-800/80 border border-dashed border-slate-700 hover:border-indigo-500 rounded-xl cursor-pointer transition flex items-center justify-center space-x-2 text-xs text-slate-300 hover:text-white font-mono shadow-inner"
                  >
                    <span className="text-base">📁</span>
                    <span className="truncate">{customFileName && selectedPreset === 'custom' ? `Loaded: ${customFileName}` : 'Choose .glb / .gltf file...'}</span>
                  </label>
                </div>

                {/* URL Link Input */}
                <div>
                  <label className="text-[10px] text-slate-400 font-mono uppercase block mb-1">Or Load from URL Link</label>
                  <div className="flex space-x-2">
                    <input
                      type="url"
                      value={inputUrlText}
                      onChange={(e) => setInputUrlText(e.target.value)}
                      placeholder="https://.../model.glb"
                      className="flex-1 bg-slate-950/60 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-1.5 text-xs text-slate-200 font-mono placeholder:text-slate-600 outline-none"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleLoadUrl();
                      }}
                    />
                    <button
                      onClick={handleLoadUrl}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white rounded-xl text-xs font-mono font-bold transition shadow-sm"
                    >
                      Load
                    </button>
                  </div>
                </div>

                {/* Active Status Badge */}
                {selectedPreset === 'custom' && customGlbUrl && (
                  <div className="p-2.5 bg-indigo-950/60 border border-indigo-500/40 rounded-xl text-[10px] font-mono text-indigo-200 flex items-center justify-between shadow-sm">
                    <div className="flex items-center space-x-1.5 overflow-hidden">
                      <span className="text-emerald-400 text-xs">✓</span>
                      <span className="truncate" title={customGlbUrl}>
                        {customFileName || customGlbUrl}
                      </span>
                    </div>
                    <span className="px-1.5 py-0.5 bg-indigo-600 text-white rounded font-bold text-[9px] uppercase tracking-wider">Active</span>
                  </div>
                )}
              </div>
            </div>

            {/* Preset Selector */}
            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 font-mono">Stimulus Presets</h2>
              <div className="flex flex-col space-y-2 max-h-[360px] overflow-y-auto pr-1">
                {customGlbUrl && (
                  <button
                    onClick={() => setSelectedPreset('custom')}
                    className={`w-full text-left px-4 py-3 rounded-xl transition duration-200 border flex flex-col ${selectedPreset === 'custom'
                        ? 'bg-indigo-600/20 border-indigo-500 text-white font-medium shadow-md shadow-indigo-500/5'
                        : 'bg-slate-950/20 border-slate-800 text-slate-300 hover:bg-slate-800/50 hover:text-white'
                      }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-bold truncate">📦 Custom: {customFileName || 'Uploaded Model'}</span>
                      <span className="px-1.5 py-0.5 bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 rounded text-[9px] font-mono font-bold">Custom</span>
                    </div>
                    <span className="text-[9px] text-slate-400 font-mono mt-0.5 truncate">
                      {customGlbUrl}
                    </span>
                  </button>
                )}

                {ROBOT_FACES.map((preset) => (
                  <button
                    key={preset.stimulusId}
                    onClick={() => setSelectedPreset(preset.stimulusId)}
                    className={`w-full text-left px-4 py-3 rounded-xl transition duration-200 border flex flex-col ${selectedPreset === preset.stimulusId
                        ? 'bg-indigo-600/20 border-indigo-500 text-white font-medium shadow-md shadow-indigo-500/5'
                        : 'bg-slate-950/20 border-slate-800 text-slate-300 hover:bg-slate-800/50 hover:text-white'
                      }`}
                  >
                    <span className="text-sm font-bold">{preset.stimulusId}</span>
                    <span className="text-[9px] text-slate-400 font-mono mt-0.5">
                      {Object.keys(preset.adjustments).length} Active Adjustments
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Display Chassis Shape Selector */}
            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 font-mono">Display Shape</h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setOverrideDisplayType(null)}
                  className={`px-1 py-2 rounded-xl text-center text-[10px] border transition font-medium ${overrideDisplayType === null
                      ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-sm'
                      : 'bg-slate-950/20 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                >
                  Default
                </button>
                <button
                  onClick={() => setOverrideDisplayType('circular')}
                  className={`px-1 py-2 rounded-xl text-center text-[10px] border transition font-medium ${overrideDisplayType === 'circular'
                      ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-sm'
                      : 'bg-slate-950/20 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                >
                  Circular
                </button>
                <button
                  onClick={() => setOverrideDisplayType('rectangular')}
                  className={`px-1 py-2 rounded-xl text-center text-[10px] border transition font-medium ${overrideDisplayType === 'rectangular'
                      ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-sm'
                      : 'bg-slate-950/20 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                >
                  Original Rect
                </button>
                <button
                  onClick={() => setOverrideDisplayType('paper_robot')}
                  className={`px-1 py-2 rounded-xl text-center text-[10px] border transition font-medium ${overrideDisplayType === 'paper_robot'
                      ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-sm'
                      : 'bg-slate-950/20 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                >
                  Paper Robot
                </button>
                <button
                  onClick={() => setOverrideDisplayType('paper_robot_white')}
                  className={`px-1 py-2 rounded-xl text-center text-[10px] border transition font-medium ${overrideDisplayType === 'paper_robot_white'
                      ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-sm font-bold'
                      : 'bg-slate-950/20 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                >
                  Paper Robot (White)
                </button>
                <button
                  onClick={() => setOverrideDisplayType('none')}
                  className={`col-span-2 px-1 py-2 rounded-xl text-center text-[10px] border transition font-medium ${overrideDisplayType === 'none'
                      ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-sm font-bold'
                      : 'bg-slate-950/20 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                >
                  👤 Face Only (No Robot Body)
                </button>
              </div>
              <div className="flex justify-between items-center text-[9px] font-mono text-slate-500 border-t border-slate-800/40 pt-2">
                <span>Preset Default:</span>
                <span className="text-slate-300 capitalize">{defaultDisplayType}</span>
              </div>
              <div className="flex justify-between items-center text-[9px] font-mono text-slate-400 border-t border-slate-800/40 pt-2">
                <span>Canvas Background:</span>
                <div className="flex space-x-1">
                  <button
                    onClick={() => setCanvasBgColor('dark')}
                    className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase transition ${canvasBgColor === 'dark' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                  >
                    Dark
                  </button>
                  <button
                    onClick={() => setCanvasBgColor('white')}
                    className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase transition ${canvasBgColor === 'white' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                  >
                    White
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 font-mono">Quick Actions</h2>
              <Button
                onClick={resetToPreset}
                kind={KIND.secondary}
                overrides={{
                  BaseButton: {
                    style: {
                      width: '100%',
                      backgroundColor: '#1e293b',
                      color: '#f8fafc',
                      borderRadius: '12px',
                      ':hover': { backgroundColor: '#334155' }
                    }
                  }
                }}
              >
                Reset to Preset
              </Button>
              <Button
                onClick={resetToZeros}
                kind={KIND.secondary}
                overrides={{
                  BaseButton: {
                    style: {
                      width: '100%',
                      backgroundColor: '#0f172a',
                      color: '#cbd5e1',
                      borderRadius: '12px',
                      ':hover': { backgroundColor: '#1e293b' }
                    }
                  }
                }}
              >
                Clear All Values
              </Button>

            </div>
          </section>

          {/* Center Column: Live Rendering & 90-Degree 3D Rotation Controls (5 cols) */}
          <section className="lg:col-span-5 self-start bg-slate-950/20 border border-slate-800 rounded-3xl p-6 flex flex-col items-center justify-start min-h-[540px] relative overflow-hidden space-y-5">
            <div className="w-full flex justify-between items-center">
              <div className="flex items-center space-x-2">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[10px] text-slate-400 uppercase tracking-widest font-mono">Live 3D Renderer</span>
              </div>
              <span className="text-[9px] font-mono text-indigo-400 font-bold bg-indigo-500/10 px-2 py-0.5 rounded-md">
                Preset: {selectedPreset}
              </span>
            </div>

            <div className="w-full max-w-[420px] aspect-square flex items-center justify-center p-2 bg-slate-950/40 border border-slate-800/50 rounded-3xl relative">
              <ViziJRobotFace
                glbUrl={currentGLB}
                adjustments={adjustments}
                animationClamps={currentPreset?.animationClamps}
                animationOffsets={currentPreset?.animationOffsets}
                displayType={currentDisplayType}
                defaultAnimationId={tunerAnimation}
                stimulusId={selectedPreset}
                rootBounds={rootBounds}
                onAutoRootBounds={handleAutoRootBounds}
                autoBoundsTrigger={autoBoundsTrigger}
                canvasBgColor={canvasBgColor}
              />
            </div>

            {/* 90-Degree 3D View Rotation Panel (X, Y, Z) */}
            <div className="w-full max-w-[420px] bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4 flex flex-col space-y-3 font-mono text-xs">
              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-200 uppercase tracking-wider">3D Face Rotation (90° Steps)</span>
                <button
                  onClick={resetRotation}
                  className="text-[10px] text-indigo-400 hover:text-indigo-300 underline"
                >
                  Reset Rotation
                </button>
              </div>

              {/* X Rotation (Pitch) */}
              <div className="flex items-center justify-between bg-slate-900/80 p-2 rounded-xl border border-slate-800">
                <span className="text-[11px] font-bold text-slate-300 w-16">Pitch (X):</span>
                <div className="flex space-x-1">
                  <button onClick={() => rotate90Deg('x', -1)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] font-bold text-slate-200">-90°</button>
                  <button onClick={() => setRotationExact('x', 0)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300">0°</button>
                  <button onClick={() => setRotationExact('x', 1.57)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300">+90°</button>
                  <button onClick={() => setRotationExact('x', 3.14)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300">180°</button>
                  <button onClick={() => rotate90Deg('x', 1)} className="px-2.5 py-1 bg-indigo-600/30 hover:bg-indigo-600 border border-indigo-500/50 rounded text-[10px] font-bold text-indigo-300">+90° Step</button>
                </div>
              </div>

              {/* Y Rotation (Yaw) */}
              <div className="flex items-center justify-between bg-slate-900/80 p-2 rounded-xl border border-slate-800">
                <span className="text-[11px] font-bold text-slate-300 w-16">Yaw (Y):</span>
                <div className="flex space-x-1">
                  <button onClick={() => rotate90Deg('y', -1)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] font-bold text-slate-200">-90°</button>
                  <button onClick={() => setRotationExact('y', 0)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300">0°</button>
                  <button onClick={() => setRotationExact('y', 1.57)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300">+90°</button>
                  <button onClick={() => setRotationExact('y', 3.14)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300">180°</button>
                  <button onClick={() => rotate90Deg('y', 1)} className="px-2.5 py-1 bg-indigo-600/30 hover:bg-indigo-600 border border-indigo-500/50 rounded text-[10px] font-bold text-indigo-300">+90° Step</button>
                </div>
              </div>

              {/* Z Rotation (Roll) */}
              <div className="flex items-center justify-between bg-slate-900/80 p-2 rounded-xl border border-slate-800">
                <span className="text-[11px] font-bold text-slate-300 w-16">Roll (Z):</span>
                <div className="flex space-x-1">
                  <button onClick={() => rotate90Deg('z', -1)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] font-bold text-slate-200">-90°</button>
                  <button onClick={() => setRotationExact('z', 0)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300">0°</button>
                  <button onClick={() => setRotationExact('z', 1.57)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300">+90°</button>
                  <button onClick={() => setRotationExact('z', 3.14)} className="px-2.5 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300">180°</button>
                  <button onClick={() => rotate90Deg('z', 1)} className="px-2.5 py-1 bg-indigo-600/30 hover:bg-indigo-600 border border-indigo-500/50 rounded text-[10px] font-bold text-indigo-300">+90° Step</button>
                </div>
              </div>
            </div>

            {/* Interactive RootBounds Tuning Panel */}
            <div className="w-full max-w-[420px] bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4 flex flex-col space-y-3 font-mono text-xs">
              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-200 uppercase tracking-wider">RootBounds Camera Fit Controls</span>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={triggerAutoRootBounds}
                    className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-[10px] font-bold rounded-lg shadow-sm transition flex items-center space-x-1 font-mono"
                  >
                    <span>✨</span>
                    <span>Auto RootBounds</span>
                  </button>
                  <button
                    onClick={resetRootBounds}
                    className="text-[10px] text-indigo-400 hover:text-indigo-300 underline"
                  >
                    Reset
                  </button>
                </div>
              </div>
              <div className="text-[10px] text-slate-400 font-sans">
                Adjust camera frustum bounds box (center offset & bounding box size).
              </div>

              {/* Auto RootBounds Success Notice */}
              {autoBoundsNotice && (
                <div className="p-2 bg-emerald-950/80 border border-emerald-500/50 rounded-lg text-[10px] font-mono text-emerald-300 text-center shadow-inner">
                  {autoBoundsNotice}
                </div>
              )}

              {/* Auto-Identify Full Width Action Button */}
              <button
                onClick={triggerAutoRootBounds}
                className="w-full py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white rounded-xl text-[11px] font-bold tracking-wider font-mono shadow-md transition flex items-center justify-center space-x-2 border border-indigo-400/30"
              >
                <span>✨</span>
                <span>Auto-Identify Face RootBounds</span>
              </button>

              {/* Center X, Y, Z Controls */}
              <div className="space-y-2 bg-slate-900/80 p-3 rounded-xl border border-slate-800">
                <div className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider">Center Position (X, Y, Z)</div>

                <div className="flex items-center space-x-2">
                  <span className="w-16 text-[10px] text-slate-400">Center X:</span>
                  <input
                    type="range" min="-10" max="10" step="0.1"
                    value={rootBounds.center.x}
                    onChange={(e) => updateRootBoundsCenter('x', parseFloat(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                  <span className="w-10 text-right text-[10px] font-bold text-slate-300">{rootBounds.center.x.toFixed(1)}</span>
                </div>

                <div className="flex items-center space-x-2">
                  <span className="w-16 text-[10px] text-slate-400">Center Y:</span>
                  <input
                    type="range" min="-10" max="10" step="0.1"
                    value={rootBounds.center.y}
                    onChange={(e) => updateRootBoundsCenter('y', parseFloat(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                  <span className="w-10 text-right text-[10px] font-bold text-slate-300">{rootBounds.center.y.toFixed(1)}</span>
                </div>

                <div className="flex items-center space-x-2">
                  <span className="w-16 text-[10px] text-slate-400">Center Z:</span>
                  <input
                    type="range" min="-50" max="50" step="0.5"
                    value={rootBounds.center.z}
                    onChange={(e) => updateRootBoundsCenter('z', parseFloat(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                  <span className="w-10 text-right text-[10px] font-bold text-slate-300">{rootBounds.center.z.toFixed(1)}</span>
                </div>
              </div>

              {/* Size X, Y, Z Controls */}
              <div className="space-y-2 bg-slate-900/80 p-3 rounded-xl border border-slate-800">
                <div className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider">Bounding Box Size (X, Y, Z)</div>

                <div className="flex items-center space-x-2">
                  <span className="w-16 text-[10px] text-slate-400">Size X:</span>
                  <input
                    type="range" min="0.5" max="30" step="0.5"
                    value={rootBounds.size.x}
                    onChange={(e) => updateRootBoundsSize('x', parseFloat(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                  <span className="w-10 text-right text-[10px] font-bold text-slate-300">{rootBounds.size.x.toFixed(1)}</span>
                </div>

                <div className="flex items-center space-x-2">
                  <span className="w-16 text-[10px] text-slate-400">Size Y:</span>
                  <input
                    type="range" min="0.5" max="30" step="0.5"
                    value={rootBounds.size.y}
                    onChange={(e) => updateRootBoundsSize('y', parseFloat(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                  <span className="w-10 text-right text-[10px] font-bold text-slate-300">{rootBounds.size.y.toFixed(1)}</span>
                </div>

                <div className="flex items-center space-x-2">
                  <span className="w-16 text-[10px] text-slate-400">Size Z:</span>
                  <input
                    type="range" min="0.5" max="30" step="0.5"
                    value={rootBounds.size.z}
                    onChange={(e) => updateRootBoundsSize('z', parseFloat(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                  <span className="w-10 text-right text-[10px] font-bold text-slate-300">{rootBounds.size.z.toFixed(1)}</span>
                </div>
              </div>

              {/* Quick Bounds Presets */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  onClick={() => setRootBounds({ center: { x: 0, y: 0, z: 0 }, size: { x: 4.0, y: 3.2, z: 2.0 } })}
                  className="px-2 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300 font-mono"
                >
                  Default (4x3.2)
                </button>
                <button
                  onClick={() => setRootBounds({ center: { x: 0, y: 0, z: 0 }, size: { x: 1.0, y: 1.0, z: 1.0 } })}
                  className="px-2 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300 font-mono"
                >
                  Zoom In (1x1)
                </button>
                <button
                  onClick={() => setRootBounds({ center: { x: 0, y: 0, z: 0 }, size: { x: 10.0, y: 10.0, z: 10.0 } })}
                  className="px-2 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300 font-mono"
                >
                  Zoom Out (10x10)
                </button>
                <button
                  onClick={() => setRootBounds({ center: { x: 0, y: 0, z: 0 }, size: { x: 25.0, y: 25.0, z: 25.0 } })}
                  className="px-2 py-1 bg-slate-800 hover:bg-indigo-600 rounded text-[10px] text-slate-300 font-mono"
                >
                  Wide (25x25)
                </button>
              </div>
            </div>

            {/* ViziJ Animations Selector */}
            <div className="w-full max-w-[420px] bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4 flex flex-col space-y-3">
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wider font-mono">ViziJ Animations</span>
              <div className="grid grid-cols-2 gap-2">
                {ALL_ANIMATIONS.map((anim) => {
                  const isPlaying = tunerAnimation === anim.id;
                  return (
                    <button
                      key={anim.id}
                      onClick={() => setTunerAnimation(isPlaying ? undefined : anim.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider font-mono transition border ${isPlaying
                          ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-500/20'
                          : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white'
                        }`}
                    >
                      {isPlaying ? `⏸ Stop ${anim.clip.name}` : `▶ ${anim.clip.name}`}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right Column: Compact Exhaustive Parameter List by ID & JSON Exporter (4 cols) */}
          <section className="lg:col-span-4 flex flex-col space-y-6">
            {/* Compact Exhaustive Controls Panel */}
            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">Exhaustive Controls (by ID)</h2>
                <span className="text-[9px] font-mono text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-md font-bold">
                  {filteredControllers.length} Items
                </span>
              </div>

              {/* Filter Input */}
              <div className="relative">
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by ID (e.g. iris, opacity, lbrow)..."
                  overrides={{
                    InputContainer: {
                      style: {
                        backgroundColor: '#090d16',
                        borderColor: '#334155',
                        borderRadius: '10px'
                      }
                    },
                    Input: {
                      style: {
                        color: '#f8fafc',
                        fontSize: '11px',
                        padding: '6px 10px',
                        fontFamily: 'monospace'
                      }
                    }
                  }}
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-2 text-xs text-slate-400 hover:text-white font-mono"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Compact Monospace List by ID */}
              <div className="flex flex-col space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
                {filteredControllers.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 font-mono">
                    No controls match "{searchQuery}"
                  </div>
                ) : (
                  filteredControllers.map((ctrl) => {
                    const currentValue = adjustments[ctrl.path] !== undefined ? adjustments[ctrl.path] : ctrl.defaultValue;
                    const isModified = Math.abs(currentValue - ctrl.defaultValue) > 0.001;

                    return (
                      <div
                        key={ctrl.path}
                        className={`flex flex-col p-2 rounded-lg border transition space-y-1.5 ${isModified
                            ? 'bg-indigo-950/40 border-indigo-500/50 text-indigo-200 shadow-sm'
                            : 'bg-slate-950/40 border-slate-850/60 hover:border-slate-700 text-slate-300'
                          }`}
                      >
                        <div className="flex justify-between items-center font-mono text-[10px]">
                          <span className={`font-semibold truncate max-w-[210px] ${isModified ? 'text-indigo-300 font-bold' : 'text-slate-300'}`} title={ctrl.path}>
                            {ctrl.path}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${isModified ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-indigo-400'}`}>
                            {currentValue.toFixed(2)}
                          </span>
                        </div>

                        <div className="flex items-center space-x-2">
                          <div className="flex-1">
                            <Slider
                              value={[currentValue]}
                              onChange={({ value }) => handleSliderChange(ctrl.path, value[0])}
                              min={ctrl.min}
                              max={ctrl.max}
                              step={ctrl.step}
                              overrides={{
                                Root: {
                                  style: { margin: '2px 0' }
                                },
                                Thumb: {
                                  style: {
                                    backgroundColor: isModified ? '#818cf8' : '#6366f1',
                                    height: '11px',
                                    width: '11px'
                                  }
                                },
                                InnerTrack: {
                                  style: {
                                    backgroundColor: '#1e293b',
                                    height: '4px'
                                  }
                                }
                              }}
                            />
                          </div>
                          <div className="flex space-x-1">
                            <button
                              onClick={() => handleSliderChange(ctrl.path, Math.max(ctrl.min, parseFloat((currentValue - ctrl.step).toFixed(2))))}
                              className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-[9px] font-mono text-slate-300 rounded"
                            >
                              -
                            </button>
                            <button
                              onClick={() => handleSliderChange(ctrl.path, Math.min(ctrl.max, parseFloat((currentValue + ctrl.step).toFixed(2))))}
                              className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-[9px] font-mono text-slate-300 rounded"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Config Exporter (JSON preview for experimentConfig.ts) */}
            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-3">
              <div className="flex justify-between items-center">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-mono">Experiment Config JSON</h2>
                <Button
                  onClick={copyConfigToClipboard}
                  size={SIZE.mini}
                  kind={KIND.secondary}
                  overrides={{
                    BaseButton: {
                      style: {
                        backgroundColor: copied ? '#10b981' : '#6366f1',
                        color: '#ffffff',
                        borderRadius: '8px',
                        ':hover': {
                          backgroundColor: copied ? '#059669' : '#4f46e5',
                        }
                      }
                    }
                  }}
                >
                  {copied ? '✓ Copied!' : 'Copy Code'}
                </Button>
              </div>
              <pre className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 text-[10px] text-indigo-300 font-mono overflow-x-auto max-h-[160px] select-all">
                {activeDeltasJSON}
              </pre>
              <p className="text-[8px] text-slate-500 leading-normal">
                Any parameter modified away from baseline is automatically formatted above. Click <strong>Copy Code</strong> to paste directly into <code>adjustments</code> in <code>src/config/conditionConfig.ts</code>.
              </p>
            </div>
          </section>
        </main>
      ) : activeTab === 'grid' ? (
        /* Grid Layout View */
        <main className="flex-1 max-w-[1600px] w-full mx-auto p-6 flex flex-col space-y-6 animate-fade-in">
          <div className="bg-slate-950/40 border border-slate-800 rounded-3xl p-6 flex flex-col space-y-4">
            <h2 className="text-lg font-bold tracking-tight text-white">All {ROBOT_FACES.length} Stimuli Live Grid</h2>
            <p className="text-xs text-slate-400">
              This grid displays all {ROBOT_FACES.length} robot face presets running live simultaneously. You can preview their 3D features side-by-side.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6">
            {ROBOT_FACES.map((preset) => {
              const displayType = overrideDisplayType !== null ? overrideDisplayType : (preset.displayType || 'paper_robot');

              return (
                <div key={preset.stimulusId} className="bg-slate-950/40 border border-slate-800 rounded-2xl p-4 flex flex-col items-center space-y-3 relative overflow-hidden">
                  <div className="w-full flex justify-between items-center px-1">
                    <span className="text-[10px] text-slate-300 font-bold uppercase tracking-wider font-mono">{preset.stimulusId}</span>
                    <span className="text-[8px] text-indigo-400 font-mono">{Object.keys(preset.adjustments).length} Adj</span>
                  </div>

                  <LazyLiveFaceThumbnail
                    preset={preset}
                    displayType={displayType}
                    canvasBgColor={canvasBgColor}
                    className="w-full aspect-square relative rounded-xl overflow-hidden bg-slate-900 border border-slate-850 flex items-center justify-center p-1"
                  />
                </div>
              );
            })}
          </div>
        </main>
      ) : (
        /* Row Layout View */
        <main className="flex-1 max-w-[1600px] w-full mx-auto p-6 flex flex-col space-y-6 animate-fade-in">
          <div className="bg-slate-950/40 border border-slate-800 rounded-3xl p-6 flex flex-col space-y-4">
            <h2 className="text-lg font-bold tracking-tight text-white">All {ROBOT_FACES.length} Stimuli Row View</h2>
            <p className="text-xs text-slate-400">
              All {ROBOT_FACES.length} robot face presets running live in a single scrollable row for quick side-by-side comparison.
            </p>
          </div>

          <div className="flex overflow-x-auto gap-3 pb-3">
            {ROBOT_FACES.map((preset) => (
              <div
                key={preset.stimulusId}
                className="group flex-shrink-0 w-32 flex flex-col items-center space-y-1.5"
              >
                <LazyLiveFaceThumbnail
                  preset={preset}
                  displayType="none"
                  canvasBgColor="white"
                  className="w-32 aspect-[3/2] relative rounded-xl overflow-hidden bg-white border border-slate-200 group-hover:border-indigo-500 transition flex items-center justify-center"
                />
                <span className="text-[9px] text-slate-400 font-mono truncate max-w-full">{preset.stimulusId}</span>
              </div>
            ))}
          </div>
        </main>
      )}
    </div>
  );
}
