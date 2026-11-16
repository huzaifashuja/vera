import { reloadAppAsync } from 'expo';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { crash } from '../i18n/crash';
import { color, space } from '../theme';
import { Button } from './Button';
import { MascotImage } from './MascotImage';
import { Body, Heading } from './Text';

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * Top-level safety net: a render error anywhere shows a calm screen instead of a blank app.
 * "Try again" remounts the tree; "Restart app" reloads the JavaScript (works in release builds too).
 * Sits above the providers, so it uses no context and no navigation.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Sukoon crashed while rendering', error, info.componentStack);
  }

  private reset = () => this.setState({ error: null });

  private restart = () => {
    reloadAppAsync('error boundary').catch(() => this.reset());
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={styles.page}>
        <ScrollView contentContainerStyle={styles.content}>
          <MascotImage size={112} pose="confused" />
          <Heading level={2} style={styles.center}>
            {crash.title}
          </Heading>
          <Body tone="ink2" style={styles.center}>
            {crash.body}
          </Body>
          <View style={styles.actions}>
            <Button label={crash.tryAgain} onPress={this.reset} />
            <Button variant="secondary" label={crash.restart} onPress={this.restart} />
          </View>
        </ScrollView>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.paper },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.xl,
  },
  center: { textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: space.sm, marginTop: space.sm },
});
