import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './ui';
import { colors, fonts, radius, spacing } from '../theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  onScanned: (code: string) => void;
}

export default function BarcodeScanner({ visible, onClose, onScanned }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [locked, setLocked] = useState(false);
  const [torch, setTorch] = useState(false);
  const lockRef = useRef(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (visible) {
      lockRef.current = false;
      setLocked(false);
      setTorch(false);
      if (!permission?.granted) requestPermission();
    }
  }, [visible]);

  function handleScan(result: { data: string }) {
    if (lockRef.current || !result.data) return;
    lockRef.current = true;
    setLocked(true);
    onScanned(result.data);
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'qr'] }}
            onBarcodeScanned={locked ? undefined : handleScan}
          />
        ) : (
          <View style={styles.permission}>
            <Ionicons name="scan-outline" size={48} color={colors.primary} />
            <Text style={styles.permissionTitle}>Barkod için kamera izni</Text>
            <Text style={styles.permissionText}>Ürün barkodunu okutarak bilgileri Wardrop'a aktarabilirsin.</Text>
            <Button title="Kameraya izin ver" onPress={requestPermission} />
          </View>
        )}
        <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
          <Pressable onPress={onClose} style={styles.close}><Ionicons name="close" size={24} color={colors.white} /></Pressable>
          <Text style={styles.title}>Barkodu okut</Text>
          {permission?.granted ? (
            <Pressable onPress={() => setTorch((value) => !value)} style={styles.close}>
              <Ionicons name={torch ? 'flash' : 'flash-outline'} size={21} color={colors.white} />
            </Pressable>
          ) : <View style={{ width: 42 }} />}
        </View>
        {permission?.granted ? (
          <View style={styles.scanArea} pointerEvents="none">
            <View style={styles.scanFrame}>
              <View style={[styles.corner, styles.topLeft]} />
              <View style={[styles.corner, styles.topRight]} />
              <View style={[styles.corner, styles.bottomLeft]} />
              <View style={[styles.corner, styles.bottomRight]} />
            </View>
            <Text style={styles.help}>{locked ? 'Barkod bulundu, ürün aranıyor…' : 'Barkodu çerçevenin içine hizala'}</Text>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1E171A' },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md },
  close: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.white, fontFamily: fonts.semibold, fontSize: 16 },
  scanArea: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  scanFrame: { width: 270, height: 180, position: 'relative' },
  corner: { position: 'absolute', width: 40, height: 40, borderColor: colors.white },
  topLeft: { left: 0, top: 0, borderLeftWidth: 3, borderTopWidth: 3, borderTopLeftRadius: 18 },
  topRight: { right: 0, top: 0, borderRightWidth: 3, borderTopWidth: 3, borderTopRightRadius: 18 },
  bottomLeft: { left: 0, bottom: 0, borderLeftWidth: 3, borderBottomWidth: 3, borderBottomLeftRadius: 18 },
  bottomRight: { right: 0, bottom: 0, borderRightWidth: 3, borderBottomWidth: 3, borderBottomRightRadius: 18 },
  help: { color: colors.white, fontFamily: fonts.medium, fontSize: 13, marginTop: 28, backgroundColor: 'rgba(0,0,0,0.4)', paddingHorizontal: 16, paddingVertical: 9, borderRadius: radius.full, overflow: 'hidden' },
  permission: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 36, gap: 14, backgroundColor: colors.background },
  permissionTitle: { fontFamily: fonts.semibold, fontSize: 21, color: colors.ink },
  permissionText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.muted, textAlign: 'center', marginBottom: 10 },
});