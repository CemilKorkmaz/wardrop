import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import { buildAvatarHtml } from './avatarHtml';
import { colors } from '../theme';
import type { AvatarGender, AvatarModel, LookItem } from '../types';
import type { WebViewProps } from 'react-native-webview';
import threeSource from '../assets/threeSource';
import { AVATAR_MODELS } from '../assets/avatarModels';

interface Props {
  look: LookItem[];
  avatarColor?: string;
  gender?: AvatarGender;
  model?: AvatarModel;
  style?: StyleProp<ViewStyle>;
}

export default function Avatar3D({ look, avatarColor = '#D7A69E', gender = 'female', model, style }: Props) {
  const webRef = useRef<WebView | null>(null);
  const frameRef = useRef<any>(null);
  const setWebRef = useCallback((node: WebView | null) => {
    webRef.current = node;
  }, []);
  const initial = useRef({ look, avatarColor, gender, model });
  const html = useMemo(
    () => buildAvatarHtml(threeSource, AVATAR_MODELS, initial.current.look, initial.current.avatarColor, initial.current.gender, initial.current.model ?? initial.current.gender),
    [],
  );
  const lookKey = JSON.stringify(look);

  useEffect(() => {
    if (Platform.OS === 'web') {
      frameRef.current?.contentWindow?.postMessage(JSON.stringify({ type: 'look', look }), '*');
    } else {
      webRef.current?.injectJavaScript(`window.setLook && window.setLook(${lookKey}); true;`);
    }
  }, [lookKey]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      frameRef.current?.contentWindow?.postMessage(JSON.stringify({ type: 'avatar', color: avatarColor }), '*');
    } else {
      webRef.current?.injectJavaScript(`window.setAvatar && window.setAvatar(${JSON.stringify(avatarColor)}); true;`);
    }
  }, [avatarColor]);

  const activeModel = model ?? gender;
  useEffect(() => {
    if (Platform.OS === 'web') {
      frameRef.current?.contentWindow?.postMessage(JSON.stringify({ type: 'model', model: activeModel }), '*');
    } else {
      webRef.current?.injectJavaScript(`window.setModel && window.setModel(${JSON.stringify(activeModel)}); true;`);
    }
  }, [activeModel]);

  function sendCurrent() {
    if (Platform.OS === 'web') {
      frameRef.current?.contentWindow?.postMessage(JSON.stringify({ type: 'look', look }), '*');
      frameRef.current?.contentWindow?.postMessage(JSON.stringify({ type: 'avatar', color: avatarColor }), '*');
      frameRef.current?.contentWindow?.postMessage(JSON.stringify({ type: 'model', model: model ?? gender }), '*');
    } else {
      webRef.current?.injectJavaScript(`window.setLook && window.setLook(${lookKey}); window.setAvatar && window.setAvatar(${JSON.stringify(avatarColor)}); window.setModel && window.setModel(${JSON.stringify(model ?? gender)}); true;`);
    }
  }

  const webViewProps: WebViewProps = {
    source: { html },
    style: styles.web,
    originWhitelist: ['*'],
    javaScriptEnabled: true,
    domStorageEnabled: true,
    allowFileAccess: true,
    allowUniversalAccessFromFileURLs: true,
    mixedContentMode: 'always',
    scrollEnabled: false,
    onLoadEnd: sendCurrent,
    androidLayerType: 'hardware',
  };

  return (
    <View style={[styles.container, style]}>
      {Platform.OS === 'web'
        ? React.createElement('iframe', {
            ref: frameRef,
            srcDoc: html,
            onLoad: sendCurrent,
            style: { width: '100%', height: '100%', border: 0, background: 'transparent' },
            title: 'Wardrop 3D avatar',
          })
        : (
          <WebView<{}>
            ref={setWebRef as unknown as React.RefCallback<WebView>}
            {...webViewProps}
          />
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden', backgroundColor: 'transparent' },
  web: { flex: 1, backgroundColor: 'transparent' },
});