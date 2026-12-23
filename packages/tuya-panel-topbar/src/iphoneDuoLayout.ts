import { Dimensions, Platform, ScaledSize } from 'react-native';

type NavigationMetrics = {
  statusBarHeight?: number;
  navBarHeight?: number;
  rightReserve?: number;
};

type IphoneDuoWindow = ScaledSize &
  NavigationMetrics & {
    isFoldableDevice?: boolean;
    statusHeight?: number;
    navMetrics?: NavigationMetrics;
  };

export const getIphoneDuoWindow = () => {
  if (Platform.OS !== 'ios' || Platform.isPad) return null;
  const window = Dimensions.get('window') as IphoneDuoWindow;
  return window && window.isFoldableDevice === true ? window : null;
};

const CONTENT_HEIGHT = 44;

const isNonNegativeNumber = (value: number | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

export default function getIphoneDuoLayout(window: IphoneDuoWindow | null) {
  if (!window || window.isFoldableDevice !== true) {
    return null;
  }

  const { width, statusHeight, navMetrics } = window;
  const {
    statusBarHeight = window.statusBarHeight,
    navBarHeight = window.navBarHeight,
    rightReserve = window.rightReserve,
  } = navMetrics || {};
  const status = statusBarHeight === undefined ? statusHeight : statusBarHeight;
  if (
    !isNonNegativeNumber(status) ||
    !isNonNegativeNumber(navBarHeight) ||
    !isNonNegativeNumber(rightReserve) ||
    !Number.isFinite(width) ||
    width <= rightReserve
  ) {
    return null;
  }

  const topGap = Math.max(24, status - navBarHeight) + 2;
  return {
    width,
    rightReserve,
    topGap,
    contentHeight: CONTENT_HEIGHT,
    height: Math.max(status, navBarHeight, topGap + CONTENT_HEIGHT),
  };
}
