import { Platform } from 'react-native';
import CloudOnlyApp from './CloudOnlyApp';
import WebExperience from './WebExperience';

export default Platform.OS === 'web' ? WebExperience : CloudOnlyApp;
