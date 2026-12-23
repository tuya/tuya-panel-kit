/* eslint-disable prettier/prettier */
import PropTypes from 'prop-types';
import React, { Component } from 'react';
import { View, Image, Dimensions, StyleSheet, ViewPropTypes, Platform, Text } from 'react-native';
import { Rect } from 'react-native-svg';
import { TYSdk, Strings } from '../../../TYNativeApi';
import TopBar from '../topbar';
import getIphoneDuoLayout from '../topbar/iphoneDuoLayout';
import { getIphoneDuoWindow } from '../../popup/iphoneDuo';
import OfflineView from '../offline-view';
import { CoreUtils, ThemeUtils, RatioUtils } from '../../../utils';
import Notification from '../../notification';
import GlobalToast from '../../global-toast';

let LinearGradient = View;
let RadialGradient = View;

const TYNative = TYSdk.native;
const TYMobile = TYSdk.mobile;
const TYEvent = TYSdk.event;

if (TYMobile.verSupported('2.5')) {
  LinearGradient = require('../../gradient/linear-gradient').default;
  RadialGradient = require('../../gradient/radial-gradient').default;
}

const { get } = CoreUtils;
const { withTheme } = ThemeUtils;
const { isIphoneX } = RatioUtils;
const Screen = Dimensions.get('screen');
const isIos = Platform.OS === 'ios';
const dropHeight = isIos ? (isIphoneX ? 88 : 64) : 56;

class FullView extends Component {
  static propTypes = {
    theme: PropTypes.object,
    title: PropTypes.string,
    style: ViewPropTypes.style,
    topbarStyle: ViewPropTypes.style,
    hideTopbar: PropTypes.bool,
    showMenu: PropTypes.bool,
    // backgroundStyle: PropTypes.oneOfType([ViewPropTypes.style, Image.propTypes.style]),
    background: PropTypes.oneOfType([PropTypes.number, PropTypes.object, PropTypes.string]),
    onBack: PropTypes.func,
    capability: PropTypes.number,
    /**
     * 蓝牙离线提示是否覆盖整个面板(除头部栏外)
     */
    isBleOfflineOverlay: PropTypes.bool,
    // 自定义 wifi 离线
    renderWifiOfflineView: PropTypes.func,
    // 自定义蓝牙离线
    renderBleOfflineView: PropTypes.func,
    // wifi 离线的时候用户不想要重新连接跳转
    reconnectTextStyle: Text.propTypes.style,
  };

  static defaultProps = {
    theme: null,
    title: '',
    style: null,
    topbarStyle: null,
    hideTopbar: false,
    showMenu: true,
    background: null,
    onBack: null,
    capability: 0,
    isBleOfflineOverlay: true,
    renderWifiOfflineView: null,
    renderBleOfflineView: null,
    reconnectTextStyle: null,
  };

  constructor(props) {
    super(props);
    const window = getIphoneDuoWindow();
    const iphoneDuoLayout = getIphoneDuoLayout(window);
    this.isIphoneDuo = !!window;
    this.state = {
      // background: props.background,
      showNotification: false,
      showToast: false,
      information: {},
      motionStyle: {},
      successInformation: {},
      successStyle: {},
      backgroundSize: null,
      topBarBottom: iphoneDuoLayout ? iphoneDuoLayout.height : TopBar.height,
    };
  }

  componentDidMount() {
    TYEvent.on('showNotification', this.showNotification);
    TYEvent.on('hideNotification', this.hideNotification);
    TYEvent.on('showToast', this.showToast);
    TYEvent.on('hideToast', this.hideToast);
  }

  componentWillUnmount() {
    TYEvent.off('showNotification', this.showNotification);
    TYEvent.off('hideNotification', this.hideNotification);
    TYEvent.off('showToast', this.showToast);
    TYEvent.off('hideToast', this.hideToast);
  }

