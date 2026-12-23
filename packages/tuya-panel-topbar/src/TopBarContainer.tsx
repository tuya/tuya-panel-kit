import React, { PureComponent } from 'react';
import {
  Dimensions,
  I18nManager,
  LayoutChangeEvent,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { Rect } from 'react-native-svg';
import { RadialGradient, LinearGradient } from 'tuya-panel-kit';
import { Utils } from 'tuya-panel-utils';
import TopBarContent from './TopBarContent';
import TopBarAction from './TopBarAction';
import getIphoneDuoLayout, { getIphoneDuoWindow } from './iphoneDuoLayout';
import {
  StyledTopBarContainer,
  StyledTopBar,
  TOPBAR_MARGIN,
  TOPBAR_HEIGHT,
  TOPBAR_ACTION_WIDTH,
  TOPBAR_ACTION_TEXT_WIDTH,
} from './styled';
import { ITopBarContainerProps } from './interface';

const { winWidth } = Utils.RatioUtils;
const direction = I18nManager as typeof I18nManager & { doLeftAndRightSwapInRTL?: boolean };

type TopBarChildProps = {
  style?: StyleProp<ViewStyle>;
  spacing?: number;
  source?: string;
};

type TopBarState = {
  iphoneDuoLayout: ReturnType<typeof getIphoneDuoLayout>;
  iphoneDuoContentWidth: number | null;
};

export default class TopBarContainer extends PureComponent<ITopBarContainerProps, TopBarState> {
  static displayName = 'TopBar.Container';
  static defaultProps = {
    style: null,
    background: null,
    contentStyle: null,
    onLayout: undefined,
  };

  private readonly isIphoneDuo: boolean;
  private dimensionsSubscription?: { remove(): void };
  private hasContent = false;
  private leftItemWidth = 0;
  private rightItemWidth = 0;

  constructor(props: ITopBarContainerProps) {
    super(props);
    const window = getIphoneDuoWindow();
    this.isIphoneDuo = !!window;
    this.state = {
      iphoneDuoLayout: getIphoneDuoLayout(window),
      iphoneDuoContentWidth: null,
    };
  }

  componentDidMount() {
    if (this.isIphoneDuo) {
      this.dimensionsSubscription = Dimensions.addEventListener(
        'change',
        this.onDimensionsChange
      ) as unknown as { remove(): void } | undefined;
      this.onDimensionsChange({ window: getIphoneDuoWindow() });
    }
  }

  componentWillUpdate() {
    this.hasContent = false;
    this.leftItemWidth = 0;
    this.rightItemWidth = 0;
  }

  componentWillUnmount() {
    if (this.dimensionsSubscription) {
      this.dimensionsSubscription.remove();
    } else if (this.isIphoneDuo) {
      Dimensions.removeEventListener('change', this.onDimensionsChange);
    }
  }

  onDimensionsChange = ({ window }: { window: ReturnType<typeof getIphoneDuoWindow> }) => {
    const iphoneDuoLayout = getIphoneDuoLayout(window);
    this.setState(state => {
      const previousLayout = state.iphoneDuoLayout;
      const sameWidth =
        iphoneDuoLayout &&
        previousLayout &&
        iphoneDuoLayout.width === previousLayout.width &&
        iphoneDuoLayout.rightReserve === previousLayout.rightReserve;
      return {
        iphoneDuoLayout,
        iphoneDuoContentWidth: sameWidth ? state.iphoneDuoContentWidth : null,
      };
    });
  };

  onIphoneDuoContentLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    this.setState(state => {
      if (!state.iphoneDuoLayout || state.iphoneDuoContentWidth === layout.width) {
        return null;
      }
      return { iphoneDuoContentWidth: layout.width };
    });
  };

  renderBackground(iphoneDuoLayout: TopBarState['iphoneDuoLayout']) {
    const { style, background } = this.props;
    if (background && typeof background === 'object' && background.stops) {
      const defaultWidth = iphoneDuoLayout ? iphoneDuoLayout.width : winWidth;
      const defaultHeight = iphoneDuoLayout ? iphoneDuoLayout.height : TOPBAR_HEIGHT;
      const { width = defaultWidth, height = defaultHeight } = StyleSheet.flatten([style]);
      const dimension = { width, height };
      // @ts-ignore
      const { x1 = '0%', y1 = '0%', x2 = '0%', y2 = '100%', stops } = background;
      if (Array.isArray(stops)) {
        return <RadialGradient style={dimension} stops={stops} />;
      }
      return (
        <LinearGradient style={dimension} stops={stops} x1={x1} y1={y1} x2={x2} y2={y2}>
          <Rect x="0" y="0" {...dimension} />
        </LinearGradient>
      );
    }
    return null;
  }

  renderAction = (child: React.ReactNode, isIphoneDuo: boolean) => {
    if (!React.isValidElement<TopBarChildProps>(child)) {
      return child;
    }
    let childStyle = child.props.style;
    if (child.type === TopBarContent) {
      this.hasContent = true;
    }
    // 适配Actions位置
    if (child.type === TopBarAction) {
      const { spacing = TOPBAR_MARGIN, source } = child.props;
      const isText = typeof source === 'string';
      const defaultWidth = isText ? TOPBAR_ACTION_TEXT_WIDTH : TOPBAR_ACTION_WIDTH;
      const { width = defaultWidth, display } = StyleSheet.flatten([childStyle]);
      if (isIphoneDuo && display === 'none') return child;
      if (!this.hasContent) {
        childStyle = [
          { left: this.leftItemWidth },
          isText && { width: null, maxWidth: TOPBAR_ACTION_TEXT_WIDTH },
          childStyle,
        ];
        if (typeof width === 'number') {
          this.leftItemWidth += width + spacing * 2;
        }
      } else {
        childStyle = [
          { right: this.rightItemWidth },
          isText && { width: null, maxWidth: TOPBAR_ACTION_TEXT_WIDTH },
          childStyle,
        ];
        if (typeof width === 'number') {
          this.rightItemWidth += width + spacing * 2;
        }
      }
    }
    return React.cloneElement(child, {
      ...child.props,
      style: childStyle,
    });
  };

  renderContent = (
    child: React.ReactNode,
    iphoneDuoContentWidth: number | null,
    titleCenterOffset: number
  ) => {
    // 根据所有Actions，自动适配TopBarContent位置及宽度
    if (React.isValidElement<TopBarChildProps>(child) && child.type === TopBarContent) {
      let titleStyle;
      if (iphoneDuoContentWidth === null) {
        const spacing = Math.max(this.leftItemWidth, this.rightItemWidth, 70);
        const inset = Math.min(spacing, winWidth / 2 - 50);
        titleStyle = {
          left: inset,
          right: inset,
          width: winWidth - inset * 2 - 2 * TOPBAR_MARGIN,
        };
      } else {
        // Use equal space about the full row center, including the actions on both sides.
        const actionInset = Math.max(
          this.leftItemWidth - titleCenterOffset,
          this.rightItemWidth + titleCenterOffset
        );
        const preferredInset = Math.max(70, actionInset);
        const inset = preferredInset * 2 < iphoneDuoContentWidth ? preferredInset : actionInset;
        const width = Math.max(0, iphoneDuoContentWidth - inset * 2);
        const centeredInset = (iphoneDuoContentWidth - width) / 2;
        titleStyle = {
          left: centeredInset + titleCenterOffset,
          right: centeredInset - titleCenterOffset,
          width,
        };
      }
      return React.cloneElement(child, {
        ...child.props,
        style: { ...titleStyle, ...(child.props.style as ViewStyle) },
      });
    }
    return child;
  };

  render() {
    const { style, contentStyle, background, onLayout, children } = this.props;
    const { iphoneDuoLayout, iphoneDuoContentWidth } = this.state;
    const isColor = typeof background === 'string';
    const containerStyle: StyleProp<ViewStyle>[] = [isColor && { backgroundColor: background }];
    const rowStyle: StyleProp<ViewStyle>[] = [{ marginHorizontal: TOPBAR_MARGIN }];
    let contentWidth: number | null = null;
    let reserveStyle: ViewStyle | undefined;
    let titleCenterOffset = 0;
    if (iphoneDuoLayout) {
      containerStyle.push({ height: iphoneDuoLayout.height });
      rowStyle.push({ height: iphoneDuoLayout.contentHeight, marginTop: iphoneDuoLayout.topGap });
      const { width, rightReserve } = iphoneDuoLayout;
      const estimatedWidth = Math.max(0, width - rightReserve - 2 * TOPBAR_MARGIN);
      contentWidth =
        iphoneDuoContentWidth === null
          ? estimatedWidth
          : Math.min(iphoneDuoContentWidth, estimatedWidth);
      // The host reserve is on the physical right, even when RN swaps left and right.
      const swapSides = direction.isRTL && direction.doLeftAndRightSwapInRTL !== false;
      reserveStyle = swapSides ? { marginLeft: rightReserve } : { marginRight: rightReserve };
      titleCenterOffset = (swapSides ? -rightReserve : rightReserve) / 2;
    }
    containerStyle.push(style);
    rowStyle.push(contentStyle);
    const content = React.Children.toArray(children)
      .map(child => this.renderAction(child, !!iphoneDuoLayout))
      .map(child => this.renderContent(child, contentWidth, titleCenterOffset));
    return (
      <StyledTopBarContainer style={containerStyle} onLayout={onLayout}>
        {this.renderBackground(iphoneDuoLayout)}
        <StyledTopBar style={rowStyle}>
          {iphoneDuoLayout ? (
            <View
              onLayout={this.onIphoneDuoContentLayout}
              style={[styles.iphoneDuoContent, reserveStyle]}
            >
              {content}
            </View>
          ) : (
            content
          )}
        </StyledTopBar>
      </StyledTopBarContainer>
    );
  }
}

const styles = StyleSheet.create({
  iphoneDuoContent: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
});
