import { registerRootComponent } from 'expo';

import App from './App';
// Background task definitions must load at startup, before the app renders.
import './src/notify';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
