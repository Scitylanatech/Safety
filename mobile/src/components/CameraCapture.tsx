import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, space } from '@/theme';
import { Button, P } from './ui';

type Props = {
  title: string;
  instructions: string;
  /** Called with a temporary uri once the user accepts the shot. */
  onCapture: (tempUri: string) => void;
  onSkip?: () => void;
  onCancel?: () => void;
  defaultFacing?: CameraType;
};

/** Full-screen camera: shoot, review, retake or accept. */
export function CameraCapture({ title, instructions, onCapture, onSkip, onCancel, defaultFacing = 'back' }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const ref = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string>();
  const [facing, setFacing] = useState<CameraType>(defaultFacing);

  if (!permission) return <View style={s.fill} />;

  if (!permission.granted) {
    return (
      <SafeAreaView style={[s.fill, s.center]}>
        <P style={{ textAlign: 'center', marginBottom: space(4) }}>
          SafeNg needs the camera to photograph the vehicle and driver. These photos are your evidence if anything goes wrong.
        </P>
        <Button title={permission.canAskAgain ? 'Allow camera' : 'Open settings to allow camera'} onPress={requestPermission} />
        {onCancel ? <Button title="Cancel" variant="ghost" onPress={onCancel} style={{ marginTop: space(3) }} /> : null}
      </SafeAreaView>
    );
  }

  const shoot = async () => {
    if (!ref.current || !ready || busy) return;
    setBusy(true);
    try {
      const pic = await ref.current.takePictureAsync({ quality: 0.6 });
      if (pic?.uri) setPreview(pic.uri);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.fill}>
      {preview ? (
        <Image source={{ uri: preview }} style={StyleSheet.absoluteFill} resizeMode="contain" />
      ) : (
        <CameraView ref={ref} style={StyleSheet.absoluteFill} facing={facing} onCameraReady={() => setReady(true)} />
      )}

      <SafeAreaView style={s.overlay} edges={['top', 'bottom']}>
        <View style={s.top}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.instructions}>{instructions}</Text>
        </View>

        <View style={s.bottom}>
          {preview ? (
            <View style={s.row}>
              <Button title="Retake" variant="secondary" onPress={() => setPreview(undefined)} style={{ flex: 1 }} />
              <Button title="Use photo" variant="success" onPress={() => onCapture(preview)} style={{ flex: 1 }} />
            </View>
          ) : (
            <View style={s.row}>
              <Pressable onPress={onCancel ?? onSkip} style={s.side} disabled={!onCancel && !onSkip}>
                <Text style={s.sideText}>{onSkip ? 'Skip' : onCancel ? 'Cancel' : ''}</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Take photo"
                onPress={shoot}
                style={({ pressed }) => [s.shutter, (pressed || busy) && { transform: [{ scale: 0.92 }] }, !ready && { opacity: 0.5 }]}
              />
              <Pressable onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))} style={s.side}>
                <Text style={s.sideText}>Flip</Text>
              </Pressable>
            </View>
          )}
          {onSkip && onCancel && !preview ? (
            <Pressable onPress={onSkip} style={{ alignSelf: 'center', padding: space(2) }}>
              <Text style={s.sideText}>Skip this photo</Text>
            </Pressable>
          ) : null}
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', padding: space(6) },
  overlay: { flex: 1, justifyContent: 'space-between' },
  top: { margin: space(4), padding: space(3), borderRadius: radius.md, backgroundColor: 'rgba(0,0,0,0.55)' },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  instructions: { color: '#ddd', marginTop: 4, fontSize: 14 },
  bottom: { padding: space(4), gap: space(2) },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(3) },
  shutter: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#fff', borderWidth: 6, borderColor: 'rgba(255,255,255,0.4)' },
  side: { width: 72, alignItems: 'center', padding: space(2) },
  sideText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
