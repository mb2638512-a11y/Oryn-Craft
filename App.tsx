import React from 'react';
import { Platform } from 'react-native';
import AndroidExperience from './apps/android/CloudOnlyApp';
import WebExperience from './apps/web/WebExperience';
import { ThemeProvider } from './src/theme/ThemeContext';

const RootExperience = Platform.OS === 'web' ? WebExperience : AndroidExperience;

export default function App() {
  return <ThemeProvider><RootExperience /></ThemeProvider>;
}
