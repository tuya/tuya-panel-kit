import PropTypes from 'prop-types';
import React, { PureComponent } from 'react';
import { Dimensions, I18nManager, StyleSheet, View, ViewPropTypes } from 'react-native';
import { Rect } from 'react-native-svg';
import TopBarContent from './TopBarContent';
import TopBarAction from './TopBarAction';
import getIphoneDuoLayout from './iphoneDuoLayout';
import { getIphoneDuoWindow } from '../../popup/iphoneDuo';
import RadialGradient from '../../gradient/radial-gradient';
import LinearGradient from '../../gradient/linear-gradient';
import {
  StyledTopBarContainer,
  StyledTopBar,
  TOPBAR_MARGIN,
  TOPBAR_HEIGHT,
  TOPBAR_ACTION_WIDTH,
  TOPBAR_ACTION_TEXT_WIDTH,
} from './styled';
import { RatioUtils } from '../../../utils';

export default class TopBarContainer extends PureComponent {
  static displayName = 'TopBar.Container';
  static propTypes = {
    /**
     * TopBar.Container的容器样式
     * 内部处理了IOS、IPhoneX及安卓端三种StatusBar的情况，如果不需要StatusBar可以自行定义样式。
     */
    style: ViewPropTypes.style,
    /**
     * TopBar.Container容器主体的样式
     */
    contentStyle: ViewPropTypes.style,
    onLayout: PropTypes.func,
    /**
     * TopBar.Container容器的背景，
     * 可为颜色或者渐变，渐变的格式可参考LinearGradient 或 RadialGradient
     */
    background: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
    /**
     * TopBar.Container容器的子元素，
     * 一般为TopBar.Action和TopBar.Content，TopBar.Container会对这两个组件进行自动适配位置。
     */
    children: PropTypes.array.isRequired,
  };

  static defaultProps = {
    style: null,
    background: null,
    contentStyle: null,
    onLayout: undefined,
  };

  constructor(props) {
    super(props);
    const window = getIphoneDuoWindow();
    this.isIphoneDuo = !!window;
    this.state = {
      iphoneDuoLayout: getIphoneDuoLayout(window),
      iphoneDuoContentWidth: null,
    };
    this.hasContent = false;
    this.leftItemWidth = 0;
    this.rightItemWidth = 0;
  }

  componentDidMount() {
    if (this.isIphoneDuo) {
      this.dimensionsSubscription = Dimensions.addEventListener('change', this.onDimensionsChange);
      this.onDimensionsChange({ window: Dimensions.get('window') });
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

  onDimensionsChange = ({ window }) => {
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

  onIphoneDuoContentLayout = ({ nativeEvent: { layout } }) => {
    this.setState(state => {
      if (!state.iphoneDuoLayout || state.iphoneDuoContentWidth === layout.width) {
        return null;
      }
      return { iphoneDuoContentWidth: layout.width };
    });
  };

  renderBackground(iphoneDuoLayout) {
    const { style, background } = this.props;
    if (background && typeof background === 'object' && background.stops) {
      const defaultWidth = iphoneDuoLayout ? iphoneDuoLayout.width : RatioUtils.winWidth;
      const defaultHeight = iphoneDuoLayout ? iphoneDuoLayout.height : TOPBAR_HEIGHT;
      const { width = defaultWidth, height = defaultHeight } = StyleSheet.flatten([style]);
      const dimension = { width, height };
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

  renderAction = (child, isIphoneDuo) => {
    if (!React.isValidElement(child)) {
      return child;
    }
    let childStyle = child.props.style;
    if (child.type === TopBarContent) {
      this.hasContent = true;
    }
    // 适配Actions位置
    if (child.type === TopBarAction) {
      const { spacing, source } = child.props;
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
        this.leftItemWidth += width + spacing * 2;
      } else {
        childStyle = [
          { right: this.rightItemWidth },
          isText && { width: null, maxWidth: TOPBAR_ACTION_TEXT_WIDTH },
          childStyle,
        ];
        this.rightItemWidth += width + spacing * 2;
      }
    }
    return React.cloneElement(child, {
      ...child.props,
      style: childStyle,
    });
  };

  renderContent = (child, iphoneDuoContentWidth, titleCenterOffset) => {
    // 根据所有Actions，自动适配TopBarContent位置及宽度
    if (child.type === TopBarContent) {
      let titleStyle;
      if (iphoneDuoContentWidth === null) {
        const spacing = Math.max(this.leftItemWidth, this.rightItemWidth, 70);
        const inset = Math.min(spacing, RatioUtils.winWidth / 2 - 50);
        titleStyle = {
          left: inset,
          right: inset,
          width: RatioUtils.winWidth - inset * 2 - 2 * TOPBAR_MARGIN,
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
        style: { ...titleStyle, ...child.props.style },
      });
    }
    return child;
  };

  render() {
    const { style, contentStyle, background, onLayout, children } = this.props;
    const { iphoneDuoLayout, iphoneDuoContentWidth } = this.state;
    const isColor = typeof background === 'string';
    const containerStyle = [isColor && { backgroundColor: background }];
    const rowStyle = [{ marginHorizontal: TOPBAR_MARGIN }];
    let contentWidth = null;
    let reserveStyle;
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
      const swapSides = I18nManager.isRTL && I18nManager.doLeftAndRightSwapInRTL !== false;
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
