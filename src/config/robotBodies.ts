/**
 * Declarative robot body bezel configurations for VizijSceneViewer.
 *
 * To add or swap a robot body without editing TSX:
 * 1. Drop your robot body image into `public/images/` (square 1:1 aspect ratio works best).
 * 2. Add an entry to `ROBOT_BODIES` below with the screen cutout position (`bezelClass`).
 * 3. Reference that key as `displayType` in `src/config/conditionConfig.ts`.
 */

export type BuiltInDisplayType =
  | 'circular'
  | 'rectangular'
  | 'paper_robot'
  | 'paper_robot_white'
  | 'none';

export type RobotDisplayType = BuiltInDisplayType | (string & {});

export interface RobotBodyConfig {
  /** Unique key referenced by `displayType` on a condition or VizijSceneViewer prop */
  id: string;
  /** Human-readable label (useful in admin/preview controls) */
  label: string;
  /** Public path to the robot body background image, or `null` for a full-bleed 3D canvas */
  imageUrl: string | null;
  /** Accessible alt text for the robot body image */
  alt: string;
  /** Tailwind positioning, sizing, and border-radius classes for the 3D screen cutout */
  bezelClass: string;
  /** Tailwind border-radius class for the subtle screen reflection overlay */
  overlayRadiusClass: string;
  /** Default canvas background behind the 3D face when not explicitly overridden */
  defaultCanvasBg: 'dark' | 'white';
}

export const DEFAULT_ROBOT_BODY_ID: BuiltInDisplayType = 'paper_robot';

export const ROBOT_BODIES: Record<string, RobotBodyConfig> = {
  paper_robot: {
    id: 'paper_robot',
    label: 'Paper Robot (Dark)',
    imageUrl: '/images/paper_robot.jpg',
    alt: 'Robot companion body (paper_robot display)',
    bezelClass: 'top-[13.7%] left-[13%] w-[73%] h-[48%] rounded-[6px]',
    overlayRadiusClass: '',
    defaultCanvasBg: 'dark',
  },
  paper_robot_white: {
    id: 'paper_robot_white',
    label: 'Paper Robot (White)',
    imageUrl: '/images/paper_robot_white.png',
    alt: 'Robot companion body (paper_robot_white display)',
    bezelClass: 'top-[13.7%] left-[13%] w-[73%] h-[48%] rounded-[6px]',
    overlayRadiusClass: '',
    defaultCanvasBg: 'white',
  },
  rectangular: {
    id: 'rectangular',
    label: 'Rectangular Screen Robot',
    imageUrl: '/images/robot_body_rectangular.jpg',
    alt: 'Robot companion body (rectangular display)',
    bezelClass: 'top-[9.4%] left-[39.3%] w-[21.4%] h-[15.6%] rounded-[6px]',
    overlayRadiusClass: 'rounded-[6px]',
    defaultCanvasBg: 'dark',
  },
  circular: {
    id: 'circular',
    label: 'Circular Screen Robot',
    imageUrl: '/images/robot_body.jpg',
    alt: 'Robot companion body (circular display)',
    bezelClass: 'top-[10.5%] left-[32%] w-[36%] h-[36%] rounded-full',
    overlayRadiusClass: 'rounded-full',
    defaultCanvasBg: 'dark',
  },
  none: {
    id: 'none',
    label: 'No Body (Full Canvas)',
    imageUrl: null,
    alt: '3D robot face without body frame',
    bezelClass: 'inset-0 w-full h-full rounded-3xl',
    overlayRadiusClass: 'rounded-3xl',
    defaultCanvasBg: 'dark',
  },
};

/**
 * Looks up a robot body configuration by `displayType`, falling back to `paper_robot`.
 */
export function getRobotBodyConfig(displayType?: string): RobotBodyConfig {
  if (displayType && Object.prototype.hasOwnProperty.call(ROBOT_BODIES, displayType)) {
    return ROBOT_BODIES[displayType];
  }
  return ROBOT_BODIES[DEFAULT_ROBOT_BODY_ID];
}