  onBack = tab => {
    if (!this.props.onBack || !this.props.onBack()) {
      if (tab === 'right') {
        TYNative.showDeviceMenu();
      } else {
        TYNative.back();
      }
    }
  };

  onTopBarLayout = ({ nativeEvent: { layout } }) => {
    const topBarBottom = layout.y + layout.height;
    this.setState(state => (state.topBarBottom === topBarBottom ? null : { topBarBottom }));
  };

  onBackgroundLayout = ({ nativeEvent: { layout: { width, height } } }) => {
    this.setState(({ backgroundSize }) =>
      backgroundSize && backgroundSize.width === width && backgroundSize.height === height
        ? null
        : { backgroundSize: { width, height } }
    );
  };

  get topBarMoreIconName() {
    return (
      (TYSdk.devInfo.panelConfig &&
        TYSdk.devInfo.panelConfig.fun &&
        TYSdk.devInfo.panelConfig.fun.topBarMoreIconName) ||
      'pen'
    );
  }

  showNotification = data => {
    const { motionStyle, ...rest } = data;
    this.setState({ showNotification: true, information: rest, motionStyle });
  };

  showToast = data => {
    const { style, ...rest } = data;
    this.setState({ showToast: true, successInformation: rest, successStyle: style });
  };

  hideNotification = () => {
    this.setState({ showNotification: false });
  };

  hideToast = () => {
    this.setState({ showToast: false });
  };

  renderBackground(background) {
    const { backgroundStyle } = this.props;
    const { backgroundSize } = this.state;
    const imageStyle = backgroundSize
      ? [styles.background, backgroundSize, backgroundStyle]
      : [styles.background, backgroundStyle];

    if (typeof background === 'number') {
      return (
        <Image
          fadeDuration={0}
          ref={ref => {
            this.refBackground = ref;
          }}
          style={imageStyle}
          source={background}
        />
      );
    }

    if (typeof background === 'object') {
      const { uri, stops, ...others } = background;

      // 添加网络图片背景的支持
      if (uri) {
        return (
          <Image
            fadeDuration={0}
            ref={ref => {
              this.refBackground = ref;
            }}
            style={imageStyle}
            source={{ uri }}
            {...others}
          />
        );
      }

      const gradientStyle = [backgroundSize || styles.gradientStyle, backgroundStyle];
      if (CoreUtils.isArray(stops)) {
        return (
          <RadialGradient
            ref={ref => {
              this.refBackground = ref;
            }}
            style={gradientStyle}
            {...others}
            stops={stops}
          />
        );
      }

      const { x1, y1, x2, y2, ...ostops } = background;
      const { width, height } = backgroundSize ? StyleSheet.flatten(gradientStyle) : Screen;
      return (
        <LinearGradient
          ref={ref => {
            this.refBackground = ref;
          }}
          style={gradientStyle}
          stops={ostops}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
        >
          <Rect x="0" y="0" height={height} width={width} />
        </LinearGradient>
      );
    }

    return null;
  }

  renderOfflineView() {
    const {
      appOnline,
      deviceOnline,
      showOfflineView,
      capability,
      isBleOfflineOverlay,
      renderBleOfflineView,
      renderWifiOfflineView,
      reconnectTextStyle,
      hideTopbar,
      renderTopBar,
    } = this.props;
    const show = !appOnline || !deviceOnline;
    const tipText = !appOnline
      ? Strings.getLang('appoffline')
      : !deviceOnline
      ? Strings.getLang('offline')
      : '';

    if (!show) {
      return null;
    }

    if (showOfflineView === undefined) {
      return null;
    }

    if (showOfflineView === false) {
      return null;
    }

    const { topBarBottom } = this.state;
    const followTopBar = this.isIphoneDuo && !hideTopbar && !renderTopBar;
    const offlineStyle = followTopBar
      ? [StyleSheet.absoluteFill, { top: topBarBottom }]
      : styles.offlineStyle;
    return (
      <OfflineView
        style={offlineStyle}
        text={tipText}
        textStyle={followTopBar ? { paddingBottom: topBarBottom * 2 } : styles.offlineText}
        appOnline={appOnline}
        deviceOnline={deviceOnline}
        capability={capability}
        isBleOfflineOverlay={isBleOfflineOverlay}
        renderWifiOfflineView={renderWifiOfflineView}
        renderBleOfflineView={renderBleOfflineView}
        reconnectTextStyle={reconnectTextStyle}
      />
    );
  }

