import React from 'react';
import PropTypes from 'prop-types';
import { Dimensions } from 'react-native';
import withSkeleton from './withSkeleton';
import { getIphoneDuoWindow } from './iphoneDuo';

const getOrientation = window => {
  if (!window || window.width === window.height) return null;
  return window.width > window.height ? 'landscape' : 'portrait';
};

const cloneContent = content => {
  if (Array.isArray(content)) return content.map(cloneContent);
  return React.isValidElement(content) ? React.cloneElement(content) : content;
};

class CustomPopup extends React.Component {
  static displayName = 'Custom';

  static propTypes = {
    /**
     * 自定义内容
     */
    content: PropTypes.any.isRequired,
    /**
     * 是否在窗口横竖屏切换时重新渲染自定义内容
     */
    rerenderOnRotation: PropTypes.bool,
  };

  static defaultProps = {
    rerenderOnRotation: false,
  };

  isIphoneDuo = !!getIphoneDuoWindow();

  componentDidMount() {
    if (this.isIphoneDuo && this.props.rerenderOnRotation) this.subscribeToRotation();
  }

  componentDidUpdate(prevProps) {
    const { rerenderOnRotation } = this.props;
    if (!this.isIphoneDuo || prevProps.rerenderOnRotation === rerenderOnRotation) return;

    if (rerenderOnRotation) this.subscribeToRotation();
    else this.unsubscribeFromRotation();
  }

  componentWillUnmount() {
    if (this.isIphoneDuo && this.props.rerenderOnRotation) this.unsubscribeFromRotation();
  }

  subscribeToRotation() {
    this.orientation = getOrientation(Dimensions.get('window'));
    const subscription = Dimensions.addEventListener('change', this.onDimensionsChange);
    this.unsubscribeFromRotation =
      subscription && subscription.remove
        ? () => subscription.remove()
        : () => Dimensions.removeEventListener('change', this.onDimensionsChange);
  }

  onDimensionsChange = ({ window }) => {
    const orientation = getOrientation(window);
    if (!orientation) return;

    const previousOrientation = this.orientation;
    this.orientation = orientation;
    if (previousOrientation && previousOrientation !== orientation) this.forceUpdate();
  };

  render() {
    const { content, rerenderOnRotation } = this.props;
    // Give React a new element without changing its key or resetting its state.
    return this.isIphoneDuo && rerenderOnRotation ? cloneContent(content) : content;
  }
}

export const CustomModal = withSkeleton(CustomPopup, true);

export default withSkeleton(CustomPopup);
