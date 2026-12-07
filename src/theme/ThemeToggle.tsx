import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from './ThemeContext';

export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { dark, toggleTheme } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={dark ? 'Switch to light theme' : 'Switch to dark theme'} onPress={toggleTheme} style={[styles.button, dark ? styles.dark : styles.light, compact && styles.compact]}>
    <Text style={[styles.icon, dark ? styles.darkText : styles.lightText]}>{dark ? '☀' : '☾'}</Text>
    {!compact ? <Text style={[styles.label, dark ? styles.darkText : styles.lightText]}>{dark ? 'Light mode' : 'Dark mode'}</Text> : null}
  </Pressable>;
}
const styles=StyleSheet.create({
 button:{height:38,paddingHorizontal:12,borderRadius:12,borderWidth:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7},
 dark:{backgroundColor:'#171D2C',borderColor:'#35405A'},
 light:{backgroundColor:'#FFFFFF',borderColor:'#E1DBEB'},
 compact:{width:38,paddingHorizontal:0},
 icon:{fontSize:16,fontWeight:'900'},
 label:{fontSize:10,fontWeight:'800'},
 darkText:{color:'#E9E4F7'},
 lightText:{color:'#55466F'}
});