  // 渲染Notification
  renderNotification() {
    return (
      <Notification
        onClose={() => this.setState({ showNotification: false })}
        motionConfig={{ dropHeight }}
        {...this.state.information}
        show={this.state.showNotification}
        motionStyle={[{ zIndex: 99 }, this.state.motionStyle]}
      />
    );
  }

  // 渲染全局成功Toast
  renderGlobalToast() {
    return (
      <GlobalToast
        onFinish={() => this.setState({ showToast: false })}
        {...this.state.successInformation}
        show={this.state.showToast}
        style={[{ zIndex: 999 }, this.state.successStyle]}
      />
    );
  }

  renderTopBar() {
    const { title, topbarStyle, hideTopbar, renderTopBar, topbarTextStyle } = this.props;
    const { isShare } = this.state;

    if (!hideTopbar) {
      if (renderTopBar) {
        return renderTopBar();
      }
      const uiPhase = TYSdk.devInfo.uiPhase || 'release';
      const { color } = StyleSheet.flatten(topbarTextStyle) || {};
      const isShowMore = !(isShare || !this.props.showMenu);
      const actions = [
        {
          accessibilityLabel: 'TopBar_Btn_RightItem',
          name: this.topBarMoreIconName,
          onPress: () => this.onBack('right'),
        },
        uiPhase !== 'release' && {
          accessibilityLabel: 'TopBar_Preview',
          style: {
            backgroundColor: '#57DD43',
            borderWidth: 1,
          },
          contentStyle: { fontSize: 12 },
          color: '#000',
          source: 'Preview',
          disabled: true,
        },
      ].filter(v => !!v);
      return (
        <TopBar
          style={[{ zIndex: 999 }, topbarStyle]}
          onLayout={this.isIphoneDuo ? this.onTopBarLayout : undefined}
          title={title}
          titleStyle={topbarTextStyle}
          color={color}
          actions={isShowMore ? actions : null}
          onBack={() => this.onBack('left')}
        />
      );
    }

    return null;
  }

  renderStatusBar() {
    const { renderStatusBar } = this.props;

    if (renderStatusBar) {
      return renderStatusBar();
    }

    return null;
  }

  render() {
    const { style, theme } = this.props;
    const background = this.props.background || get(theme, 'global.background', '#f8f8f8');
    const isBgColor = typeof background === 'string';
    return (
      <View
        ref={ref => {
          this.refRootView = ref;
        }}
        onLayout={this.isIphoneDuo ? this.onBackgroundLayout : undefined}
        style={[styles.container, isBgColor && { backgroundColor: background }, style]}
      >
        {this.renderStatusBar()}
        {!isBgColor && this.renderBackground(background)}
        {this.renderNotification()}
        {this.renderTopBar()}
        {this.renderGlobalToast()}
        {this.props.children}
        {this.renderOfflineView()}
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  background: {
    backgroundColor: 'transparent',
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    top: 0,
    resizeMode: 'stretch',
    width: Screen.width,
    height: Screen.height,
  },

  offlineStyle: {
    width: Screen.width,
    height: Screen.height - TopBar.height,
    position: 'absolute',
    top: TopBar.height,
  },

  offlineText: {
    paddingBottom: TopBar.height * 2,
  },

  gradientStyle: {
    width: Screen.width,
    height: Screen.height,
  },
});

export default withTheme(FullView);
