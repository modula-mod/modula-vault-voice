/**
 * Platform-neutral RN primitives for this client. Only react-native
 * components that react-native-web also renders (View, Text, Pressable,
 * ScrollView, TextInput, Switch) — the identical tree runs on iOS,
 * Android and web (host bundler aliases react-native -> react-native-web).
 * No Platform branches, no native modules, no DOM.
 */
import React, {type ReactNode} from 'react';
import {Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useColorScheme} from 'react-native';

export function usePalette() {
  const dark = useColorScheme() === 'dark';
  return dark
    ? {bg: '#101314', card: '#1a1f21', text: '#f2f5f5', muted: '#a7b3b5', border: '#2c3436', accent: '#369CAA', danger: '#e07a6b'}
    : {bg: '#f6f8f8', card: '#ffffff', text: '#162022', muted: '#5d6d70', border: '#dde5e6', accent: '#369CAA', danger: '#b3402e'};
}
export type Palette = ReturnType<typeof usePalette>;

export function Screen({title, children}: {title: string; children: ReactNode}) {
  const p = usePalette();
  return (
    <ScrollView style={{backgroundColor: p.bg}} contentContainerStyle={s.screen}>
      <Text accessibilityRole="header" style={[s.title, {color: p.text}]}>{title}</Text>
      {children}
    </ScrollView>
  );
}

export function Section({title, children}: {title?: string; children: ReactNode}) {
  const p = usePalette();
  return (
    <View style={[s.card, {backgroundColor: p.card, borderColor: p.border}]}>
      {title ? <Text style={[s.section, {color: p.muted}]}>{title}</Text> : null}
      {children}
    </View>
  );
}

export function Note({children, danger}: {children: ReactNode; danger?: boolean}) {
  const p = usePalette();
  return <Text style={[s.note, {color: danger ? p.danger : p.muted}]}>{children}</Text>;
}

export function ToggleRow({label, hint, value, onChange, disabled}: {
  label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean;
}) {
  const p = usePalette();
  return (
    <View style={s.row}>
      <View style={s.grow}>
        <Text style={[s.label, {color: p.text}]}>{label}</Text>
        {hint ? <Text style={[s.note, {color: p.muted}]}>{hint}</Text> : null}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} disabled={disabled} />
    </View>
  );
}

export function TextField({label, hint, value, onChange, placeholder, keyboard}: {
  label: string; hint?: string; value: string; onChange: (v: string) => void;
  placeholder?: string; keyboard?: 'default' | 'numeric' | 'decimal-pad';
}) {
  const p = usePalette();
  return (
    <View style={s.field}>
      <Text style={[s.label, {color: p.text}]}>{label}</Text>
      {hint ? <Text style={[s.note, {color: p.muted}]}>{hint}</Text> : null}
      <TextInput
        accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder}
        placeholderTextColor={p.muted} keyboardType={keyboard ?? 'default'} autoCapitalize="none"
        style={[s.input, {color: p.text, borderColor: p.border, backgroundColor: p.bg}]}
      />
    </View>
  );
}

export function ChoiceRow<T extends string>({label, value, options, onChange}: {
  label: string; value: T; options: readonly {value: T; label: string}[]; onChange: (v: T) => void;
}) {
  const p = usePalette();
  return (
    <View style={s.field}>
      <Text style={[s.label, {color: p.text}]}>{label}</Text>
      <View style={s.choices}>
        {options.map(o => (
          <Pressable key={o.value} accessibilityRole="button" accessibilityState={{selected: o.value === value}}
            onPress={() => onChange(o.value)}
            style={[s.chip, {borderColor: p.border, backgroundColor: o.value === value ? p.accent : p.bg}]}>
            <Text style={{color: o.value === value ? '#ffffff' : p.text, fontSize: 14}}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function ActionButton({label, onPress, disabled, primary}: {
  label: string; onPress: () => void; disabled?: boolean; primary?: boolean;
}) {
  const p = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{disabled: !!disabled}} disabled={disabled} onPress={onPress}
      style={({pressed}) => [s.button, {
        backgroundColor: primary ? p.accent : p.bg, borderColor: p.border,
        opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
      }]}>
      <Text style={{color: primary ? '#ffffff' : p.text, fontSize: 15, fontWeight: '600'}}>{label}</Text>
    </Pressable>
  );
}

/** Comma-separated list <-> string[]; empty text is an empty list. */
export const listToText = (v: readonly string[] | null | undefined) => (v ?? []).join(', ');
export const textToList = (t: string) => [...new Set(t.split(',').map(x => x.trim()).filter(Boolean))];

const s = StyleSheet.create({
  screen: {padding: 20, gap: 16},
  title: {fontSize: 26, fontWeight: '700'},
  card: {borderWidth: 1, borderRadius: 18, padding: 16, gap: 12},
  section: {fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase'},
  label: {fontSize: 15, fontWeight: '600'},
  note: {fontSize: 13, lineHeight: 18},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  grow: {flex: 1, gap: 2},
  field: {gap: 6},
  input: {borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15},
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7},
  button: {borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, alignItems: 'center'},
});
