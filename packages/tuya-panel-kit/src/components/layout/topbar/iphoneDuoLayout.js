const CONTENT_HEIGHT = 44;

const isNonNegativeNumber = value => Number.isFinite(value) && value >= 0;

export default function getIphoneDuoLayout(window) {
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
