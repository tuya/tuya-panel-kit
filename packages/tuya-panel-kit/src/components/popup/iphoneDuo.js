import React from 'react';
import PropTypes from 'prop-types';
import { Dimensions, Platform } from 'react-native';

export function getIphoneDuoWindow() {
  if (Platform.OS !== 'ios' || Platform.isPad) return null;
  const window = Dimensions.get('window');
  return window && window.isFoldableDevice === true ? window : null;
}

export class IphoneDuoViewport extends React.PureComponent {
  static propTypes = { children: PropTypes.func.isRequired };

  state = { window: Dimensions.get('window') };

  componentDidMount() {
    this.subscription = Dimensions.addEventListener('change', this.handleChange);
    this.handleChange({ window: Dimensions.get('window') });
  }

  componentWillUnmount() {
    if (this.subscription && this.subscription.remove) {
      this.subscription.remove();
    } else {
      Dimensions.removeEventListener('change', this.handleChange);
    }
  }

  handleChange = ({ window }) => {
    if (window && Number.isFinite(window.width) && window.width > 0) {
      this.setState({ window });
    }
  };

  render() {
    return this.props.children(this.state.window);
  }
}
