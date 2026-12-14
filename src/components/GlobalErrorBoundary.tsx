import React from 'react';
import {
  View,
  Text,
  ScrollView,
  useWindowDimensions,
  Clipboard,
} from 'react-native';
import {useM3Colors} from '../theme/M3PaletteContext';
import TVTouchable from './tv/TVTouchable';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import {restartApp} from '../lib/appRestart';
import {showAppDialog} from '../lib/zustand/appDialogStore';
import {getCrashlytics, isFirebaseNativeReady} from '../lib/utils/firebaseSafe';
import {hideBootSplash} from '../lib/utils/bootSplash';

interface GlobalErrorBoundaryProps {
  children: React.ReactNode;
}

interface GlobalErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
  showDetails: boolean;
}

export default class GlobalErrorBoundary extends React.Component<
  GlobalErrorBoundaryProps,
  GlobalErrorBoundaryState
> {
  constructor(props: GlobalErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      showDetails: false,
    };
  }

  static getDerivedStateFromError(
    error: Error,
  ): Partial<GlobalErrorBoundaryState> {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error(' Global Error Boundary caught an error:', error);
    console.error('Error Info:', errorInfo);

    this.setState({
      errorInfo,
    });

    hideBootSplash().catch(() => {});

    // Log error details for debugging
    this.logErrorDetails(error, errorInfo);

    // Report to Crashlytics
    try {
      const hasFirebase =
        Boolean(Constants?.expoConfig?.extra?.hasFirebase) &&
        isFirebaseNativeReady();
      if (hasFirebase) {
        const crashlytics = getCrashlytics();
        crashlytics &&
          crashlytics().setAttributes({
            app_version: String(Application.nativeApplicationVersion || ''),
            build_version: String(Application.nativeBuildVersion || ''),
          });
        crashlytics && crashlytics().recordError(error);
      }
    } catch {}
  }

  logErrorDetails = (error: Error, errorInfo: React.ErrorInfo) => {
    const errorDetails = {
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
      timestamp: new Date().toISOString(),
      appVersion: Application.nativeApplicationVersion,
      buildVersion: Application.nativeBuildVersion,
    };

    console.log('📝 Error Details:', JSON.stringify(errorDetails, null, 2));
  };

  handleRestart = async () => {
    try {
      await restartApp('Error boundary recovery');
    } catch (reloadError) {
      console.error('Failed to reload app:', reloadError);
      this.resetError();
    }
  };

  resetError = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      showDetails: false,
    });
  };

  showErrorReport = () => {
    const {error, errorInfo} = this.state;
    if (!error) {
      return;
    }

    const errorReport = `
App Version: ${Application.nativeApplicationVersion}
Build: ${Application.nativeBuildVersion}
Time: ${new Date().toLocaleString()}

Error: ${error.message}

Stack Trace:
${error.stack}

Component Stack:
${errorInfo?.componentStack || 'Not available'}
    `;

    showAppDialog({
      title: 'Error Report',
      message:
        'Error details have been logged to console. You can copy this information for support.',
      variant: 'error',
      actions: [
        {
          label: 'Copy report',
          onPress: () => Clipboard.setString(errorReport),
        },
        {label: 'OK', variant: 'primary'},
      ],
    });
  };

  toggleDetails = () => {
    this.setState(prevState => ({
      showDetails: !prevState.showDetails,
    }));
  };

  render() {
    if (this.state.hasError && this.state.error) {
      return (
        <ErrorFallbackUI
          error={this.state.error}
          errorInfo={this.state.errorInfo}
          showDetails={this.state.showDetails}
          onRestart={this.handleRestart}
          onReset={this.resetError}
          onToggleDetails={this.toggleDetails}
          onShowReport={this.showErrorReport}
        />
      );
    }

    return this.props.children;
  }
}

interface ErrorFallbackUIProps {
  error: Error;
  errorInfo: React.ErrorInfo | null;
  showDetails: boolean;
  onRestart: () => void;
  onReset: () => void;
  onToggleDetails: () => void;
  onShowReport: () => void;
}

