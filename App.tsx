import React from 'react';
import { Platform } from 'react-native';
import CloudOnlyApp from './CloudOnlyApp';
import WebExperience from './WebExperience';
import { ThemeProvider } from './src/theme/ThemeContext';

const RootExperience = Platform.OS === 'web' ? WebExperience : CloudOnlyApp;

export default function App() {
  return <ThemeProvider><RootExperience /></ThemeProvider>;
}
