import { useState, useMemo, memo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { VizijCanvas } from '@vizij/render';
import {
  ANIMATION_PLAYERS_PATH,
  decodePlayerStates,
  type VizijOptions,
} from '@vizij/runtime';
import {
  VizijRuntimeFace,
  VizijRuntimeProvider,
  useVizijRuntime,
  type VizijRuntimeStatus,
} from '@vizij/runtime-react';
import {
  loadAnimationAsset,
  resolvePublicAssetUrl,
  type AnimationAsset,
} from '../config/animations';
import {
  getRobotBodyConfig,
  type RobotDisplayType,
} from '../config/robotBodies';
import { useVizijInputSync } from '../hooks/useVizijInputSync';
import { VizijErrorBoundary } from './VizijErrorBoundary';
import {
  fromVizijBounds,
  sampleAnimationTrack,
  toVizijBounds,
  type RootBounds,
} from '../utils/vizijSceneUtils';

export type { RootBounds, RobotDisplayType };

export interface VizijSceneViewerProps {
  glbUrl: string;
  adjustments?: Record<string, number>;
  animationClamps?: Record<string, { min?: number; max?: number }>;
  animationOffsets?: Record<string, number>;
  displayType?: RobotDisplayType;
  bezelClassOverride?: string;
  overlayRadiusOverride?: string;
  defaultAnimationId?: string;
  /**
   * Vizij behavior/program to run on load:
   * - `'auto'` runs the GLB's active program (default when no `defaultAnimationId` is set)
   * - `'none'` disables embedded programs (default when `defaultAnimationId` drives a clip)
   * - `<programId>` runs a specific program bundled in the GLB
   */
  program?: 'auto' | 'none' | (string & {});
  stimulusId?: string;
  namespace?: string;
  rootBounds?: RootBounds;
  onAutoRootBounds?: (bounds: RootBounds) => void;
  autoBoundsTrigger?: number;
  canvasBgColor?: 'dark' | 'white';
}

// ---------------------------------------------------------------------------
// Page-wide VizijCanvas singleton coordinator
// Ensures exactly one <VizijCanvas /> is mounted in document.body even when
// multiple VizijSceneViewer instances (e.g. AdminPreview grid) are on screen.
// ---------------------------------------------------------------------------
let nextCanvasClientId = 1;
const activeCanvasClients = new Set<number>();
let canvasOwnerId: number | null = null;
const canvasOwnerListeners = new Set<() => void>();

function notifyCanvasOwnerListeners() {
  for (const listener of canvasOwnerListeners) {
    listener();
  }
}

function SharedVizijCanvasHost() {
  const clientIdRef = useRef<number | null>(null);
  if (clientIdRef.current === null) {
    clientIdRef.current = nextCanvasClientId++;
  }
  const clientId = clientIdRef.current;
  const [isOwner, setIsOwner] = useState(false);

  useEffect(() => {
    const syncOwner = () => {
      setIsOwner(canvasOwnerId === clientId);
    };

    activeCanvasClients.add(clientId);
    if (canvasOwnerId === null) {
      canvasOwnerId = clientId;
    }
    canvasOwnerListeners.add(syncOwner);
    syncOwner();
    notifyCanvasOwnerListeners();

    return () => {
      activeCanvasClients.delete(clientId);
      canvasOwnerListeners.delete(syncOwner);
      if (canvasOwnerId === clientId) {
        const nextOwner = activeCanvasClients.values().next().value ?? null;
        canvasOwnerId = nextOwner;
        notifyCanvasOwnerListeners();
      }
    };
  }, [clientId]);

  if (!isOwner || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <VizijCanvas
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 15,
      }}
    />,
    document.body
  );
}

/**
 * Inner synchronizer component that connects static rig adjustments,
 * animation playback (external JSON clips or GLB-bundled animations),
 * and status/bounds callbacks to `VizijRuntimeProvider`.
 */