const ErrorFallbackUI: React.FC<ErrorFallbackUIProps> = ({
  error,
  errorInfo,
  showDetails,
  onRestart,
  onReset,
  onToggleDetails,
  onShowReport,
}) => {
  const colors = useM3Colors();
  const primary = colors.primary;
  const {width} = useWindowDimensions();
  const isTablet = width > 768;

  return (
    <View className="flex-1" style={{backgroundColor: colors.background}}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          padding: isTablet ? 32 : 16,
          minHeight: '100%',
          justifyContent: 'center',
        }}>
        <View className="items-center mb-8">
          <View
            className="w-20 h-20 rounded-full items-center justify-center mb-4"
            style={{backgroundColor: colors.errorContainer}}>
            <Ionicons name="warning" size={40} color={colors.error} />
          </View>

          <Text
            className="text-2xl font-bold text-center mb-2"
            style={{color: colors.onBackground}}>
            Oops! Something went wrong
          </Text>

          <Text
            className="text-base text-center leading-6"
            style={{color: colors.onSurfaceVariant}}>
            The app encountered an unexpected error and needs to restart.
          </Text>
        </View>

        <View
          className="rounded-2xl p-4 mb-6"
          style={{
            backgroundColor: colors.surfaceContainerLow,
            borderColor: colors.outlineVariant,
            borderWidth: 1,
          }}>
          <Text
            className="text-sm font-medium mb-2"
            style={{color: colors.error}}>
            Error Details:
          </Text>
          <Text className="text-sm" style={{color: colors.onSurface}}>
            {error.message || 'Unknown error occurred'}
          </Text>
        </View>

        {showDetails && (
          <View
            className="rounded-2xl p-4 mb-6"
            style={{
              backgroundColor: colors.surfaceContainerLow,
              borderColor: colors.outlineVariant,
              borderWidth: 1,
            }}>
            <Text
              className="text-sm font-medium mb-2"
              style={{color: colors.primary}}>
              Technical Details:
            </Text>
            <ScrollView className="max-h-32">
              <Text
                className="text-xs font-mono"
                style={{color: colors.onSurfaceVariant}}>
                {error.stack}
              </Text>
              {errorInfo?.componentStack && (
                <Text
                  className="text-xs font-mono mt-2"
                  style={{color: colors.onSurfaceVariant}}>
                  Component Stack:{'\n'}
                  {errorInfo.componentStack}
                </Text>
              )}
            </ScrollView>
          </View>
        )}

        <View className="space-y-3">
          <TVTouchable
            hasTVPreferredFocus
            onPress={onRestart}
            className="rounded-2xl py-4 px-6 items-center"
            style={{backgroundColor: colors.error}}
            activeOpacity={0.8}>
            <View className="flex-row items-center">
              <Ionicons name="refresh" size={20} color={colors.onError} />
              <Text
                className="font-semibold text-base ml-2"
                style={{color: colors.onError}}>
                Restart App
              </Text>
            </View>
          </TVTouchable>

          <TVTouchable
            onPress={onReset}
            className="rounded-2xl py-4 px-6 items-center"
            style={{
              backgroundColor: colors.secondaryContainer,
              borderColor: colors.outlineVariant,
              borderWidth: 1,
            }}
            activeOpacity={0.8}>
            <View className="flex-row items-center">
              <Ionicons
                name="arrow-back"
                size={20}
                color={colors.onSecondaryContainer}
              />
              <Text
                className="font-semibold text-base ml-2"
                style={{color: colors.onSecondaryContainer}}>
                Try Again
              </Text>
            </View>
          </TVTouchable>

          <View className="flex-row space-x-3">
            <TVTouchable
              onPress={onToggleDetails}
              className="flex-1 rounded-xl py-3 px-4 items-center"
              style={{backgroundColor: colors.surfaceContainerHigh}}
              activeOpacity={0.8}>
              <View className="flex-row items-center">
                <Ionicons
                  name={showDetails ? 'eye-off' : 'eye'}
                  size={16}
                  color={colors.onSurfaceVariant}
                />
                <Text
                  className="text-sm ml-2"
                  style={{color: colors.onSurfaceVariant}}>
                  {showDetails ? 'Hide' : 'Show'} Details
                </Text>
              </View>
            </TVTouchable>

            <TVTouchable
              onPress={onShowReport}
              className="flex-1 rounded-xl py-3 px-4 items-center"
              style={{backgroundColor: colors.surfaceContainerHigh}}
              activeOpacity={0.8}>
              <View className="flex-row items-center">
                <Ionicons name="bug" size={16} color={colors.onSurfaceVariant} />
                <Text
                  className="text-sm ml-2"
                  style={{color: colors.onSurfaceVariant}}>
                  Report
                </Text>
              </View>
            </TVTouchable>
          </View>
        </View>

        <View
          className="mt-8 pt-6 border-t"
          style={{borderTopColor: colors.outlineVariant}}>
          <Text
            className="text-xs text-center"
            style={{color: colors.onSurfaceVariant}}>
            App Version: {Application.nativeApplicationVersion} (
            {Application.nativeBuildVersion})
          </Text>
          <Text
            className="text-xs text-center mt-1"
            style={{color: colors.onSurfaceVariant}}>
            Report diagnostics from Settings → About & updates
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};