function FaceInputSync({
  adjustments,
  animationClamps,
  animationOffsets,
  defaultAnimationId,
  onAutoRootBounds,
  autoBoundsTrigger,
  onStatusChange,
}: {
  adjustments?: Record<string, number>;
  animationClamps?: Record<string, { min?: number; max?: number }>;
  animationOffsets?: Record<string, number>;
  defaultAnimationId?: string;
  onAutoRootBounds?: (bounds: RootBounds) => void;
  autoBoundsTrigger?: number;
  onStatusChange?: (status: VizijRuntimeStatus) => void;
}) {
  const { runtime, status, description } = useVizijRuntime();
  const runtimeRef = useRef(runtime);
  runtimeRef.current = runtime;
  const adjustmentsRef = useRef(adjustments);
  adjustmentsRef.current = adjustments;
  const animationClampsRef = useRef(animationClamps);
  animationClampsRef.current = animationClamps;
  const animationOffsetsRef = useRef(animationOffsets);
  animationOffsetsRef.current = animationOffsets;
  const prevTriggerRef = useRef<number | undefined>(autoBoundsTrigger);

  // Channels with an active clamp or offset are animated dynamically rather than held static
  const excludeHoldKeys = useMemo(() => {
    const keys = new Set<string>();
    if (animationClamps) {
      for (const k of Object.keys(animationClamps)) keys.add(k);
    }
    if (animationOffsets) {
      for (const k of Object.keys(animationOffsets)) keys.add(k);
    }
    return Array.from(keys);
  }, [animationClamps, animationOffsets]);

  useVizijInputSync(adjustments, { excludeHoldKeys });

  // Forward runtime lifecycle status to parent for error fallback display
  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  // Drive requested animation (external/inline JSON clip or GLB-bundled animation)
  useEffect(() => {
    if (!runtime || status !== 'ready' || !defaultAnimationId) return;

    const controller = new AbortController();
    let rafId: number | null = null;
    let bundledPlayer: { player: number; instance: number } | null = null;

    const startExternalClip = (asset: AnimationAsset) => {
      const tracks = Array.isArray(asset.clip?.tracks) ? asset.clip.tracks : [];
      if (tracks.length === 0) return;

      const duration = Number(asset.clip.duration) || 0;
      const loopMode = asset.setup?.player?.loop_mode ?? 'loop';
      const speed = Number(asset.setup?.player?.speed) || 1;
      const startTime = performance.now();

      // Baseline value at t=0 per channel so animationOffsets preserve relative motion
      const baselineByChannel = new Map<string, number>();
      for (const track of tracks) {
        const points = Array.isArray(track.points) ? track.points : [];
        baselineByChannel.set(track.channel, sampleAnimationTrack(points, 0));
      }

      const tick = () => {
        if (controller.signal.aborted) return;
        const activeRuntime = runtimeRef.current;
        if (!activeRuntime) return;

        const elapsed = ((performance.now() - startTime) / 1000) * speed;
        const t =
          duration > 0
            ? loopMode === 'loop'
              ? elapsed % duration
              : Math.min(elapsed, duration)
            : 0;

        const currentAdjustments = adjustmentsRef.current;
        const currentClamps = animationClampsRef.current;
        const currentOffsets = animationOffsetsRef.current;
        const frameValues: Record<string, number> = {};

        for (const track of tracks) {
          const clamp = currentClamps?.[track.channel];
          const offsetTarget = currentOffsets?.[track.channel];
          // Static adjustment overrides take priority unless a clamp or offset is specified
          if (
            !clamp &&
            offsetTarget === undefined &&
            currentAdjustments &&
            Object.prototype.hasOwnProperty.call(currentAdjustments, track.channel)
          ) {
            continue;
          }

          const points = Array.isArray(track.points) ? track.points : [];
          let value = sampleAnimationTrack(points, t);
          if (offsetTarget !== undefined) {
            const baseline = baselineByChannel.get(track.channel) ?? 0;
            value = offsetTarget + (value - baseline);
          }
          if (clamp) {
            if (clamp.min !== undefined) value = Math.max(value, clamp.min);
            if (clamp.max !== undefined) value = Math.min(value, clamp.max);
          }
          frameValues[track.channel] = value;
        }

        if (Object.keys(frameValues).length > 0) {
          try {
            activeRuntime.writeValues(frameValues);
          } catch {
            // Ignore writes if runtime was disposed mid-frame
          }
        }

        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
    };

    const startBundledAnimation = async (animationId: string) => {
      try {
        const playersValue = runtime.readValues([ANIMATION_PLAYERS_PATH])[ANIMATION_PLAYERS_PATH];
        const players = decodePlayerStates(playersValue);
        const match = players.find((p) => p.name === animationId);
        if (!match || !match.instances.length || controller.signal.aborted) return;

        const playerId = match.player;
        const instanceId = match.instances[0].instance;
        bundledPlayer = { player: playerId, instance: instanceId };

        await runtime.invoke('set_weight', {
          player: { u32: playerId },
          instance: { u32: instanceId },
          weight: { f32: 1 },
        });
        if (controller.signal.aborted) return;
        await runtime.invoke('play', { player: { u32: playerId } });
      } catch {
        // Ignore if GLB has no matching bundled player
      }
    };

    void (async () => {
      try {
        const asset = await loadAnimationAsset(defaultAnimationId, controller.signal);
        if (controller.signal.aborted) return;
        if (asset && asset.clip.tracks.length > 0) {
          startExternalClip(asset);
        } else {
          await startBundledAnimation(defaultAnimationId);
        }
      } catch {
        // Ignore aborted or missing external animation fetches
      }
    })();

    return () => {
      controller.abort();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      if (bundledPlayer && runtimeRef.current) {
        const { player, instance } = bundledPlayer;
        void runtimeRef.current
          .invoke('stop', { player: { u32: player } })
          .then(() =>
            runtimeRef.current?.invoke('set_weight', {
              player: { u32: player },
              instance: { u32: instance },
              weight: { f32: 0 },
            })
          )
          .catch(() => {
            // Ignore cleanup errors on disposed runtimes
          });
      }
    };
  }, [runtime, status, defaultAnimationId]);

  // Trigger auto rootBounds calculation from GLB description when explicitly requested
  useEffect(() => {
    if (
      autoBoundsTrigger !== undefined &&
      autoBoundsTrigger > 0 &&
      autoBoundsTrigger !== prevTriggerRef.current
    ) {
      prevTriggerRef.current = autoBoundsTrigger;
      if (onAutoRootBounds) {
        const bounds = fromVizijBounds(description?.rootBounds);
        if (bounds) {
          onAutoRootBounds(bounds);
        }
      }
    }
  }, [autoBoundsTrigger, description, onAutoRootBounds]);

  return null;
}

/**
 * Displays a 3D Vizij robot face framed inside a configurable robot companion bezel.
 * Powered by `@vizij/runtime-react` 1.x and `@vizij/render` 3.x.
 */
export const VizijSceneViewer = memo(function VizijSceneViewer({
  glbUrl,
  adjustments = {},
  animationClamps,
  animationOffsets,
  displayType = 'paper_robot',
  bezelClassOverride,
  overlayRadiusOverride,
  rootBounds,
  onAutoRootBounds,
  autoBoundsTrigger,
  defaultAnimationId,
  program,
  stimulusId,
  namespace,
  canvasBgColor,
}: VizijSceneViewerProps) {
  const [loadStatus, setLoadStatus] = useState<VizijRuntimeStatus>('loading');

  const bodyConfig = useMemo(() => getRobotBodyConfig(displayType), [displayType]);

  const isWhiteCanvas =
    canvasBgColor !== undefined
      ? canvasBgColor === 'white'
      : bodyConfig.defaultCanvasBg === 'white' ||
        stimulusId === 'dynamic_white_face' ||
        Boolean(stimulusId?.includes('white'));
  const canvasBgClass = isWhiteCanvas ? 'bg-white' : 'bg-slate-950';

  const instanceNamespace = useMemo(() => {
    if (namespace) return namespace;
    if (stimulusId) return `vizij-${stimulusId}`;
    return 'default';
  }, [namespace, stimulusId]);

  // Reset load status whenever GLB URL changes
  useEffect(() => {
    setLoadStatus('loading');
  }, [glbUrl]);

  const resolvedGlbUrl = useMemo(() => resolvePublicAssetUrl(glbUrl), [glbUrl]);

  const resolvedRobotImage = useMemo(
    () => (bodyConfig.imageUrl ? resolvePublicAssetUrl(bodyConfig.imageUrl) : null),
    [bodyConfig.imageUrl]
  );

  // Convert optional rootBounds override to @vizij/render's 2D Bounds prop
  const cx = rootBounds?.center?.x;
  const cy = rootBounds?.center?.y;
  const cz = rootBounds?.center?.z;
  const sx = rootBounds?.size?.x;
  const sy = rootBounds?.size?.y;
  const sz = rootBounds?.size?.z;

  const vizijBounds = useMemo(() => {
    if (
      cx === undefined ||
      cy === undefined ||
      cz === undefined ||
      sx === undefined ||
      sy === undefined ||
      sz === undefined
    ) {
      return undefined;
    }
    return toVizijBounds({
      center: { x: cx, y: cy, z: cz },
      size: { x: sx, y: sy, z: sz },
    });
  }, [cx, cy, cz, sx, sy, sz]);

  // Configure @vizij/runtime load options (programs & embedded animations)
  const runtimeOptions = useMemo<VizijOptions>(
    () => ({
      program: program ?? (defaultAnimationId ? 'none' : 'auto'),
      animations: true,
    }),
    [program, defaultAnimationId]
  );

  const bezelContainerClass = bezelClassOverride
    ? `${bezelClassOverride} z-10`
    : `absolute ${bodyConfig.bezelClass} overflow-hidden ${canvasBgClass} flex flex-col items-center justify-center shadow-inner z-10`;

  const overlayRadiusClass = overlayRadiusOverride ?? bodyConfig.overlayRadiusClass;

  return (
    <div className="relative w-full max-w-[380px] aspect-square mx-auto bg-slate-950 border border-slate-800 rounded-3xl overflow-hidden shadow-lg select-none">
      {/* Ensure the single page-wide VizijCanvas is mounted */}
      <SharedVizijCanvasHost />

      {/* Robot companion body background image (configured in src/config/robotBodies.ts) */}
      {resolvedRobotImage && (
        <img
          src={resolvedRobotImage}
          alt={bodyConfig.alt}
          className="w-full h-full object-cover pointer-events-none z-0"
        />
      )}

      {/* Screen bezel area containing the 3D WebGL face slot */}
      <div className={bezelContainerClass}>
        <VizijErrorBoundary resetKey={instanceNamespace}>
          <VizijRuntimeProvider
            glb={resolvedGlbUrl || null}
            vizijId={instanceNamespace}
            options={runtimeOptions}
            run
          >
            {/* Synchronizes static adjustments, animations, and lifecycle status */}
            <FaceInputSync
              adjustments={adjustments}
              animationClamps={animationClamps}
              animationOffsets={animationOffsets}
              defaultAnimationId={defaultAnimationId}
              onAutoRootBounds={onAutoRootBounds}
              autoBoundsTrigger={autoBoundsTrigger}
              onStatusChange={setLoadStatus}
            />

            {/* 3D WebGL Face Slot */}
            <div className={`relative w-full h-full ${canvasBgClass} overflow-hidden`}>
              <VizijRuntimeFace
                className="absolute inset-0 w-full h-full block"
                bounds={vizijBounds}
                loading={null}
              />
              <div
                className={`absolute inset-0 bg-gradient-to-tr from-white/10 via-transparent to-white/10 mix-blend-overlay pointer-events-none ${overlayRadiusClass}`}
              />
            </div>
          </VizijRuntimeProvider>
        </VizijErrorBoundary>

        {/* Error Fallback Overlay */}
        {loadStatus === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 text-slate-300 p-4 text-center pointer-events-none z-20">
            <span className="text-xl mb-1">🤖</span>
            <span className="text-[9px] uppercase tracking-wider font-bold text-slate-400 font-mono">
              Unable to load face
            </span>
            <span className="text-[9px] uppercase tracking-wider font-bold text-slate-400 font-mono mt-1">
              Please refresh the page
            </span>
          </div>
        )}
      </div>
    </div>
  );
});

export const ViziJRobotFace = VizijSceneViewer;
